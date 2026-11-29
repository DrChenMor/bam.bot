"""
Long-term statistics ("for the geeks"), kept in stats.json.

history.json only holds the last few days. stats.json is a running tally that
the checker updates after every run, so it can answer: which store gets stock
most often, what time of day is best, how often things come back, the longest
droughts, and every price change.

The same update function is used to backfill from git history (backfill_stats.py),
so old and new numbers are counted the same way.
"""

import json
import os
from datetime import datetime

from bambot_core import PERTH, classify, is_bissli_grill

STATS_FILE = "stats.json"
TRACKED = ["bamba-100", "bamba-25", "bissli-grill"]  # the ones that get time-of-day patterns
LOG_LIMIT = 400
MAX_GAP_HOURS = 48  # longer than this between real readings = a fresh start, not a streak


def empty_stats():
    return {
        "version": 1,
        "since": None,
        "updated": None,
        "runs": 0,
        "last_run": None,
        "stores": {},
        "patterns": {g: {"hour": [[0, 0] for _ in range(24)], "weekday": [[0, 0] for _ in range(7)]} for g in TRACKED},
        "prices": {},
        "events": [],
    }


def load_stats(path=STATS_FILE):
    if os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    return empty_stats()


def save_stats(stats, path=STATS_FILE):
    with open(path, "w") as f:
        json.dump(stats, f, indent=1, ensure_ascii=False, sort_keys=True)


def _store_key(s, config):
    if s.get("key"):
        return s["key"]
    for c in config["stores"]:
        if c["name"].lower() == str(s.get("store", "")).lower():
            return c["key"]
    return str(s.get("store", "")).lower()


def _ok(s):
    return s.get("ok", bool(s.get("products")))


def has_price(p):
    price = str(p.get("price") or "").strip().lower()
    return bool(price) and price != "n/a" and "$" in price


def norm_ts(ts):
    """ISO time with timezone. Early runs saved Perth time without one (the job ran with TZ=Australia/Perth)."""
    d = datetime.fromisoformat(ts)
    if d.tzinfo is None:
        d = PERTH.localize(d)
    return d.isoformat()


def _hours(a, b):
    return (datetime.fromisoformat(b) - datetime.fromisoformat(a)).total_seconds() / 3600


def _watch_keys(name):
    g = classify(name)
    keys = [g] if g in TRACKED else []
    if is_bissli_grill(name) and "70g" in name:
        keys.append("bissli-grill")
    return keys


def update_stats(stats, run, config):
    """Fold one run (a list of store results) into the running stats."""
    run = [dict(s, timestamp=norm_ts(s["timestamp"])) for s in run if isinstance(s, dict) and s.get("timestamp")]
    stamps = [s["timestamp"] for s in run]
    if not stamps:
        return stats
    run_time = max(stamps)
    if stats["last_run"] and run_time <= stats["last_run"]:
        return stats  # already counted (backfill overlap or a re-run)

    stats["runs"] += 1
    stats["last_run"] = run_time
    stats["since"] = stats["since"] or min(stamps)
    stats["updated"] = run_time

    for s in run:
        if not _ok(s):
            continue
        key = _store_key(s, config)
        ts = s["timestamp"]
        local = datetime.fromisoformat(ts).astimezone(PERTH)
        st = stats["stores"].setdefault(key, {"checks": 0, "first": ts, "products": {}})
        st["checks"] += 1

        for p in s.get("products", []):
            name = p["name"]
            if "osem" not in name.lower():
                continue  # old "bamba" searches sometimes recorded peanut butter
            if not has_price(p):
                # No price shown = Coles isn't selling this listing online at this store
                # (sold-out products still show their price). Don't count it as "sold out":
                # for 17 months the 100g was recorded like this, which faked a 1.9% in-stock rate.
                continue
            avail = bool(p["available"])
            ps = st["products"].setdefault(name, {
                "group": classify(name), "seen": 0, "in": 0, "first": ts, "last": ts,
                "state": None, "since": ts, "restocks": 0, "sellouts": 0,
                "longest_out": None, "longest_in": None, "shortest_in": None,
            })
            gap = _hours(ps["last"], ts) if ps["seen"] else 0
            ps["seen"] += 1
            ps["in"] += int(avail)
            ps["last"] = ts

            if gap > MAX_GAP_HOURS:
                # We didn't see this product for days (not sold online, or checks failed).
                # Start the streak fresh instead of calling the whole gap a drought.
                ps["state"], ps["since"] = avail, ts
            elif ps["state"] is not None and ps["state"] != avail:
                hours = round(_hours(ps["since"], ts), 1)
                streak = {"hours": hours, "from": ps["since"], "to": ts}
                if avail:  # a drought just ended
                    ps["restocks"] += 1
                    if not ps["longest_out"] or hours > ps["longest_out"]["hours"]:
                        ps["longest_out"] = streak
                else:  # a run of stock just ended
                    ps["sellouts"] += 1
                    if not ps["longest_in"] or hours > ps["longest_in"]["hours"]:
                        ps["longest_in"] = streak
                    if not ps["shortest_in"] or hours < ps["shortest_in"]["hours"]:
                        ps["shortest_in"] = streak
                stats["events"].append({"t": ts, "store": key, "product": name, "type": "back" if avail else "gone"})
                ps["since"] = ts
            elif ps["state"] is None:
                ps["since"] = ts
            ps["state"] = avail

            for w in _watch_keys(name):
                pat = stats["patterns"][w]
                pat["hour"][local.hour][0] += int(avail)
                pat["hour"][local.hour][1] += 1
                pat["weekday"][local.weekday()][0] += int(avail)
                pat["weekday"][local.weekday()][1] += 1

            price = p.get("price")
            if price and price != "n/a":
                hist = stats["prices"].setdefault(name, [])
                if not hist or hist[-1]["price"] != price:
                    hist.append({"price": price, "from": ts})

    stats["events"] = stats["events"][-LOG_LIMIT:]
    return stats
