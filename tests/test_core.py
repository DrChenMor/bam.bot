"""Tests for the rules that decide who gets which email. Run: python -m pytest -q"""

import copy
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # config.json lives in the repo root

import bambot_core as bc  # noqa: E402
from bambot_stats import empty_stats, update_stats  # noqa: E402

CFG = bc.load_config()
B100 = "Osem Bamba Peanut Snack | 100g"
B25 = "Osem Bamba Peanut Snack KB | 25g"
HAZEL = "Osem Bamba Snacks Hazelnut Filling | 60g"
GRILL = "Osem BBQ Flavour Bissli Snacks | 70g"
GRILL_FAM = "Osem Bissli Family Pack BBQ | 420g"
PIZZA = "Osem Pizza Flavour Bissli Snacks | 70g"
COUSCOUS = "Osem Toasted Couscous | 250g"


def prod(name, available, price="$2.00"):
    return {"name": name, "price": price, "available": available, "group": bc.classify(name), "size": bc.parse_size(name)}


def store(key, products, ts="2026-12-01T09:17:00+08:00", ok=True):
    name = next(s["name"] for s in CFG["stores"] if s["key"] == key)
    return {"store": name, "key": key, "timestamp": ts, "ok": ok, "products": products}


# ── products ────────────────────────────────────────────────────────
@pytest.mark.parametrize(
    "name,group,size",
    [
        (B100, "bamba-100", "100g"),
        (B25, "bamba-25", "25g"),
        (HAZEL, "bamba-flavours", "60g"),
        (GRILL, "bissli", "70g"),
        (COUSCOUS, "osem-pantry", "250g"),
    ],
)
def test_classify_by_real_size(name, group, size):
    assert bc.classify(name) == group
    assert bc.parse_size(name) == size


def test_100g_never_counts_as_25g():
    # the old bug class: substring checks on sizes
    assert bc.classify("Osem Bamba Peanut Snack | 125g") == "bamba-flavours"
    assert bc.classify(B100) != "bamba-25"


def test_bissli_grill_is_bbq():
    assert bc.is_bissli_grill(GRILL)
    assert bc.is_bissli_grill(GRILL_FAM)
    assert not bc.is_bissli_grill(PIZZA)


def test_clear_names():
    assert bc.short_name(B25) == "Bamba 25g"
    assert bc.short_name(B100) == "Bamba 100g"


# ── preferences (old values must keep meaning what they meant) ──────
def test_legacy_store_prefs():
    assert bc.parse_store_pref("both", CFG) == ["dianella", "mirrabooka"]
    assert bc.parse_store_pref(None, CFG) == ["dianella", "mirrabooka"]
    assert bc.parse_store_pref("dianella / לא יוצא/ת מהגטו", CFG) == ["dianella"]
    assert bc.parse_store_pref("all", CFG) == [s["key"] for s in CFG["stores"]]
    assert bc.parse_store_pref("galleria,forest-lakes", CFG) == ["galleria", "forest-lakes"]


def test_legacy_size_prefs():
    assert bc.parse_group_pref("25g") == ["bamba-25"]
    assert bc.parse_group_pref("100g") == ["bamba-100"]
    assert set(bc.parse_group_pref("both")) == {"bamba-100", "bamba-25", "bamba-flavours"}
    assert bc.parse_group_pref("bissli-grill") == ["bissli-grill"]


def test_grill_watch_matches_only_grill():
    groups = bc.parse_group_pref("bissli-grill")
    assert bc.wants(groups, prod(GRILL, True))
    assert not bc.wants(groups, prod(PIZZA, True))
    assert not bc.wants(groups, prod(B100, True))


# ── change detection ────────────────────────────────────────────────
def test_restock_and_sellout_detected():
    prev = [store("dianella", [prod(B100, False), prod(B25, True)], ts="2026-12-01T07:17:00+08:00")]
    cur = [store("dianella", [prod(B100, True), prod(B25, False)])]
    changes = {(c["product"]["name"], c["type"]) for c in bc.detect_changes(cur, [prev])}
    assert changes == {(B100, "back"), (B25, "gone")}


