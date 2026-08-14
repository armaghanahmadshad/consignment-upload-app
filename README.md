# Consignment — File/Image Upload UI + Backend Storage

**Live URL:** _[add your deployed URL here after following Deployment below, e.g. `https://consignment-upload.onrender.com`]_

A drag-and-drop file upload interface connected to a real Node/Express backend
that stores files on disk, validates them, and serves them back.

## Architecture overview

Single Node/Express service serves both the API and the static frontend, so it deploys as one unit:

```
Browser
  │
  ├─ GET /              → public/index.html, style.css, app.js, utils.js, config.js
  ├─ POST /api/upload    ┐
  ├─ GET  /api/files      ├─ app.js (Express routes) → Multer → disk storage in /uploads
  ├─ DELETE /api/files/:x ┘
  └─ GET /uploads/:file  → served statically straight off disk
```

- `app.js` — the Express app itself (routes, Multer config, validation, a small `.manifest.json` sidecar that remembers each file's real original name). Exported with no listener attached, so tests can drive it directly.
- `server.js` — thin entry point that starts `app.js` listening on `process.env.PORT`.
- `public/` — the frontend: `index.html`, `style.css`, `utils.js` (pure validation/formatting helpers, shared with tests), `app.js` (drag-drop, staging, XHR upload/progress, manifest rendering), `config.js` (sets `API_BASE`, only needed if you deploy frontend and backend to different origins).
- `uploads/` — where files actually land. Ephemeral on most free hosting tiers — see the Deployment notes below.

## What it covers

- **Styled dropzone**, not a bare `<input type="file">` — drag-and-drop or a "choose a file" button
- **Preview before submission** — thumbnail + filename/size, with a discard option
- **Upload progress bar** — real byte-level progress via `XMLHttpRequest`
- **Frontend validation** — type and size checked before the request is sent
- **Backend validation** — the same rules enforced again server-side (never trust the client)
- **Backend storage** — files saved to `/uploads` on disk via Multer, served back statically
- **Post-upload display** — image preview or "Open file" link, plus a manifest grid of everything in storage, loaded from the backend on page load

## Run it locally

```bash
npm install
npm start
```

Then open **http://localhost:3001**.

## How it's wired

- `app.js` — Express app. `POST /api/upload` (Multer, 10MB limit, image+PDF allowlist), `GET /api/files` (lists what's on disk), `DELETE /api/files/:storedName`, and `/uploads/*` served as static files.
- `public/app.js` — drag/drop handlers, client-side validation, staging preview, `XMLHttpRequest` upload with a `progress` listener, and rendering of the manifest grid from the backend response.
- `public/index.html` / `public/style.css` — the UI itself.

## Deployment

The app is one Node service, so the simplest path is deploying it as a single web service (frontend + backend together). Using **Render** as an example (Railway, Fly.io, or a plain VPS work the same way):

1. Push this repo to GitHub.
2. On Render: **New → Web Service**, connect the repo. It'll pick up `render.yaml` automatically (or set Build Command `npm install`, Start Command `npm start` manually).
3. Set the `NODE_ENV=production` env var (already in `render.yaml`). `PORT` is provided by Render automatically — `server.js` already reads `process.env.PORT`, no changes needed.
4. Deploy. You'll get a live URL like `https://consignment-upload.onrender.com` — put it at the top of this README.

**Storage caveat:** most free hosting tiers use an *ephemeral* filesystem — uploaded files are wiped on every redeploy or restart. That's fine for demonstrating the deploy itself, but for files that need to actually persist, either add your host's persistent disk feature, or swap the `multer.diskStorage` config in `app.js` for Cloudinary/S3/Firebase (the rest of the app — validation, progress, manifest — doesn't need to change).

**Deploying frontend and backend separately instead:** the frontend already supports this via `public/config.js` — set `window.API_BASE = "https://your-api-host.com"` there, redeploy the frontend as a static site (e.g. Vercel/Netlify), and deploy `app.js`/`server.js` as the API on its own host. You'll also need to add that API origin to `connectSrc` in the Content-Security-Policy in `app.js`, since the CSP defaults to same-origin only.

## Performance pass

Three concrete fixes made ahead of a Lighthouse audit:

1. **Reduced font payload** — the Google Fonts request was pulling 9 weight variants across 3 families; trimmed to the 4 weights actually used in `style.css` (Fraunces 500/600, Inter 400/600, IBM Plex Mono 400/600), cutting that request chain roughly in half.
2. **Compression + caching** — added `compression` middleware (gzip) for all responses, and split cache policy by content type: static assets get `Cache-Control: max-age=3600`, uploaded files (which never change once written) get `max-age=2592000, immutable`, and API JSON responses stay uncached.
3. **Layout-shift prevention** — every dynamically inserted `<img>` (staging preview, manifest thumbnails) now sets explicit `width`/`height` attributes so the browser reserves space before the image loads, plus `loading="lazy"` and `decoding="async"` on manifest thumbnails so off-screen images don't block the initial render.
4. *(bonus)* Added `helmet` for security headers (CSP, `X-Content-Type-Options`, etc.) and disabled `X-Powered-By` — these land under Lighthouse's Best Practices category.

**I can't run a live Lighthouse audit from here** — Lighthouse needs a real Chrome instance and (ideally) a deployed URL, and this environment can't launch a browser or reach arbitrary hosts. Once you've deployed:

```bash
# Option A — Chrome DevTools: open the live URL → DevTools → Lighthouse tab → Analyze
# Option B — CLI:
npm install -g lighthouse
lighthouse https://your-live-url.com --view
```

Run it once before you'd made these changes (or on `git stash` of `app.js`/`public/index.html`/`public/app.js`) and once after, and record both scores for the video.

## SEO essentials

- Descriptive `<title>` and a `<meta name="description">` summarizing what the app does
- `og:title` / `og:description` / `og:type` for link previews
- `alt` text on every image — the staging preview and every manifest thumbnail set `alt` from the real filename
- `favicon.svg` (previously missing — avoids a 404 on load)
- `lang="en"` on `<html>`, `<meta name="viewport">` for mobile

## Mobile / desktop check

The layout uses a CSS grid (`auto-fill, minmax(200px, 1fr)`) for the manifest and a column layout for the staging card under 560px, so it reflows without a separate mobile stylesheet. After deploying, verify on an actual phone (not just a resized desktop browser window) — check the dropzone is easily tappable, the drag target isn't required (the "choose a file" button covers touch devices), and the manifest cards don't overflow horizontally.

## For the walkthrough video

A clean run-through that hits every rubric point:

1. Open the **live URL** (not localhost) on both a desktop browser and a phone.
2. Drag an image onto the dropzone (or click to browse) — point out it's a styled zone, not a bare input.
3. Show the staging preview and file size before submitting.
4. Click **Send to storage** and narrate the progress bar filling.
5. Point out the uploaded item now appears in the **Manifest** below, rendered from what the backend actually has on disk (reload the page to prove it's persisted, not just kept in memory).
6. Optionally: try a file over 10MB or an unsupported type to show the validation message.
7. Show the **before/after Lighthouse scores** side by side (screenshot or DevTools panel) and call out the specific fixes above.

## Notes / next steps if you want to go further

- Swap local disk storage for Cloudinary/S3/Firebase by replacing the `multer.diskStorage` config in `app.js` with that provider's SDK — the rest of the app (validation, progress, manifest) doesn't need to change.
- Add auth so uploads are scoped per user.

---

## Testing

The app is split into an Express app module (`app.js`, exported, no listener attached) and a thin `server.js` that starts it — this is what lets the backend tests import the real app and drive it with Supertest without binding a port.

| Layer | Tool | Location | What it covers |
|---|---|---|---|
| Backend API | Jest + Supertest | `tests/backend/api.test.js` | 9 tests across `POST /api/upload`, `GET /api/files`, `DELETE /api/files/:name`, and static `/uploads/*` serving — happy paths and failure cases (oversized file → 413, disallowed type → 415, missing file → 400, deleting something that doesn't exist → 404). |
| Backend flow | Jest + Supertest | `tests/backend/flow.e2e.test.js` | 1 test driving the full real user journey through the live app: empty state → upload → appears in the list → "reload" → still there and fetchable → remove → gone. |
| Frontend logic | Jest (node) | `tests/frontend/utils.test.js` | 11 tests on the pure validation/formatting helpers (`validate`, `formatBytes`, `extLabel`, `isImage`) — the same functions the UI runs before ever hitting the network. |
| Frontend UI | Jest + jsdom | `tests/frontend/ui.test.js` | 6 tests: initial render, staging a file via the picker, form-validation errors for oversized/disallowed files, cancel resetting state, and drag-enter/drag-leave highlighting. |
| Browser end-to-end | Playwright | `tests/e2e/upload-flow.spec.js` | 2 tests in a real Chromium browser against the real server: drop a file, watch it upload, confirm it renders in the manifest, reload the page and confirm it's still there (proves real persistence, not in-memory state); and a client-side rejection of an oversized file. |

Backend and frontend tests run entirely with Jest and need no extra setup. The Playwright suite drives a real browser, so it needs a one-time browser download before its first run.

### Run everything

```bash
npm install
npx playwright install chromium   # one-time, needed only for the e2e suite

npm test              # backend + frontend (Jest) — 27 tests
npm run test:backend  # just the API + flow tests
npm run test:frontend # just the utils + UI tests
npm run test:e2e      # real-browser Playwright suite (starts the server itself)
npm run test:all      # everything, in order
```

Jest is configured (`jest.config.js`) as two projects — `backend` runs in Node, `frontend` runs in jsdom — so both suites live in one `npm test` run with the right environment for each. Playwright has its own config (`playwright.config.js`) that boots `server.js` on port 4001 against a scratch upload directory automatically, so `npm run test:e2e` needs nothing running beforehand.

### For the "run the full suite live" video

```bash
npm install
npx playwright install chromium
npm run test:all
```

That one sequence installs dependencies, gets a browser for Playwright, and then runs all 29 tests (27 Jest + 2 Playwright) live — backend, frontend, and a real-browser upload flow — in front of the camera.
