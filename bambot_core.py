"""
Shared BamBot logic: product grouping, subscriber preferences, change
detection and the email templates. Used by bamba_checker.py and
daily_summary.py so the instant alerts and the daily summary always agree.
"""

import html
import json
import os
import random
import re
import smtplib
from datetime import datetime
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import pytz

PERTH = pytz.timezone("Australia/Perth")

# Bamba first, Bissli second, everything else after.
GROUP_ORDER = ["bamba-100", "bamba-25", "bamba-flavours", "bissli", "osem-pantry"]
# Extra watch keys people can subscribe to on top of the groups.
# "Bissli Grill" is what everyone calls it; Coles calls it "BBQ Flavour Bissli" (and the BBQ family pack).
# The best Bissli ever made, so it gets its own watch.
SPECIAL_WATCHES = ["bissli-grill"]
BAMBA_GROUPS = ["bamba-100", "bamba-25", "bamba-flavours"]
# The two stores the original "both" option meant.
LEGACY_BOTH_STORES = ["dianella", "mirrabooka"]

BAMBA_FACTS = [
    "Bamba was first produced in Israel in 1964 by the Osem company.",
    "Bamba is made from peanut butter-flavored puffed corn and contains 50% peanuts.",
    "Studies suggest early exposure to peanut products like Bamba may help prevent peanut allergies in children.",
    "Bamba is the best-selling snack in Israel, with 90% of Israeli families buying it regularly.",
    "The Bamba Baby, the brand's mascot since 1992, is a diapered baby with red hair.",
    "Bamba contains no preservatives, food coloring, or artificial flavors.",
    "The original Bamba factory is located in Holon, Israel.",
    "Over 1 million bags of Bamba are produced daily.",
    "Sweet Bamba varieties include strawberry, halva, and nougat flavors.",
    "In Israel, Bamba is often a baby's first solid food.",
]

FLAVOUR_WORDS = ("hazelnut", "filling", "nougat", "strawberry", "halva", "chocolate", "cream", "red")


def now_perth():
    return datetime.now(pytz.utc).astimezone(PERTH)


def load_config(path="config.json"):
    with open(path) as f:
        return json.load(f)


# ─────────────────────────────────────────────────────────────
# PRODUCTS
# ─────────────────────────────────────────────────────────────
def parse_size(name):
    """'Osem Bamba Peanut Snack KB | 25g' -> '25g'. Looks after the '|' first."""
    parts = name.split("|")
    for chunk in (parts[1:] + parts[:1]) if len(parts) > 1 else parts:
        m = re.search(r"(\d+(?:\.\d+)?)\s*(kg|g|ml|l)\b", chunk, re.I)
        if m:
            return f"{m.group(1)}{m.group(2).lower()}"
    return None


def classify(name):
    """Put a product into one of the watch groups (by its real size, not a substring)."""
    n = name.lower()
    size = parse_size(name)
    if "bamba" in n:
        plain = not any(w in n for w in FLAVOUR_WORDS)
        if plain and size == "100g":
            return "bamba-100"
        if plain and size == "25g":
            return "bamba-25"
        return "bamba-flavours"
    if "bissli" in n:
        return "bissli"
    return "osem-pantry"


CLEAR_NAMES = {"bamba-100": "Bamba 100g", "bamba-25": "Bamba 25g"}


def short_name(name):
    """Human name: 'Bamba 25g' instead of Coles' 'Osem Bamba Peanut Snack KB'."""
    clear = CLEAR_NAMES.get(classify(name))
    if clear:
        return clear
    base = name.split("|")[0].strip()
    return re.sub(r"^osem\s+", "", base, flags=re.I)


def group_labels(config):
    return {g["key"]: g["label"] for g in config["watch_groups"]}


