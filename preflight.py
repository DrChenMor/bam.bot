#!/usr/bin/env python3
"""
Go-live checks, run on GitHub with the real secrets (Actions > Preflight > Run workflow).
Prints no email addresses and sends no email.

1. FERNET_KEY works (unsubscribe links).
2. SMTP login works (Gmail app password still valid).
3. Supabase is reachable; counts subscribers per mode (numbers only).
4. The subscribers table accepts the NEW option values (inserts a dummy row, then deletes it).
5. SITE_URL is set (for the new site's unsubscribe links and photos). Only a reminder before launch.
"""

import collections
import os
import smtplib
import sys

ok = True


def check(name, fn):
    global ok
    try:
        msg = fn()
        print(f"✅ {name}{': ' + msg if msg else ''}")
    except Exception as e:
        ok = False
        print(f"❌ {name}: {e}")


def fernet():
    from supabase_client import generate_unsubscribe_token, verify_unsubscribe_token
    t = generate_unsubscribe_token("preflight@example.invalid")
    assert verify_unsubscribe_token(t) == "preflight@example.invalid", "token round-trip failed"


def smtp():
    with smtplib.SMTP(os.getenv("SMTP_SERVER", "smtp.gmail.com"), int(os.getenv("SMTP_PORT", "587")), timeout=20) as s:
        s.starttls()
        s.login(os.environ["SMTP_USER"], os.environ["SMTP_PASS"])
    return "logged in (nothing sent)"


def supabase_counts():
    from supabase_client import get_supabase_client
    rows = get_supabase_client().table("subscribers").select("mode,notify_on_change_only,store_preference,product_size_preference").execute().data
    modes = collections.Counter((r.get("mode"), r.get("notify_on_change_only")) for r in rows)
    stores = collections.Counter((r.get("store_preference") or "").split(" ")[0] for r in rows)
    sizes = collections.Counter(r.get("product_size_preference") for r in rows)
    return f"{len(rows)} subscribers | modes {dict(modes)} | stores {dict(stores)} | sizes {dict(sizes)}"


def supabase_new_values():
    from supabase_client import get_supabase_client
    db = get_supabase_client()
    email = "bambot-preflight@example.invalid"
    row = {
        "email": email,
        "mode": "restock",
        "notify_on_change_only": True,
        "store_preference": "dianella,galleria,forest-lakes",
        "product_size_preference": "bamba-100,bamba-25,bissli-grill",
        "include_facts": False,
    }
    try:
        db.table("subscribers").insert(row).execute()
        db.table("subscribers").update({"mode": "weekly"}).eq("email", email).execute()
    finally:
        db.table("subscribers").delete().eq("email", email).execute()
    return "accepts restock/weekly modes and comma-list preferences (test row removed)"


def new_key_python():
    """The new-style Supabase secret key (sb_secret_...) with the bot's Python library."""
    key = os.getenv("SUPABASE_KEY_NEW", "")
    if not key:
        return "⚠️ skipped (add a SUPABASE_KEY_NEW secret to test the new key)"
    from supabase import create_client
    db = create_client(os.environ["SUPABASE_URL"], key)
    n = len(db.table("subscribers").select("email").execute().data)
    email = "bambot-preflight-newkey@example.invalid"
    try:
        db.table("subscribers").insert({"email": email, "mode": "restock", "notify_on_change_only": True,
                                        "store_preference": "dianella", "product_size_preference": "bamba-100",
                                        "include_facts": False}).execute()
    finally:
        db.table("subscribers").delete().eq("email", email).execute()
    return f"works with the bot's library: read {n} subscribers, wrote and removed a test row"


def site_url():
    url = os.getenv("SITE_URL", "")
    if not url:
        # expected before launch: emails keep using the Streamlit unsubscribe page until it's set
        return "⚠️ not set yet (fine before launch). Add it under Settings > Secrets and variables > Actions > Variables once the Vercel site is live"
    return url


check("FERNET_KEY", fernet)
check("SMTP login", smtp)
check("Supabase subscribers", supabase_counts)
check("Supabase accepts new options", supabase_new_values)
check("SITE_URL", site_url)
check("New Supabase key (Python)", new_key_python)
sys.exit(0 if ok else 1)
