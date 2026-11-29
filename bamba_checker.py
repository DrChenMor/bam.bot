#!/usr/bin/env python3
"""
One-shot BamBot checker (run by the GitHub Actions schedule).

For each store in config.json: open the Coles store page, "Set location",
go to the home page, search for the Osem range, and read every tile.
Then: save history.json + catalog.json, and email instant subscribers
whose stores/products changed.
"""

import json
from datetime import datetime
import os
import random
import sys
import time

from playwright.sync_api import sync_playwright

from bambot_stats import load_stats, norm_ts, save_stats, update_stats

from bambot_core import (
    Mailer, checked_at, latest_by_store, classify, detect_changes, load_config, now_perth,
    parse_group_pref, parse_size, parse_store_pref, render_email, store_ok,
    subject_for, group_labels, wants,
)

DRY_RUN = os.getenv("DRY_RUN") == "1"  # check stores and save files, but email nobody

HISTORY_FILE = "history.json"
CATALOG_FILE = "catalog.json"
KEEP_RUNS = 30


# ─────────────────────────────────────────────────────────────
# SUBSCRIBERS (Supabase, with the old encrypted file as fallback)
# ─────────────────────────────────────────────────────────────
def load_subscribers(*modes):
    """Subscribers whose mode is one of `modes`.

    Modes, from most to least email:
      immediate + notify_on_change_only=False → every check
      immediate                               → every change (restock or sell-out)
      restock                                 → only when something comes back
      daily                                   → one roundup a day
      weekly                                  → one roundup on Sundays
    """
    try:
        from supabase_client import get_subscribers
        subs = [s for s in get_subscribers() if (s.get("mode") or "immediate") in modes]
        print(f"✅ Loaded {len(subs)} {'/'.join(modes)} subscribers from Supabase")
        return subs
    except Exception as e:
        print(f"⚠️ Supabase failed ({e}); trying subscribers.json")
    key = os.getenv("FERNET_KEY")
    if not key:
        return []
    from cryptography.fernet import Fernet
    f = Fernet(key.encode())
    out = []
    try:
        data = json.load(open("subscribers.json"))
    except FileNotFoundError:
        return out
    for u in data.get("users", []):
        if u.get("mode") not in modes:
            continue
        try:
            out.append({"email": f.decrypt(u["token"].encode()).decode(), "mode": u["mode"]})
        except Exception:
            pass
    return out


# ─────────────────────────────────────────────────────────────
# SCRAPING (same browser setup that has worked since 2025)
# ─────────────────────────────────────────────────────────────
def human_delay(a=500, b=1500):
    time.sleep(random.uniform(a / 1000, b / 1000))


def take_screenshot(page, store, step):
    folder = "coles_screenshots"
    os.makedirs(folder, exist_ok=True)
    path = f"{folder}/{store}_{step}_{now_perth().strftime('%Y%m%d_%H%M%S')}.png"
    try:
        page.screenshot(path=path)
        print("  📸", path)
    except Exception:
        pass


BLOCK_TEXT = "Pardon Our Interruption"  # Coles' bot-check page


def blocked(page):
    try:
        return BLOCK_TEXT.lower() in page.title().lower() or page.locator(f"text={BLOCK_TEXT}").count() > 0
    except Exception:
        return False


def same_store(cookie_value, store_id):
    """Coles stores the id zero-padded ("0256"); config has "256"."""
    try:
        return int(str(cookie_value)) == int(str(store_id))
    except (TypeError, ValueError):
        return False