# ─────────────────────────────────────────────────────────────
# SUBSCRIBER PREFERENCES
# The Supabase columns stay the same; they now hold comma lists.
# Old values keep meaning what they meant when people signed up.
# ─────────────────────────────────────────────────────────────
def parse_store_pref(pref, config):
    all_keys = [s["key"] for s in config["stores"]]
    p = (pref or "both").strip().lower()
    if p in ("all", "", "everywhere"):
        return all_keys
    if p == "both":
        return list(LEGACY_BOTH_STORES)
    picked = []
    for part in p.split(","):
        part = part.strip()
        for s in config["stores"]:
            # startswith also rescues the old broken values like "dianella / לא יוצא/ת מהגטו"
            if part.startswith(s["key"]) or part.startswith(s["name"].lower()):
                if s["key"] not in picked:
                    picked.append(s["key"])
    return picked or all_keys


def parse_group_pref(pref):
    p = (pref or "both").strip().lower()
    if p == "both":
        return list(BAMBA_GROUPS)
    if p == "25g":
        return ["bamba-25"]
    if p == "100g":
        return ["bamba-100"]
    if p in ("all", ""):
        return list(GROUP_ORDER)
    picked = [g for g in (x.strip() for x in p.split(",")) if g in GROUP_ORDER or g in SPECIAL_WATCHES]
    return picked or list(BAMBA_GROUPS)


def is_bissli_grill(name):
    n = name.lower()
    return "bissli" in n and ("grill" in n or "bbq" in n or "barbecue" in n)


def wants(groups, product):
    """Does someone following `groups` care about this product?"""
    g = product.get("group") or classify(product["name"])
    return g in groups or ("bissli-grill" in groups and is_bissli_grill(product["name"]))


# ─────────────────────────────────────────────────────────────
# HISTORY + CHANGE DETECTION
# ─────────────────────────────────────────────────────────────
def store_ok(store_data):
    """Old history entries have no 'ok' flag; an empty list there meant a failed check."""
    if "ok" in store_data:
        return bool(store_data["ok"])
    return bool(store_data.get("products"))


def last_good(history_runs, store_name):
    for run in reversed(history_runs):
        for s in run:
            if s.get("store") == store_name and store_ok(s):
                return s
    return None


def latest_by_store(history_runs, config):
    """Each store's most recent good check, in config order (runs only visit a few stores each)."""
    latest = {}
    for run in reversed(history_runs):
        for s in run:
            key = s.get("key") or next((c["key"] for c in config["stores"] if c["name"] == s.get("store")), None)
            if key and key not in latest and store_ok(s):
                latest[key] = dict(s, key=key)
    return [latest[c["key"]] for c in config["stores"] if c["key"] in latest]


def detect_changes(current_run, history_runs):
    """Per store, compare with the last *successful* check of that store.

    A store with no earlier good check is just a baseline (no alerts), so adding
    new stores doesn't email everyone, and a failed scrape never looks like a
    sell-out.
    """
    changes = []
    for s in current_run:
        if not store_ok(s):
            continue
        prev = last_good(history_runs, s["store"])
        if prev is None:
            continue
        before = {p["name"]: p["available"] for p in prev.get("products", [])}
        for p in s["products"]:
            was = before.get(p["name"])
            if was is None:
                # Only a "new arrival" if the previous check used the same search
                # (old entries searched "bamba" only, so Bissli etc. aren't news).
                if p["available"] and "key" in prev:
                    changes.append({"store": s["store"], "key": s.get("key"), "product": p, "type": "back"})
            elif was != p["available"]:
                changes.append({
                    "store": s["store"], "key": s.get("key"), "product": p,
                    "type": "back" if p["available"] else "gone",
                })
    return changes


# ─────────────────────────────────────────────────────────────
# EMAIL
# ─────────────────────────────────────────────────────────────
class Mailer:
    """One SMTP login per run instead of one per subscriber."""

    def __init__(self):
        self.server = os.getenv("SMTP_SERVER", "smtp.gmail.com")
        self.port = int(os.getenv("SMTP_PORT", "587"))
        self.user = os.getenv("SMTP_USER")
        self.password = os.getenv("SMTP_PASS")
        self.sender = os.getenv("FROM_EMAIL", self.user)
        self.conn = None

    def __enter__(self):
        self.conn = smtplib.SMTP(self.server, self.port)
        self.conn.starttls()
        self.conn.login(self.user, self.password)
        return self

    def __exit__(self, *exc):
        try:
            self.conn.quit()
        except Exception:
            pass

    def send(self, to, subject, html_body):
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"BamBot WA <{self.sender}>"
        msg["To"] = to
        msg.attach(MIMEText(html_body, "html", "utf-8"))
        self.conn.sendmail(self.sender, to, msg.as_string())


