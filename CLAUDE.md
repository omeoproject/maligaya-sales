# CLAUDE.md: Noah's Bark Sales System (Francisco, Maligaya, Minuyan)

## What this is
A single-file web app (`index.html`) that turns the owner's pasted daily sales notes into a printable monthly report.
The page runs in the browser. Since 2026-11-29 it is hosted on Cloudflare Workers with D1 storage
(https://noahsbark.omeodev8.workers.dev; the old address maligaya-sales.omeodev8.workers.dev redirects there, see `redirect/`).
Three shops, each with its own D1 database at `/francisco/`, `/maligaya/` and `/minuyan/`. Maligaya keeps the original database.
Deploy with Wrangler (see `README.md`). The old GitHub Pages site (https://omeoproject.github.io/maligaya-sales/)
is retired and holds no data.

## Who uses it
A small shop owner who reports sales on the 1st of every month. Not a developer. Keep the UI plain,
big buttons, plain English. Currency is Philippine peso (PHP).

## Files
- `index.html`: the whole sales app (HTML + CSS + JS in one file). Keep it that way. Its server addresses are relative (`api/...`), so it uses the shop in the page address.
- `home.html`: the front page (3 shops, sign-in). `admin.html`: users, roles, activity, admin account.
- `src/users.js`: sign-in, users, the list of roles, what each role allows (`allowed()`, anything not listed is refused), activity. A new API route needs a line there.
- `src/worker.js`: the Worker. Serves the pages and each shop's JSON API.
- `migrations/`: schema of every shop database. `migrations-users/`: sign-ins and activity. `npm run db:migrate` applies all four. `wrangler.toml`: Worker config (name `noahsbark`, no custom domain).
- `scripts/`: `make-hash.mjs` (password hash) and `import-data.mjs` (one-time data import).
- `README.md`: short public description.

## Data privacy (important)
- The repo and the live site are PUBLIC. Never commit real sales, salary, employee or owner data.
- Records live in Cloudflare D1, one database per shop, behind a login. One admin account opens all shops and creates the other users. The old AES `LOCKED` build and `localStorage` are gone.
- Never commit the password, the `ADMIN_HASH` or `SESSION_SECRET` values, `.dev.vars`, or `import.sql`. Secrets go through `wrangler secret put`.
- The one exception to the login: a month's report the owner shares (`/<shop>/r/<token>`, table `shares`; old `/r/<token>` links open Maligaya). It serves a saved copy of the report only, never the records.
- Records may only be sent to this app's own Worker API. Never upload them anywhere else.
- Don't add analytics, trackers, or external scripts/fonts.

## Input format (the pasted notes)
```
Date: october 3,2026
Cash: 1150
Gcash: 0
Bank: 0
--------------------
Total sales: 1150
Expenses: 75 + 235 comi
```
- Weekly block: a line `---`, then `Weekly sales`, then a range line like `October 3- 11`.
- Salary block: `Salary: oct 3-10`, then `Name- 8x400 =3200` lines (amount = the numbers after the last `=`).
- Abono block: a line containing `abono`, then `Name - amount` lines.
- Taglish words appear in notes (`comi`, `abono`, `pagcash nalang po...`). Ignore text that is not a recognised label.

## Rules the parser follows (don't change without asking)
- Sales = Cash + GCash + Bank. `Total sales` in the notes is only used to warn on a mismatch.
- Expenses = sum of every number in the Expenses line, except an amount followed by the word `salary`.
- Pasting a day that already exists replaces it. Salary/weeks are replaced for the month when present in the paste.
- Weeks come from the `Weekly sales` ranges; with none, Monday-Sunday weeks are used.
- "Abono" is shown in English as "Owner contributions (abono)" everywhere the user sees it.

## Report layout (keep stable, the owner prints it)
Monthly summary, weekly summary (with net before abono), owner contributions (abono), salary breakdown,
daily log, signature lines. A4, prints cleanly in black and white. Negative numbers shown with a minus sign.
Report must always say which days did not match their stated total.
Reports page choices: Full (the layout above), Monthly (days 1 to month end only; a week's salary counts in the month where
the week ends; no weekly sales tables) and Weekly (week by week tables only).

## How to work on it
- Test by opening `index.html` in a browser; check the browser console for errors.
- After any parser change, re-test with a real-format sample: totals must equal the sum of the daily rows,
  weekly rows must add up to the month row, and a mismatching day must show a warning.
- Never make an edit that changes past months' totals without telling the user.

## Style
- Plain JavaScript (no framework), `"use strict"`, small functions. Arial font. No emoji in the UI.
- Escape any user text inserted into HTML (`esc()`).

## Do not
- Do not add more services, accounts or databases beyond the Worker and the four D1 databases (3 shops, users), without asking.
- Do not give financial advice; the app only totals what was entered.
- Do not guess missing numbers. Show a warning and let the user fix it in Records.

## Local-only folder
- `private/` is git-ignored. It holds the real October data and the data-filled copy of the app. Never commit or push it.
- The October data is imported into D1 with `scripts/import-data.mjs`. The old locked-build workflow (`lock_app.mjs`, `app_plain.html`) is retired.

## Showing results to the owner
- Always paste the real output of tests and commands in the reply, not only a summary.
- After EVERY change, however small, leave a local test running and end the reply with its address (for example http://localhost:8788), what to click to try it, and the test sign-in. If the work was done in a separate worktree, run `wrangler dev` from that worktree on its own port and say which folder it serves. Never finish a change without this.
- Show changes running locally: start `wrangler dev` (local D1, never `--remote`) and open it in Claude's built-in browser pane so the owner can see it. Say the local address and the test sign-in.