def check_store(store, config):
    stamp = now_perth()
    print(f"\n🔄 {store['name']} at {stamp.strftime('%H:%M:%S AWST')}…")
    result = {
        "store": store["name"],
        "key": store["key"],
        "timestamp": stamp.isoformat(),
        "ok": False,
        "available": False,   # any plain Bamba (100g/25g) in stock
        "location": None,     # Coles store id after "Set location" (should equal store id)
        "listed": True,       # False when the store simply doesn't sell the brand online
        "blocked": False,     # Coles showed its bot check: the run stops here
        "products": [],
    }
    catalog = {}
    brand = config.get("brand_filter", "osem").lower()

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, slow_mo=100)
        ctx = browser.new_context(
            viewport={"width": 1280, "height": 920},
            locale="en-US",
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
                " AppleWebKit/537.36 (KHTML, like Gecko)"
                " Chrome/120.0.0.0 Safari/537.36"
            ),
        )
        page = ctx.new_page()
        page.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>undefined})")

        try:
            # 1) Store page → Set location
            page.goto(store["url"], timeout=60000)
            human_delay(1200, 2500)
            if blocked(page):
                result["blocked"] = True
                raise RuntimeError("Coles showed its bot check")
            try:
                page.wait_for_selector("text=Set location", timeout=15000)
                human_delay()
                page.click("text=Set location")
            except Exception:
                # Some stores (e.g. Galleria) have no "Set location" button on their page.
                # Pick the store the way the button would: Coles' own store cookie.
                print("  ↪︎ No 'Set location' button here; selecting the store directly")
                ctx.add_cookies([{"name": "fulfillmentStoreId", "value": str(store["id"]).zfill(4),
                                  "domain": ".coles.com.au", "path": "/"}])
            human_delay(1000, 2500)

            # 2) Home & cookies
            page.goto("https://www.coles.com.au", timeout=60000)
            if blocked(page):
                result["blocked"] = True
                raise RuntimeError("Coles showed its bot check")
            try:
                page.click("button:has-text('Accept All Cookies')", timeout=5000)
            except Exception:
                pass
            human_delay()

            # Which store does Coles think we're at? Coles keeps it in a cookie.
            sid = next((c["value"] for c in ctx.cookies() if c["name"] == "fulfillmentStoreId"), None)
            result["location"] = sid
            if not same_store(sid, store["id"]):
                print(f"  ⚠️ Coles store cookie is {sid!r}, expected {store['id']} (location didn't stick)")

            # 3) Search like a person: type, then Enter
            # Clicking the header box opens a search popup with its own input,
            # so type into whatever has focus (like a person would).
            page.locator("input[placeholder*='Search']").first.click()
            human_delay(500, 1200)
            page.keyboard.type(config.get("search_term", "osem"), delay=random.randint(90, 180))
            human_delay(600, 1200)
            page.keyboard.press("Enter")
            page.wait_for_url("**/search/products**", timeout=20000)
            if blocked(page):
                result["blocked"] = True
                raise RuntimeError("Coles showed its bot check")
            page.wait_for_selector("[data-testid='product-tiles']", timeout=20000)
            human_delay()
            page.mouse.wheel(0, random.randint(500, 900))
            human_delay(600, 1400)
            take_screenshot(page, store["name"], "results")

            # 4) Read every tile, keep only the brand we care about
            tiles = page.locator("section[data-testid='product-tile']").all()
            for t in tiles:
                title_el = t.locator("h2.product__title, h3")
                title = title_el.first.inner_text().strip() if title_el.count() else ""
                if brand not in title.lower():
                    continue  # Coles pads results with lookalikes (that's how Bega ended up as "Bamba")
                price_el = t.locator("span.price__value, span.price, [data-testid='product-pricing']")
                price = price_el.first.inner_text().strip().split("\n")[0] if price_el.count() else "n/a"
                available = t.locator("text=Currently unavailable").count() == 0
                group = classify(title)
                result["products"].append({
                    "name": title, "price": price, "available": available,
                    "group": group, "size": parse_size(title),
                })
                link = t.locator("a[href*='/product/']").first
                img = t.locator("img").first
                catalog[title] = {
                    "group": group,
                    "size": parse_size(title),
                    "url": ("https://www.coles.com.au" + link.get_attribute("href")) if link.count() else None,
                    "image": img.get_attribute("src") if img.count() else None,
                }
                print(f"  {'✅' if available else '❌'} {title} @ {price}  [{group}]")

            right_store = same_store(result["location"], store["id"])
            # Search worked (there are tiles) but none are the brand: the store just doesn't list it online.
            result["listed"] = len(result["products"]) > 0
            result["ok"] = right_store and len(tiles) > 0
            result["available"] = any(p["available"] for p in result["products"] if p["group"] in ("bamba-100", "bamba-25"))
            if not right_store:
                take_screenshot(page, store["name"], "wrong-store")
            elif not tiles:
                print("  ❓ The search showed no products at all; treating this store as not checked.")
                take_screenshot(page, store["name"], "empty")
            elif not result["listed"]:
                print(f"  ℹ️ {store['name']} doesn't list {brand} online right now.")
        except Exception as e:
            print("  ⚠️ Error:", e)
            take_screenshot(page, store["name"], "error")
        finally:
            browser.close()
    return result, catalog


# ─────────────────────────────────────────────────────────────
# WHICH STORES THIS RUN
# A few stores per run, like a person checking a couple of shops,
# rotating so every store is visited several times a day.
# ─────────────────────────────────────────────────────────────
def pick_stores(config, history_runs, now=None):
    """Stores for this run.

    every_run stores (the ones that list Osem online) are checked every run.
    The others are checked about once a day, at most one per run, longest-waiting first,
    so we notice if they start listing it without adding many visits.
    """
    now = now or now_perth()
    every = [s for s in config["stores"] if s.get("every_run")]
    others = [s for s in config["stores"] if not s.get("every_run")]
    if not every:  # no split configured: fall back to plain rotation
        every, others = [], list(config["stores"])

    last_visit = {}
    for run in history_runs:
        for st in run:
            k = st.get("key") or str(st.get("store", "")).lower()
            try:
                t = datetime.fromisoformat(norm_ts(st["timestamp"]))
            except (KeyError, ValueError, TypeError):
                continue
            if k not in last_visit or t > last_visit[k]:
                last_visit[k] = t

    hours = float(config.get("daily_store_every_hours", 20))
    per_run = int(config.get("daily_stores_per_run", 1))

    def waited(st):
        t = last_visit.get(st["key"])
        return float("inf") if t is None else (now - t).total_seconds() / 3600

    due = [st for st in others if waited(st) >= hours]
    due.sort(key=lambda st: (-waited(st), random.random()))
    return every + due[:per_run]


