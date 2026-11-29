# BamBot WA

Tracks Bamba, Bissli and the rest of the Osem range at nine Perth Coles stores, and emails people who want to know.

## How it works

| Part | What it does | Where it runs |
|---|---|---|
| `bamba_checker.py` | 3 times a day (morning, a random time around noon, evening): visits Dianella, Mirrabooka, Flinders Square and Forest Lakes, plus up to 2 of the other 5 stores that are due their once-a-day look (50 to 110 seconds apart, stopping at once if Coles shows its bot check). For each: opens the store's Coles page, sets it as the location, searches "osem" and reads every tile. Saves `history.json` + `catalog.json` + `stats.json`, then emails instant subscribers. | GitHub Actions (`bamba-check.yml`) |
| `daily_summary.py` | Afternoon roundup for daily subscribers, plus weekly subscribers on Sundays. | GitHub Actions (`daily-summary.yml`) |
| `bambot_core.py` | Shared rules: product groups, preferences, change detection, email design. | |
| `bambot_stats.py` | Long-term stats kept in `stats.json`. | |
| `preflight.py` | Go-live checks with the real secrets (no emails sent). | GitHub Actions (`preflight.yml`) |
| `tests/` | Tests for the rules above: `python -m pytest -q tests`. | GitHub Actions (`tests.yml`) |
| `web/` | The website (Next.js). Reads the JSON files from GitHub, handles sign-up and unsubscribe. | Vercel |
| `app.py` | The old Streamlit site. Still works; retire it once the Vercel site is live. | Streamlit Cloud |

Stores, search term and product groups live in `config.json`. Stores marked `"every_run": true` are checked on all
3 daily runs; the rest get a once-a-day look. To move a store into the 3-a-day group, add the flag.

## Email options

Stored in the existing Supabase `subscribers` table (no new columns):

- `mode`: `weekly`, `daily`, `restock` (back-in-stock only) or `immediate` (every change). `immediate` + `notify_on_change_only = false` means every check.
- `product_size_preference`: comma list of `bamba-100`, `bamba-25`, `bamba-flavours`, `bissli`, `bissli-grill`, `osem-pantry`. Old values `both` / `25g` / `100g` still work.
- `store_preference`: comma list of store keys from `config.json`, or `all`. Old `both` means Dianella + Mirrabooka.

If those columns have check constraints or enum types in Supabase, loosen them to plain `text` first.

## Deploying the website on Vercel

1. Import this repo in Vercel and set **Root Directory** to `web`.
2. Add environment variables (same values as the GitHub secrets):
   `SUPABASE_URL`, `SUPABASE_KEY`, `FERNET_KEY`, `SMTP_SERVER`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `FROM_EMAIL`,
   and `SITE_URL` (the site's own address, e.g. `https://bambot.vercel.app`).
3. Deploy. Then in GitHub: Settings > Secrets and variables > Actions > **Variables**, add `SITE_URL` with the same address so the bot's unsubscribe links point at the new site.

Old unsubscribe links (`/?token=...`) redirect to `/unsubscribe` automatically.

## Stats ("for the geeks")

`stats.json` is a running tally the checker updates after every run: in-stock rate per store and product,
time-of-day and day-of-week patterns, restocks, sell-outs, longest droughts and every price change.
It was backfilled from all ~5,600 versions of `history.json` in git (`python backfill_stats.py` rebuilds it).

## Go-live checklist

Do these in order. Nothing reaches subscribers until step 5.

1. **Push the `modernize` branch** and open a pull request. The *Tests* check must pass (bot tests + site build).
2. **Preflight** runs by itself on the pull request (and later by hand: Actions > Preflight). All lines should be green.
   If "Supabase accepts new options" fails, change the `mode`, `store_preference` and `product_size_preference`
   columns to plain `text` in Supabase (Table editor > subscribers > edit column) and run it again.
3. **Dry run on GitHub** (Actions > Bamba Availability Checker > Run workflow, branch `modernize`,
   tick *force* and *dry_run*; or `gh workflow run bamba-check.yml --ref modernize -f force=true -f dry_run=true`). It checks 3 stores from GitHub's servers, emails nobody and commits nothing.
   Open the run log: each store should list `✅`/`❌` per product and the summary should read `3/3 stores checked OK`.
   Run it 2 more times, at least 15 minutes apart, so all 9 stores get tested (Galleria uses a fallback, so check it shows products).
   The screenshots are in the run's *bamba-output* download.
4. **Deploy the site on Vercel** (steps above), open it, and sign up with your own email.
   You should get the welcome email; then use its unsubscribe link and confirm it works.
5. **Merge the pull request.** From the next scheduled run, everyone gets the new emails.
6. **Set `SITE_URL`** as an Actions variable, so email photos and unsubscribe links use the new site.
   Then retire the Streamlit app.

## Running things by hand

- Actions > "Bamba Availability Checker" > Run workflow (tick *force* to run outside 7am to 11pm, *dry_run* to email nobody).
- Locally: `DRY_RUN=1 FORCE_RUN=1 STORES=galleria,inglewood python bamba_checker.py` checks just those stores.
- Local site: `cd web && npm install && npm run dev` (reads the JSON files in the repo root).
