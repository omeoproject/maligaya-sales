---
name: run
description: Start, test or preview maligaya-sales locally.
---

- App: `npm run dev` (web apps on http://localhost:8787); the preview pane's launch config is `app`.
- Web UI with hot reload: `npm run dev:ui` while `npm run dev` serves `/api`.
- Tests: the matching test file first, then `npm test` once at the end.
- Prototypes: launch config `prototypes`, or `python -m http.server undefined -d prototypes`, then http://localhost:undefined.
- Port taken: `netstat -ano | findstr :8787`. Stop only a process you started.