def site_url():
    """SITE_URL with or without "https://"; empty string if not set."""
    raw = (os.getenv("SITE_URL") or "").strip().rstrip("/")
    if raw and not raw.lower().startswith(("http://", "https://")):
        raw = "https://" + raw
    return raw


def unsubscribe_url(email):
    site = site_url() or "https://bambot.streamlit.app"
    # Streamlit reads ?token= on its home page; the new site has /unsubscribe
    path = "/?token=" if "streamlit" in site else "/unsubscribe?token="
    try:
        from supabase_client import generate_unsubscribe_token
        return f"{site}{path}{generate_unsubscribe_token(email)}"
    except Exception as e:
        print(f"  ⚠️ unsubscribe link failed: {e}")
        return site + "/"


def _fmt_time(ts):
    try:
        return datetime.fromisoformat(ts).astimezone(PERTH).strftime("%-I:%M%p").lower()
    except Exception:
        return ts


def checked_at(run):
    stamps = [s["timestamp"] for s in run if s.get("timestamp")]
    return _fmt_time(max(stamps)) if stamps else ""


def load_catalog(path="catalog.json"):
    try:
        with open(path) as f:
            return json.load(f)
    except Exception:
        return {}


_IMAGE_RULES = None


def image_for(catalog, name):
    """Direct Coles CDN image (skip their /_next/image resizer).

    config.json can swap in our own photo (image_overrides, served by the website)
    or hide one Coles got wrong (hide_images).
    """
    global _IMAGE_RULES
    if _IMAGE_RULES is None:
        try:
            cfg = load_config()
            _IMAGE_RULES = (cfg.get("image_overrides", {}), set(cfg.get("hide_images", {})))
        except Exception:
            _IMAGE_RULES = ({}, set())
    overrides, hidden = _IMAGE_RULES
    if name in overrides:
        site = site_url()
        # only the new website hosts our own photos; without it, show no photo rather than a wrong one
        return f"{site}{overrides[name]}" if site and "streamlit" not in site else None
    if name in hidden:
        return None
    src = (catalog.get(name) or {}).get("image")
    if not src:
        return None
    if "_next/image" in src and "url=" in src:
        from urllib.parse import parse_qs, urlparse
        src = parse_qs(urlparse(src).query).get("url", [src])[0]
    return src


def subject_for(changes, labels):
    backs = [c for c in changes if c["type"] == "back"]
    gones = [c for c in changes if c["type"] == "gone"]
    grill = [c for c in backs if is_bissli_grill(c["product"]["name"])]
    if grill:
        return f"🔥 Bissli Grill is back at {grill[0]['store']}"
    if backs:
        backs.sort(key=lambda c: GROUP_ORDER.index(c["product"]["group"]))
        first = backs[0]
        more = len({(c["store"], c["product"]["name"]) for c in backs}) - 1
        return f"🎉 {short_name(first['product']['name'])} is in at {first['store']}" + (f" (+{more} more)" if more > 0 else "")
    if gones:
        return f"😢 {short_name(gones[0]['product']['name'])} just sold out at {gones[0]['store']}"
    return "🥜 BamBot status"


# ── Email design ──────────────────────────────────────────────
# Table layout + inline styles so it looks the same in Gmail, Apple Mail and Outlook.
FONT = "-apple-system,BlinkMacSystemFont,'SF Pro Display','SF Pro Text','Helvetica Neue',Helvetica,Arial,sans-serif"
INK, GREY, LIGHT, LINE = "#1d1d1f", "#6e6e73", "#f5f5f7", "#d2d2d7"
GREEN, ORANGE, BLUE = "#008009", "#b64400", "#0066cc"
SPONSOR_URL = "https://www.train2aus.com/?utm_source=bambot&utm_medium=email&utm_campaign=bambot_sponsor&utm_content=alert_email"

