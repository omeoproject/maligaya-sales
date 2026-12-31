# Features
One section per feature, updated when a group closes. Grep `^## ` for the list.

## Shops, users and roles
**What:** front page with 3 shops, one database each; the admin creates users and sets their roles.
**Files:** `home.html`, `admin.html`, `src/users.js`, `src/worker.js`, `migrations-users/`, `test/access.mjs`
**Rules:** every role is checked in `allowed()`, not only hidden in the page; without the `edit` role a save may only add new days. Report choices (`repFull`, `repMonth`, `repWeek`) are hidden in the page only, because the page builds reports from the month records; a missing key counts as allowed. Share links need `repFull`.

## <Feature>
**What:** <one line>
**Files:** <paths, main functions or routes>
**Rules:** <invariants that must hold>
