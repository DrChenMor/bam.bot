#!/usr/bin/env python3
"""BamBot roundups: daily subscribers every afternoon, weekly ones on Sunday. Filtered to their stores and products."""

import json
import os
import sys

from bambot_core import Mailer, checked_at, latest_by_store, load_config, now_perth, render_email
from bamba_checker import load_subscribers


def main():
    now = now_perth()
    # GitHub sometimes starts scheduled jobs hours late. A "daily summary" at
    # midnight helps nobody, so only send in the afternoon (or when forced).
    if not (14 <= now.hour < 19) and os.getenv("FORCE_RUN") != "1":
        print(f"⏰ {now:%H:%M} AWST is outside the 14:00–19:00 send window. Skipping.")
        return

    config = load_config()
    runs = json.load(open("history.json"))["runs"]
    run = latest_by_store(runs, config)
    if not run:
        print("No good checks in history.")
        sys.exit(0)

    sunday = now.weekday() == 6
    subs = load_subscribers("daily", "weekly") if sunday else load_subscribers("daily")
    if not subs:
        print("No roundup subscribers today.")
        return

    intro = f"{now:%a %-d %b} · {checked_at(run)} AWST"
    with Mailer() as m:
        for sub in subs:
            try:
                weekly = sub.get("mode") == "weekly"
                body = render_email(config, run, sub, [], "weekly" if weekly else "daily", intro)
                m.send(sub["email"], "🌰 Your Bamba Weekly Roundup" if weekly else "🌰 Your Bamba Daily Roundup", body)
                print("✉️ Sent to", sub["email"])
            except Exception as e:
                print(f"⚠️ {sub.get('email', '?')}: {e}")


if __name__ == "__main__":
    main()