# ─────────────────────────────────────────────────────────────
# FILES
# ─────────────────────────────────────────────────────────────
def load_history():
    if os.path.exists(HISTORY_FILE):
        return json.load(open(HISTORY_FILE))
    return {"runs": []}


def save_history(history, run):
    history["runs"].append(run)
    history["runs"] = history["runs"][-KEEP_RUNS:]
    with open(HISTORY_FILE, "w") as f:
        json.dump(history, f, indent=1, ensure_ascii=False)


def save_catalog(new_items):
    cat = json.load(open(CATALOG_FILE)) if os.path.exists(CATALOG_FILE) else {}
    for name, info in new_items.items():
        old = cat.get(name, {})
        cat[name] = {k: (v if v else old.get(k)) for k, v in info.items()}
    with open(CATALOG_FILE, "w") as f:
        json.dump(cat, f, indent=1, ensure_ascii=False, sort_keys=True)


# ─────────────────────────────────────────────────────────────
# INSTANT ALERTS
# ─────────────────────────────────────────────────────────────
def send_alerts(config, run, changes, subscribers):
    labels = group_labels(config)
    outgoing = []
    for sub in subscribers:
        stores = parse_store_pref(sub.get("store_preference"), config)
        groups = parse_group_pref(sub.get("product_size_preference"))
        mine = [c for c in changes if c["key"] in stores and wants(groups, c["product"])]
        if sub.get("mode") == "restock":
            mine = [c for c in mine if c["type"] == "back"]
            if not mine:
                continue
        elif sub.get("notify_on_change_only", True) and not mine:
            continue
        shown = mine if sub.get("mode") == "restock" else changes
        body = render_email(config, run, sub, shown, "instant", f"Checked {checked_at(run)} AWST")
        outgoing.append((sub["email"], subject_for(mine, labels), body))

    if not outgoing:
        print("\n📭 Nothing relevant changed for anyone; no emails.")
        return
    if DRY_RUN:
        print(f"\n🧪 DRY RUN: would send {len(outgoing)} email(s):")
        for to, subject, _ in outgoing:
            print(f"  ✉️ {subject} → {to[:2]}***@{to.split('@')[-1]}")
        return
    with Mailer() as m:
        for to, subject, body in outgoing:
            try:
                m.send(to, subject, body)
                print(f"  ✉️ {subject} → {to}")
            except Exception as e:
                print(f"  ⚠️ Email to {to} failed: {e}")


# ─────────────────────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────────────────────
def main():
    config = load_config()
    hour = now_perth().hour
    oh = config["operating_hours"]
    if not (oh["start"] <= hour < oh["end"]) and os.getenv("FORCE_RUN") != "1":
        print(f"⏰ Outside operating hours ({now_perth():%H:%M} AWST). Exiting.")
        sys.exit(0)

    history = load_history()
    only = [k.strip() for k in os.getenv("STORES", "").split(",") if k.strip()]
    if only:
        stores = [s for s in config["stores"] if s["key"] in only]
    else:
        stores = pick_stores(config, history["runs"])
    random.shuffle(stores)  # never the same order twice
    print(f"🛒 This run: {', '.join(s['name'] for s in stores)}")

    gap = config.get("gap_seconds", [40, 90])
    run, catalog = [], {}
    for i, store in enumerate(stores):
        res, cat = check_store(store, config)
        run.append(res)
        catalog.update(cat)
        if res.get("blocked"):
            # Coles asked "are you a bot?". Stop now; pushing on is how bots get banned.
            print("🛑 Coles showed its bot check. Stopping this run; the next run tries again later.")
            break
        if i < len(stores) - 1:
            time.sleep(random.uniform(*gap))

    # keep the config order in the saved data so the site/emails are stable
    order = {s["key"]: i for i, s in enumerate(config["stores"])}
    run.sort(key=lambda s: order.get(s["key"], 99))

    changes = detect_changes(run, history["runs"])
    print(f"\n🔎 {len(changes)} change(s) vs the last good check of each store")

    # save first, so an email hiccup can never lose the data
    save_history(history, run)
    save_catalog(catalog)
    try:
        save_stats(update_stats(load_stats(), run, config))
    except Exception as e:  # stats are a nice-to-have; never let them stop alerts
        print(f"⚠️ stats update failed: {e}")

    ok = sum(store_ok(s) for s in run)
    print(f"📦 {ok}/{len(run)} stores checked OK")
    if ok == 0:
        print("All stores failed; skipping emails.")
        return

    # Emails show every store's latest good check, not just the few visited this run.
    view = latest_by_store(history["runs"], config)
    send_alerts(config, view, changes, load_subscribers("immediate", "restock"))
    print("\n✅ Done.")


if __name__ == "__main__":
    main()