def test_failed_store_is_not_a_sellout():
    prev = [store("dianella", [prod(B100, True)], ts="2026-12-01T07:17:00+08:00")]
    cur = [store("dianella", [], ok=False)]
    assert bc.detect_changes(cur, [prev]) == []


def test_compares_with_last_good_check_after_a_failure():
    good = [store("dianella", [prod(B100, False)], ts="2026-12-01T05:17:00+08:00")]
    failed = [store("dianella", [], ts="2026-12-01T07:17:00+08:00", ok=False)]
    cur = [store("dianella", [prod(B100, True)])]
    assert [(c["product"]["name"], c["type"]) for c in bc.detect_changes(cur, [good, failed])] == [(B100, "back")]


def test_new_store_is_a_baseline_not_an_alert_storm():
    cur = [store("galleria", [prod(B100, True), prod(B25, True)])]
    assert bc.detect_changes(cur, []) == []


def test_old_bamba_only_history_does_not_announce_bissli():
    legacy = [{"store": "Dianella", "timestamp": "2026-11-29T16:00:00+08:00", "available": True,
               "products": [{"name": B100, "price": "$4.00", "available": True}]}]
    cur = [store("dianella", [prod(B100, True), prod(PIZZA, True)])]
    assert bc.detect_changes(cur, [legacy]) == []


# ── subjects + email ────────────────────────────────────────────────
def test_subjects():
    labels = bc.group_labels(CFG)
    back = {"store": "Galleria", "key": "galleria", "product": prod(B25, True), "type": "back"}
    grill = {"store": "Dianella", "key": "dianella", "product": prod(GRILL, True), "type": "back"}
    gone = {"store": "Dianella", "key": "dianella", "product": prod(B100, False), "type": "gone"}
    assert bc.subject_for([back], labels) == "🎉 Bamba 25g is in at Galleria"
    assert bc.subject_for([back, grill], labels).startswith("🔥 Bissli Grill")
    assert bc.subject_for([gone], labels) == "😢 Bamba 100g just sold out at Dianella"


def test_email_only_shows_what_you_follow_and_stays_small():
    run = [store(s["key"], [prod(B100, True, "$4.00"), prod(B25, False), prod(PIZZA, True), prod(COUSCOUS, True)]) for s in CFG["stores"]]
    sub = {"email": "a@b.co", "store_preference": "dianella", "product_size_preference": "bamba-25"}
    html = bc.render_email(CFG, run, sub, [], "daily", "x")
    assert "Bamba 25g" in html
    assert "Couscous" not in html and "Pizza" not in html and "Bamba 100g" not in html
    full = bc.render_email(CFG, run, {"email": "a@b.co", "store_preference": "all", "product_size_preference": "all", "include_facts": True}, [], "daily", "x")
    assert len(full.encode()) < 102_000  # Gmail clips bigger emails


def test_photo_override_needs_the_new_site(monkeypatch):
    monkeypatch.setenv("SITE_URL", "")
    bc._IMAGE_RULES = None
    assert bc.image_for({}, GRILL) is None
    monkeypatch.setenv("SITE_URL", "https://bambot.example")
    assert bc.image_for({}, GRILL) == "https://bambot.example/products/bissli-grill.jpg"


# ── stats ───────────────────────────────────────────────────────────
def test_stats_count_restocks_streaks_prices_and_skip_repeats():
    s = empty_stats()
    t = ["2026-12-01T07:17:00+08:00", "2026-12-01T09:17:00+08:00", "2026-12-01T11:17:00", "2026-12-01T13:17:00+08:00"]
    states = [False, True, True, False]
    for ts, avail in zip(t, states):
        update_stats(s, [store("dianella", [prod(B100, avail, "$4.00" if ts < t[2] else "$4.50")], ts=ts)], CFG)
    update_stats(s, [store("dianella", [prod(B100, True)], ts=t[1])], CFG)  # repeat: ignored
    p = s["stores"]["dianella"]["products"][B100]
    assert s["runs"] == 4
    assert (p["seen"], p["in"], p["restocks"], p["sellouts"]) == (4, 2, 1, 1)
    assert p["longest_in"]["hours"] == 4.0
    assert [x["price"] for x in s["prices"][B100]] == ["$4.00", "$4.50"]
    assert sum(b for _, b in s["patterns"]["bamba-100"]["hour"]) == 4


