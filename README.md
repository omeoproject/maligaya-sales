# Maligaya Sales System

Paste your daily sales notes, click **Monthly Report**, print or save as PDF.

The app runs on Cloudflare Workers. Records are stored in a Cloudflare D1 database, so the owner and the partner see the same data from any device. Sign in with the shared admin account. **Save backup** / **Load backup** still work.

**Payments**: upload a GCash or bank screenshot; the date, amount, from, to and reference number are read from it inside the browser (nothing is sent to another service). Each payment waits until it is approved. It does not change the sales totals.

**Share link**: on **Monthly Report**, **Get share link** makes a link to that month's report that opens without signing in. It shows a saved copy of the report only. **Stop sharing** turns the link off.

## Deploy (one time)

You need a free Cloudflare account and Node.js.

1. `npx wrangler login` (opens the browser, sign in to Cloudflare).
2. `npx wrangler d1 create maligaya-sales` then paste the printed `database_id` into `wrangler.toml`.
3. `npx wrangler d1 migrations apply maligaya-sales --remote`
4. Set the two secrets (never commit them):
   - `node scripts/make-hash.mjs <the-password>` prints a salted hash. Run `npx wrangler secret put ADMIN_HASH` and paste it.
   - `npx wrangler secret put SESSION_SECRET` and paste any long random text.
5. Import the old data once: `node scripts/import-data.mjs <backup.json> > import.sql` then `npx wrangler d1 execute maligaya-sales --remote --file import.sql`. (`import.sql` is git-ignored; delete it afterwards.)
6. `npx wrangler deploy`

The app is at `https://maligaya-sales.<your-subdomain>.workers.dev`. Find your subdomain in the Cloudflare dashboard under **Workers & Pages** (it is shown on the right as "Your subdomain"), or in the last line of the `wrangler deploy` output.

Username is `admin`. To change the password, run step 4 again.

## Test on your computer

Create `.dev.vars` (git-ignored) with `ADMIN_HASH=...` and `SESSION_SECRET=...`, run `npx wrangler d1 migrations apply maligaya-sales --local`, then `npx wrangler dev`.
