# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

The website of Φροντιστήρια Μέσης Εκπαίδευσης Αθέρα Σοφία (Πάτημα Χαλανδρίου), moved from the old PHP 8 + MySQL app (`C:\Claude Code\Atherasofia.gr`, kept as the reference) to Node.js. Content and features are the same as the old site; only the design and the codebase changed.

- **Public site**: one Greek page at `/`, rendered on the server with EJS (`views/index.ejs`) from the database: class programmes with weekly hours, services with PDFs, latest 3 news (section hidden when there are none), photo carousel, contact form, Leaflet map of the two branches.
- **Admin panel** at `/admin/`: static HTML pages (`public/admin/`) that talk to a JSON API (`/api/*`). Built from Chris's admin-panel boilerplate; edits classes, courses, services (PDF upload), photos (image upload), news (Quill editor) and users.
- Express 5 + TypeScript (ESM), PostgreSQL via Prisma 7, Tailwind v4 built with the CLI, uploads in Vercel Blob, contact mail via Nodemailer SMTP. No Vue, no React.

## Commands

- `npm run dev`: builds CSS and vendor files, then starts with auto-reload at http://localhost:3000 (`PORT` overrides). Run `npm run dev:css` alongside to rebuild the site CSS on change (the admin CSS only rebuilds with `npm run build:css`).
- `npm run build` (CSS + vendor copy + `tsc`) then `npm start`.
- `npm run typecheck`, `npm run lint`, `npm test` (Vitest, `tests/`). Tests never touch the database: token helpers, `src/lib/http.ts`, security headers/CSRF/rate limiting, routing/auth guard/validation through `createApp()`, the contact form (validation, honeypot, 503 without SMTP), and the DB-free helpers in `tests/content.test.ts` (sanitising, upload sniffing, Blob URL check, view model, dashboard hints, mail settings), and `tests/render.test.ts` (renders `views/index.ejs` from sample rows via `pageData()`). The contact limiter allows 5 requests per 15 minutes, so each contact test builds its own app (own in-memory limiter).
- `npm run db:generate` (also on `postinstall`), `npm run db:migrate` (`prisma migrate dev`), `npm run db:seed`. Ask Chris before any migrate/db command.
- Node `22.x` (`.nvmrc`, `engines`).

## Database