TAGLINES = {
    "bamba-100": "The original. In its most generous size.",
    "bamba-25": "All of the puff. A quarter of the commitment.",
    "bamba-flavours": "Same legend. Bold new ideas.",
    "bissli": "Crunch, reimagined. (Grill, aka BBQ, is still the best one.)",
    "osem-pantry": "Everything else that makes it taste like home.",
}


def _e(x):
    return html.escape(str(x))


def _hero_text(mine, kind):
    backs = [c for c in mine if c["type"] == "back"]
    gones = [c for c in mine if c["type"] == "gone"]
    if kind == "daily":
        return "Today in Bamba.", "Your daily briefing on the state of the puff."
    if kind == "weekly":
        return "This week<br>in Bamba.", "Seven days. Nine stores. One snack."
    grill_backs = [c for c in backs if is_bissli_grill(c["product"]["name"])]
    if grill_backs:
        c = grill_backs[0]
        return f"Bissli Grill.<br>Back at {_e(c['store'])}.", "The best Bissli ever made. Go. Now."
    if backs:
        c = sorted(backs, key=lambda c: GROUP_ORDER.index(c["product"]["group"]))[0]
        return f"{short_name(c['product']['name'])}.<br>Back at {_e(c['store'])}.", "Some things are worth refreshing for."
    if gones:
        c = gones[0]
        return f"{short_name(c['product']['name'])}.<br>Gone at {_e(c['store'])}.", "We regret to inform you."

    return "Bamba.<br>Still Bamba.", "Nothing changed. We checked anyway."


def _pill(text, color):
    return (f"<span style=\"display:inline-block;font-size:12px;font-weight:600;color:{color};"
            f"border:1px solid {color};border-radius:980px;padding:3px 10px\">{_e(text)}</span>")


def _hero_tile(group, label, items, catalog, store_count):
    """Big product tile for Bamba 100g / 25g."""
    name, info = next(iter(items.items()))
    img = image_for(catalog, name)
    n_in = len(info["in"])
    pill = _pill(f"In stock at {n_in} of {store_count}", GREEN) if n_in else _pill("Sold out at your stores", ORANGE)
    price = "" if info["price"] in ("n/a", "", None) else _e(info["price"])
    img_html = (f"<img src=\"{_e(img)}\" width=\"150\" height=\"150\" alt=\"{_e(label)}\" "
                f"style=\"display:block;margin:0 auto 6px;width:150px;height:150px;object-fit:contain\">") if img else ""
    where = ""
    if info["in"]:
        where += f"<div style=\"font-size:14px;color:{INK};margin-top:12px\">{_e(' · '.join(info['in']))}</div>"
    if info["out"]:
        where += f"<div style=\"font-size:13px;color:{GREY};margin-top:4px\">Sold out: {_e(', '.join(info['out']))}</div>"
    return (
        f"<td valign=\"top\" style=\"background:{LIGHT};border-radius:18px;padding:26px 18px;text-align:center\">"
        f"{img_html}"
        f"<div style=\"font-size:24px;font-weight:700;letter-spacing:-0.02em;color:{INK}\">{_e(label)}</div>"
        f"<div style=\"font-size:13px;color:{GREY};margin:4px 0 12px\">{_e(TAGLINES.get(group, ''))}</div>"
        f"<div style=\"font-size:15px;color:{INK};margin-bottom:10px\">{price}</div>{pill}{where}</td>"
    )


