#!/usr/bin/env python3
"""
Rebuild stats.json from every version of history.json in git.

The bot has committed history.json after (almost) every run since 2025, and each
version holds the last ~30 runs. Reading all versions, de-duplicating runs by
time, and replaying them through update_stats gives the full record.

Usage:  python backfill_stats.py        (run from the repo root, takes a minute)
"""

import json
import subprocess

from bambot_core import load_config
from bambot_stats import empty_stats, norm_ts, save_stats, update_stats


def all_history_versions():
    shas = subprocess.run(
        ["git", "log", "--format=%H", "--", "history.json"], capture_output=True, text=True, check=True
    ).stdout.split()
    # one long-lived `git cat-file --batch` is much faster than thousands of `git show`
    proc = subprocess.Popen(["git", "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    for sha in shas:
        proc.stdin.write(f"{sha}:history.json\n".encode())
        proc.stdin.flush()
        header = proc.stdout.readline().split()
        if len(header) < 3 or header[1] != b"blob":
            continue
        body = proc.stdout.read(int(header[2]))
        proc.stdout.read(1)  # trailing newline
        try:
            yield json.loads(body)
        except ValueError:
            continue
    proc.stdin.close()
    proc.wait()


def main():
    config = load_config()
    runs = {}
    versions = 0
    for h in all_history_versions():
        versions += 1
        for run in h.get("runs", []):
            if not isinstance(run, list):
                continue
            try:
                stamps = [norm_ts(s["timestamp"]) for s in run if isinstance(s, dict) and s.get("timestamp")]
            except (ValueError, TypeError):
                continue
            if stamps:
                runs.setdefault(max(stamps), run)
    stats = empty_stats()
    for t in sorted(runs):
        update_stats(stats, runs[t], config)
    save_stats(stats)
    print(f"Read {versions} versions of history.json, replayed {len(runs)} unique runs.")
    print(f"stats.json: {stats['runs']} runs since {stats['since']}, {len(stats['events'])} recent events kept.")


if __name__ == "__main__":
    main()