def test_stats_ignore_failed_stores_and_non_osem():
    s = empty_stats()
    update_stats(s, [store("dianella", [], ok=False), store("mirrabooka", [prod("Bega Crunchy Peanut Butter | 325g", True)])], CFG)
    assert "dianella" not in s["stores"]
    assert s["stores"]["mirrabooka"]["products"] == {}


# ── run planning (stay as gentle as the old bot) ────────────────────
import bamba_checker as chk  # noqa: E402


def test_store_cookie_is_zero_padded():
    assert chk.same_store("0256", "256")
    assert not chk.same_store("0314", "256")
    assert not chk.same_store(None, "256")


def test_core_stores_every_run_others_once_a_day():
    from datetime import datetime, timedelta
    core = {s["key"] for s in CFG["stores"] if s.get("every_run")}
    others = {s["key"] for s in CFG["stores"]} - core
    assert core == {"dianella", "mirrabooka", "flinders-square", "forest-lakes"}

    history = []
    day = datetime.fromisoformat("2026-12-01T00:00:00+08:00")
    for d in range(3):  # three days of morning / around noon / evening runs
        seen_today = []
        for hh, mm in [(7, 31), (12, 4), (18, 20)]:
            now = day + timedelta(days=d, hours=hh, minutes=mm)
            picked = [s["key"] for s in chk.pick_stores(CFG, history, now=now)]
            assert core <= set(picked)  # the 4 stores, every run
            extra = [k for k in picked if k in others]
            assert len(extra) <= CFG["daily_stores_per_run"]
            seen_today += extra
            history.append([store(k, [prod(B100, True)], ts=now.isoformat()) for k in picked])
        assert sorted(seen_today) == sorted(others), f"day {d}"  # each of the other 5 exactly once a day


def test_emails_use_each_stores_latest_good_check():
    old = [store("dianella", [prod(B100, True)], ts="2026-12-01T07:17:00+08:00"), store("galleria", [prod(B100, False)], ts="2026-12-01T07:18:00+08:00")]
    new = [store("dianella", [prod(B100, False)]), store("galleria", [], ok=False)]
    view = {s["key"]: s for s in bc.latest_by_store([old, new], CFG)}
    assert view["dianella"]["products"][0]["available"] is False  # newest
    assert view["galleria"]["products"][0]["available"] is False  # failed today, so yesterday's good check


def test_site_url_accepts_bare_domain(monkeypatch):
    for raw, want in [("bambot-sage.vercel.app", "https://bambot-sage.vercel.app"),
                      ("https://bambot-sage.vercel.app/", "https://bambot-sage.vercel.app"),
                      ("", "")]:
        monkeypatch.setenv("SITE_URL", raw)
        assert bc.site_url() == want


def test_stats_ignore_no_price_listings_and_reset_after_long_gaps():
    s = empty_stats()
    def run(ts, avail, price):
        update_stats(s, [store("dianella", [prod(B100, avail, price)], ts=ts)], CFG)
    run("2026-01-01T09:00:00+08:00", True, "$4.00")
    for d in range(2, 30):  # four weeks of "no price": not sold online, not "sold out"
        run(f"2026-01-{d:02d}T09:00:00+08:00", False, "n/a")
    run("2026-02-01T09:00:00+08:00", False, "$4.00")  # first real reading after a long gap
    run("2026-02-01T11:00:00+08:00", True, "$4.00")  # a real restock 2 hours later
    p = s["stores"]["dianella"]["products"][B100]
    assert p["seen"] == 3 and p["in"] == 2  # the 28 no-price checks don't count
    assert p["sellouts"] == 0  # the gap isn't a sell-out
    assert p["restocks"] == 1 and p["longest_out"]["hours"] == 2.0  # only the real 2-hour drought