def _row(name, info, catalog, with_img=True):
    img = image_for(catalog, name) if with_img else None
    img_td = (f"<td width=\"56\" valign=\"middle\" style=\"padding:10px 12px 10px 0\"><img src=\"{_e(img)}\" width=\"48\" height=\"48\" "
              f"alt=\"\" style=\"display:block;width:48px;height:48px;object-fit:contain\"></td>") if img else ""
    price = "" if info["price"] in ("n/a", "", None) else f" · {_e(info['price'])}"
    if info["in"]:
        status = f"<span style=\"color:{GREEN}\">●</span> {_e(', '.join(info['in']))}"
    else:
        status = f"<span style=\"color:{ORANGE}\">Sold out at your stores</span>"
    return (
        f"<tr>{img_td}<td valign=\"middle\" style=\"padding:10px 0;border-bottom:1px solid {LINE}\">"
        f"<div style=\"font-size:15px;font-weight:600;color:{INK}\">{_e(short_name(name))} "
        f"<span style=\"font-weight:400;color:{GREY}\">{_e(parse_size(name) or '')}{price}</span></div>"
        f"<div style=\"font-size:13px;color:{GREY};margin-top:2px\">{status}</div></td></tr>"
    )


def render_email(config, run, subscriber, changes, kind="instant", when=""):
    labels = group_labels(config)
    catalog = load_catalog()
    stores = parse_store_pref(subscriber.get("store_preference"), config)
    groups = parse_group_pref(subscriber.get("product_size_preference"))
    store_names = {s["key"]: s["name"] for s in config["stores"]}
    by_store = {s.get("key") or s["store"].lower(): s for s in run}
    checked = [k for k in stores if k in by_store and store_ok(by_store[k])]

    # product -> where it's in / out, per group, only for this person's stores
    table = {g: {} for g in GROUP_ORDER}
    for key in checked:
        for p in by_store[key]["products"]:
            g = p.get("group") or classify(p["name"])
            item = table[g].setdefault(p["name"], {"price": p["price"], "in": [], "out": []})
            item["in" if p["available"] else "out"].append(store_names.get(key, key))

    mine = [c for c in changes if c["key"] in stores and wants(groups, c["product"])]
    title, sub = _hero_text(mine, kind)

    o = [f"<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"light\"></head><body style=\"margin:0;padding:0;background:#ffffff\">"
         f"<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#ffffff\"><tr><td align=\"center\">"
         f"<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:600px;width:100%;font-family:{FONT};color:{INK}\">"]

    # top bar
    o.append(f"<tr><td style=\"padding:22px 24px 0;font-size:13px;color:{GREY}\">"
             f"<b style=\"color:{INK}\">BamBot</b> WA<span style=\"float:right\">{_e(when)}</span></td></tr>")
    # hero
    o.append(f"<tr><td align=\"center\" style=\"padding:44px 24px 10px\">"
             f"<div style=\"font-size:44px;line-height:1.08;font-weight:700;letter-spacing:-0.03em\">{title}</div>"
             f"<div style=\"font-size:19px;color:{GREY};margin-top:14px\">{_e(sub)}</div></td></tr>")

    # what changed
    if mine:
        lines = []
        for c in sorted(mine, key=lambda c: (GROUP_ORDER.index(c["product"]["group"]), c["store"])):
            back = c["type"] == "back"
            lines.append(
                f"<div style=\"font-size:15px;margin:6px 0\"><span style=\"color:{GREEN if back else ORANGE}\">{'●' if back else '○'}</span> "
                f"<b>{_e(short_name(c['product']['name']))}</b> {'is back at' if back else 'sold out at'} {_e(c['store'])}</div>")
        o.append(f"<tr><td style=\"padding:26px 24px 0\"><div style=\"border:1px solid {LINE};border-radius:18px;padding:16px 20px\">"
                 f"<div style=\"font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:{GREY};margin-bottom:4px\">Just changed</div>"
                 f"{''.join(lines)}</div></td></tr>")

    # Bamba hero tiles (100g + 25g side by side)
    big = [g for g in ("bamba-100", "bamba-25") if g in groups and table[g]]
    if big:
        cells = []
        for i, g in enumerate(big):
            if i:
                cells.append("<td width=\"12\" style=\"font-size:0\">&nbsp;</td>")
            cells.append(_hero_tile(g, labels.get(g, g), table[g], catalog, len(checked)))
        o.append(f"<tr><td style=\"padding:30px 24px 0\"><table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"><tr>{''.join(cells)}</tr></table></td></tr>")
    for g in ("bamba-100", "bamba-25"):
        if g in groups and not table[g]:
            o.append(f"<tr><td style=\"padding:16px 24px 0;font-size:14px;color:{GREY};text-align:center\">{_e(labels.get(g, g))} isn't listed at your stores right now.</td></tr>")

    # Bissli Grill watchers who don't follow all of Bissli get their own line
    if "bissli-grill" in groups and "bissli" not in groups:
        grill = {n: i for n, i in table["bissli"].items() if is_bissli_grill(n)}
        if grill:
            rows = "".join(_row(n, info, catalog) for n, info in grill.items())
            o.append(f"<tr><td style=\"padding:40px 24px 0\"><div style=\"font-size:28px;font-weight:700;letter-spacing:-0.02em\">Bissli Grill.</div>"
                     f"<div style=\"font-size:15px;color:{GREY};margin:4px 0 8px\">The best Bissli ever made. Coles calls it BBQ.</div>"
                     f"<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">{rows}</table></td></tr>")
        else:
            o.append(f"<tr><td style=\"padding:40px 24px 0\"><div style=\"font-size:28px;font-weight:700;letter-spacing:-0.02em\">Bissli Grill.</div>"
                     f"<div style=\"font-size:15px;color:{GREY};margin-top:4px\">Not listed at your stores right now. We're watching.</div></td></tr>")

    # then More Bamba, Bissli, the rest
    for g in ("bamba-flavours", "bissli", "osem-pantry"):
        if g not in groups or not table[g]:
            continue
        rows = "".join(_row(n, info, catalog, with_img=(g != "osem-pantry")) for n, info in table[g].items())
        o.append(f"<tr><td style=\"padding:40px 24px 0\">"
                 f"<div style=\"font-size:28px;font-weight:700;letter-spacing:-0.02em\">{_e(labels.get(g, g))}.</div>"
                 f"<div style=\"font-size:15px;color:{GREY};margin:4px 0 8px\">{_e(TAGLINES.get(g, ''))}</div>"
                 f"<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">{rows}</table></td></tr>")

    failed = [store_names.get(k, k) for k in stores if k in by_store and not store_ok(by_store[k])]
    if failed:
        o.append(f"<tr><td style=\"padding:20px 24px 0;font-size:13px;color:{GREY}\">Couldn't check {_e(', '.join(failed))} this time. We'll try again shortly.</td></tr>")

    if subscriber.get("include_facts"):
        o.append(f"<tr><td style=\"padding:36px 24px 0\"><div style=\"background:{LIGHT};border-radius:18px;padding:22px 24px\">"
                 f"<div style=\"font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:{GREY}\">Did you know</div>"
                 f"<div style=\"font-size:17px;line-height:1.45;margin-top:6px\">{_e(random.choice(BAMBA_FACTS))}</div></div></td></tr>")

    o.append(f"<tr><td align=\"center\" style=\"padding:44px 24px 8px;font-size:21px;font-weight:600;letter-spacing:-0.01em\">Keep it nutty.</td></tr>")
    o.append(f"<tr><td style=\"padding:28px 24px 40px\"><div style=\"border-top:1px solid {LINE};padding-top:16px;font-size:12px;line-height:1.6;color:#86868b\">"
             f"Stock is what Coles shows online for each store and can change without notice. "
             f"BamBot is a free, volunteer-run service for the WA community.<br>"
             f"<a href=\"{unsubscribe_url(subscriber['email'])}\" style=\"color:{BLUE};text-decoration:none\">Unsubscribe</a> · BamBot WA, Perth<br>"
             f"Sponsored by <a href=\"{SPONSOR_URL}\" style=\"color:{BLUE};text-decoration:none\">Train2Aus</a>, a blog about moving to and living in Australia.</div></td></tr>")
    o.append("</table></td></tr></table></body></html>")
    return "".join(o)