- Chris maintains `.env` (never read it; `.env.example` holds the names). Runtime uses `DATABASE_URL_POOLED || DATABASE_URL` (`src/db.ts`), migrations `DIRECT_URL || DATABASE_URL` (`prisma.config.ts`), matching the Prisma Postgres Vercel integration.
- `prisma/migrations/` must be committed (the first one, `init`, is created with Chris's approval): Production's `prisma migrate deploy` applies only what is in that folder.
- Prisma 7: `prisma/schema.prisma`, client generated to `src/generated/prisma` (import `./generated/prisma/client.js`).
- Models: `User`, `RefreshToken` (auth, from the boilerplate); `Curriculum` (a class tab: `title`, optional `subtitle` such as «Ομάδα Θετικών Σπουδών», `order`) → `Course` (`title`, `hours`, `order`; `onDelete: Restrict`, so the API refuses to delete a class that still has courses); `Service` (`title`, `fileUrl` nullable, `order`); `GalleryImage` (`alt`, `imageUrl`, `order`); `News` (`title`, `html`, `publishedAt`).
- `fileUrl` / `imageUrl` are either Vercel Blob URLs (new uploads) or `/legacy/...` paths (files carried over from the PHP site, in `public/legacy/`). Only Blob URLs are ever deleted (`isBlobUrl()` in `src/lib/upload.ts`).
- `prisma/seed.ts`: wipes and recreates classes, courses, services and photos from the old database with the agreed fixes (see README, "Data fixes"); never deletes news or users. Creates or resets the admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (≥12 chars). Refuses when `NODE_ENV` or `VERCEL_ENV` is `production`. There is no demo login.

## Layout

- `src/server.ts`: the only Vercel entry point (default-exports the app; listens when `VERCEL` is unset). Keep `src/app|index|server.ts` names free otherwise.
- `src/create-app.ts`: middleware order security headers → limiters → no-store on `/api` → JSON body (100 kB) → cookies → CSRF cookie → CSRF check on `/api` → routers → `/api` JSON 404 → `siteRouter` (`/`) → `express.static(public)` (local only; on Vercel the CDN serves `public/`) → HTML 404 → error handler (JSON for `/api`, HTML page otherwise). Views from `views/` (bundled on Vercel via `functions.includeFiles` in `vercel.json`).
- Public site: `src/site/routes.ts` (`GET /`, Prisma reads; news dated in the future waits until its date), `src/site/view-model.ts` (`pageData()` builds everything the template gets: programmes with totals, news cards re-sanitised, contact links), `src/site/content.ts` (**phone, email, hours, social links and the two branches; empty values are hidden**; Chris will send the real values), `views/index.ejs` (+ `views/partials/`), `public/js/site.js` (tabs, carousel, mobile menu, Leaflet map, contact form with CSRF header), `src/styles/site.css` → `public/css/site.css`.
- Contact: `src/contact/routes.ts` (`POST /api/contact`: Zod, honeypot field `website` answered like a success, single-line name/phone, 503 without SMTP, 502 when sending fails), `src/lib/mail.ts` (Nodemailer, plain text, Reply-To the visitor). Limiter 5 per 15 min per IP.
- Admin API, every router `requireAuth` + `requireAdmin`, Greek messages, 400 bodies `{ error, fields }` via `formError()`:
  - `src/curricula/routes.ts` `/api/curricula`: list (with course count and total hours), create, patch, delete (409 while it has courses).
  - `src/courses/routes.ts` `/api/courses`: list (`?curriculumId=&search=`), create, patch, delete; unknown class → 400 (P2003).
  - `src/services/routes.ts` `/api/services`: list, create, patch, delete; `PUT /:id/file` (multipart PDF), `DELETE /:id/file`.
  - `src/gallery/routes.ts` `/api/gallery`: list, `POST` (multipart image, optional `alt`, `order`; goes last by default), patch alt/order, delete.
  - `src/news/routes.ts` `/api/news`: list (no HTML), get one, create, patch, delete. HTML is sanitised on save (`src/lib/sanitize.ts`, the editor's tags only) and again on output.
  - `src/users/routes.ts` `/api/users`: from the boilerplate (no orders guard any more; passwords ≥12 chars; new users default to ADMIN). Only active ADMINs with a password can sign in.
  - `src/stats/routes.ts` `GET /api/stats/dashboard`: counts, hours per class, latest 3 news, and hints from `src/stats/attention.ts` (services without PDF, classes without courses, shared PDFs).
- Uploads (`src/lib/upload.ts`): multer memory storage, one file ≤4 MB (Vercel's body limit is 4.5 MB), MIME allowlist plus a magic-byte check (`sniffType`), random UUID names, `put()` to Blob with `access: 'public'`; `requireUploads` answers 503 without `BLOB_STORE_ID` (Vercel, OIDC) or `BLOB_READ_WRITE_TOKEN` (local). Replaced or deleted files are removed from Blob after the row changes (failures are logged).
- Admin pages (`public/admin/`): `index.html` (sign-in, `js/login.js`), `dashboard`, `curricula`, `courses`, `services`, `gallery`, `news` (Quill from `public/vendor/quill`), `users`. Each loads `/js/layout.js` (Greek `NAV`, sidebar/top bar), `/js/auth.js` (`apiFetch`, `requireSession`), `/js/ui.js` (`esc`, `toast`, `readError`, `showFieldErrors`, `showFormError`, `confirmDialog`, `apiJson`, `wireClose`, `messageRow`, `classLabel`, `formatDate`) and its own `/admin/js/<page>.js`. **No inline scripts or handlers** (the CSP is `script-src 'self'`). All links inside the admin are absolute (`/admin/...`). `esc()` every API value put into `innerHTML`. Styles: `src/styles/admin.css` → `public/css/admin.css`. Font Awesome 6.5.2 loads from cdnjs with an SRI hash; change the hash with the version.
- `scripts/copy-vendor.mjs` copies Leaflet and Quill into `public/vendor/` at build time (gitignored, like `public/css/`).

## Auth and security

- From the boilerplate: 15-minute HS256 JWT in an httpOnly `access_token` cookie; rotating refresh token (SHA-256 in `RefreshToken`, reuse revokes all sessions, so `auth.js` runs refreshes one at a time across tabs with a Web Lock); argon2id via `@node-rs/argon2`; login answers the same error for every failure.
- Secure cookies and `upgrade-insecure-requests` apply when `NODE_ENV=production` or `VERCEL` is set.
- CSRF double-submit: readable `csrf_token` cookie + `X-CSRF-Token` header + same-origin `Origin` / `Sec-Fetch-Site` on every changing `/api` request, the public contact form included. Admin code must use `apiFetch`; `site.js` adds the header itself.
- CSP (`src/lib/security.ts`, repeated in `vercel.json`; a test keeps them equal): scripts `'self'` only; styles `'self' 'unsafe-inline'` + Google Fonts + cdnjs (Font Awesome in the admin); images `'self' data:` + `*.public.blob.vercel-storage.com` + `tile.openstreetmap.org`.
- **Accepted risk: in-memory rate limits.** `RATE_LIMIT_STORE=memory` on Vercel, no Redis: limits are per instance and reset on cold starts, so they slow down abuse but are not a hard cap. Chris accepted this for this project. Adding Redis later only needs `REDIS_URL` (the Redis store code is still in `security.ts`).
- Known limits: admin pages are static and hide themselves client-side; only the API protects data.

## Deploy (Vercel)

- Follow the `vercel-deploy` skill. Git-only deploys. `vercel-build` runs `prisma migrate deploy` only when `VERCEL_ENV=production`, then `npm run build`.
- Env vars (dashboard, Sensitive): Prisma Postgres (separate Production and Preview databases), `JWT_SECRET` per environment, `RATE_LIMIT_STORE=memory`, `BLOB_STORE_ID` (Blob store integration; one public store per environment, Production's connected with prefix `BLOB_PROD` and copied into a Production-only `BLOB_STORE_ID`), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_TO`, `CONTACT_FROM`. `SEED_ADMIN_*` are only for seeding from the PC.
- **`sanitize-html` is pinned to 2.19.0 with `overrides` → `htmlparser2 ^10.1.0`.** `sanitize-html` is CommonJS and 2.19 needs `htmlparser2` 12, which is ESM-only; Vercel's Node cannot `require()` ES modules, so every request crashed (`ERR_REQUIRE_ESM`). Older `sanitize-html` versions have known XSS advisories, hence the override. `tests/content.test.ts` loads it with `--no-experimental-require-module` to catch a regression. Remove the override only after checking a Preview.

## Design

- Chosen mockup: `C:\Claude Code\Atherasofia-design\index-ochra-green.html` (Ώχρα layout in the Ελιά greens) and `admin/*.html`. Tokens: green `#8DB33A`, leaf `#EEF3E2`, moss `#C8DD94`, ink `#1B2112`, graphite `#4E5741`, rule `#C9DCEB`, paper `#F7F9F2` (admin), danger `#B42318`; font Alegreya Sans (Greek). Ruled-notebook hero, hard ink shadows, polaroid photos, notebook-tab programmes with one square per weekly hour.
- WCAG 2.2 AA: keep visible focus, 44 px targets, labels and per-field errors, `lang="el"`, alt text (the photo dialog asks for a description).
- Previews: screenshots in `previews/` (`<page>-desktop.png` 1440×900, `<page>-phone.png` 390×844) against the running server with seeded data.
