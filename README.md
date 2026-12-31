# Noah's Bark Sales System

Paste your daily sales notes, click **Reports**, print or save as PDF.

Three shops: Francisco, Maligaya and Minuyan. The front page asks for the shop, then for a sign-in. The app runs on Cloudflare Workers; each shop has its own Cloudflare D1 database, so records never mix.

**Admin** (top right of the front page): creates users, resets passwords, sets each user's shops and roles (pages, which reports (Full, Monthly, Weekly), photo uploads and their size limit, backup, approvals...), and shows who is online and what each user did. The admin account opens all three shops. The server checks every role, not only the page (except which report a user sees: see the limit below).

One limit to know: a user who may open Dashboard, Add Sales, Records or Reports receives that shop's whole month records, salary included, even if other pages or reports are hidden. **Save backup** / **Load backup** still work.

**Payments**: upload a GCash or bank screenshot; the date, amount, from, to and reference number are read from it inside the browser (nothing is sent to another service). Each payment waits until it is approved. It does not change the sales totals.

**Share link**: on **Reports**, **Get share link** makes a link to that month's report that opens without signing in. It shows a saved copy of the report only. **Stop sharing** turns the link off.

## Deploy (one time)

You need a free Cloudflare account and Node.js.

1. `npx wrangler login` (opens the browser, sign in to Cloudflare).
2. Create the databases and paste each printed `database_id` into `wrangler.toml`: `npx wrangler d1 create noahsbark-francisco`, `noahsbark-minuyan` and `noahsbark-users`. (`maligaya-sales` exists already and holds Maligaya's records.)
3. `npm run db:migrate:remote`
4. Set the two secrets (never commit them):
   - `node scripts/make-hash.mjs <the-password>` prints a salted hash. Run `npx wrangler secret put ADMIN_HASH` and paste it.
   - `npx wrangler secret put SESSION_SECRET` and paste any long random text.
5. `npx wrangler deploy`. Open https://noahsbark.omeodev8.workers.dev, press **Admin** and sign in as `admin`.
6. When the new address works: `npx wrangler deploy -c redirect/wrangler.toml`. The old address (maligaya-sales) then sends people to the new one, also from old report links.

`ADMIN_HASH` is only used while there is no admin account yet. After the first sign-in, change the password under **Admin > My account**. Admin password lost: set a new `ADMIN_HASH` (step 4), then `npx wrangler d1 execute USERS --remote --command "DELETE FROM users WHERE is_admin = 1"` and sign in as `admin` again.

## Test on your computer

Create `.dev.vars` (git-ignored) with `ADMIN_HASH=...` and `SESSION_SECRET=...`, run `npm run db:migrate`, then `npx wrangler dev`.
