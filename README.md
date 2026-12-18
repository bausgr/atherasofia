# Αθέρα Σοφία: website and admin panel

The website of **Φροντιστήρια Μέσης Εκπαίδευσης Αθέρα Σοφία** (Πάτημα Χαλανδρίου), rebuilt in Node.js with a new design. It replaces the old PHP 8 + MySQL app, with the same content and features.

- **Public site** (`/`): one Greek page with the school's history, the programmes of every class with weekly hours, the educational services with information PDFs, the career-guidance test (Σ.Ε.Π.), the primary-school programme, news (only when there are any), photos, a contact form and a map of the two branches.
- **Admin panel** (`/admin/`): sign in to edit classes, courses, services and their PDFs, photos, news and admin users.

## Stack

| Part | Technology |
| --- | --- |
| Server | Node.js 22, Express 5, TypeScript (strict, ESM) |
| Public pages | EJS, rendered on the server |
| Admin pages | Static HTML + plain JavaScript, JSON API |
| Database | PostgreSQL via Prisma 7 (driver adapter `@prisma/adapter-pg`) |
| Styles | Tailwind CSS v4, built with the CLI (no CDN) |
| Validation | Zod 4 |
| Auth | argon2id passwords, 15-minute JWT in an httpOnly cookie, rotating refresh tokens |
| Uploads | Vercel Blob (photos, PDFs) |
| Contact mail | Nodemailer over SMTP |
| News editor | Quill 2 (self-hosted), HTML cleaned with sanitize-html |
| Map | Leaflet + OpenStreetMap tiles |
| Tests | Vitest |
| Hosting | Vercel |

## Getting started

Requirements: Node.js 22, a local PostgreSQL database.

1. Install the dependencies (this also generates the Prisma client):

   ```powershell
   npm ci
   ```

2. Copy `.env.example` to `.env` and fill in the values. Locally `DATABASE_URL` and `DIRECT_URL` are the same connection string. `BLOB_READ_WRITE_TOKEN` is only needed to test uploads, and the `SMTP_*` / `CONTACT_*` values only to test the contact form.

3. Create the tables and load the content:

   ```powershell
   npm run db:migrate -- --name init
   ```

   ```powershell
   npm run db:seed
   ```

   The first migration creates `prisma/migrations/`: commit that folder, because Production runs `prisma migrate deploy` from it and would otherwise create no tables.

   The seed loads the classes, courses, services and photos of the old site and creates the admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`. Running it again resets that content (news and users are kept) and the admin's password.

4. Start the server:

   ```powershell
   npm run dev
   ```

   Site: http://localhost:3000. Admin: http://localhost:3000/admin/

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Builds CSS and vendor files, then runs the server with auto-reload |
| `npm run dev:css` | Rebuilds the public site CSS on every change (run next to `dev`) |
| `npm run build` | CSS + vendor files + TypeScript compile to `dist/` |
| `npm start` | Runs the compiled server |
| `npm run typecheck` / `lint` / `test` | Type check, ESLint, Vitest |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:seed` | Loads the site content and the admin |
| `npm run vercel-build` | Vercel build: migrations on Production only, then `build` |

## Project structure

```
prisma/            schema.prisma, seed.ts (content of the old site)
public/
  admin/           admin pages (index.html = sign-in) and their scripts in admin/js/
  js/              site.js (public page) and the admin shell: layout.js, auth.js, ui.js
  images/          logo, favicon, hero and branch photos
  legacy/          photos and the PDF carried over from the old site
  css/, vendor/    built at npm run build (not in git)
scripts/           copy-vendor.mjs (Leaflet, Quill into public/vendor)
src/
  server.ts        entry point (Vercel and local)
  create-app.ts    Express app: security, routers, static files, errors
  site/            public page: routes, view model, content.ts (phone, email, hours, social links)
  contact/         POST /api/contact
  auth/ users/     sign-in, sessions, admin users
  curricula/ courses/ services/ gallery/ news/ stats/   admin API
  lib/             http helpers, security, uploads, sanitising, mail
  styles/          Tailwind sources: site.css, admin.css
tests/             Vitest tests (no database needed)
views/             EJS templates of the public page
```

## Contact details

The phone, email, opening hours and social links shown on the site are in `src/site/content.ts`. Empty values are hidden, so the site works before they are filled in. They still need to be sent by the school.

## Deploying (Vercel)

Deploys go through Git: a branch push creates a Preview, a merge into `main` releases to Production.

- Vercel project settings: Node.js 22.x.
- Storage: Prisma Postgres (separate databases for Production and Preview) and a Blob store.
- Environment variables (Sensitive): `JWT_SECRET` (different per environment), `RATE_LIMIT_STORE=memory`, `BLOB_STORE_ID` (set by the Blob store integration; one public store per environment), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_TO`, `CONTACT_FROM`. The database variables come from the Prisma Postgres integration.
- `vercel-build` runs `prisma migrate deploy` on Production only. The Preview database is migrated and seeded from the PC.
- The CDN serves `public/`; the server function renders `/` and answers `/api/*`.

Rate limits use the in-memory store (`RATE_LIMIT_STORE=memory`): each server instance counts on its own and the counts reset on cold starts. This was accepted for this project; setting `REDIS_URL` switches to a shared Redis store.

## Data fixes

The content comes from the old database (`atherasofia25.sql`). These obvious errors were corrected in the seed:

- «AΛΓΕΒΡΑ» was spelled with a Latin «A»; it is now «Άλγεβρα».
- «Φυσική» (1 hour) was listed under Α΄ Λυκείου next to the 2-hour «Φυσική». It belongs to Β΄ Λυκείου, Μαθήματα Γενικής Παιδείας, whose order numbers skipped exactly that position.
- Titles were in capitals with stray spaces; they are now in sentence case and trimmed. Class names and groups are split into a title and a subtitle (e.g. «Γ΄ Λυκείου» + «Ομάδα Θετικών Σπουδών»).
- Order numbers were renumbered 1, 2, 3… inside each class.
- Three services pointed at the same PDF (`protypa.pdf`); they still do, and the dashboard points this out. «Μαθησιακές δυσκολίες» has no PDF and shows «Πληροφορίες στη γραμματεία».
- The unused `admin` table and the plain-text password of the old app were not carried over.

## From PHP to Node

| Old PHP app | New app |
| --- | --- |
| `public/index.php` + `app/Router.php` | `src/server.ts`, `src/create-app.ts` (Express) |
| `views/index.php` | `views/index.ejs` + `src/site/routes.ts` |
| `HomeController` | `src/site/routes.ts` |
| `MailController` (Gmail SMTP, password in the code) | `src/contact/routes.ts` + `src/lib/mail.ts` (SMTP settings in environment variables) |
| `CurriculumController`, `CourseController` | `src/curricula/`, `src/courses/` |
| `ServiceController` (PDF upload to disk) | `src/services/` (PDF upload to Vercel Blob) |
| `GalleryController` (image upload to disk) | `src/gallery/` (image upload to Vercel Blob) |
| `NewsController` (TinyMCE) | `src/news/` (Quill, HTML cleaned on the server) |
| `UserController`, `Authentication.php` (PHP session) | `src/users/`, `src/auth/` (JWT cookie + refresh tokens) |
| `InvoiceController` (unused, no views) | not carried over |
| MySQL tables | Prisma models: `Curriculum`, `Course`, `Service`, `GalleryImage`, `News`, `User`, `RefreshToken` |
| SB Admin / Bootstrap admin | `public/admin/` in the new design |
| Bootstrap + custom CSS on the public site | Tailwind CSS v4 (`src/styles/`) |

Security changes along the way: every admin API route now checks the session and the admin role (many PHP admin routes did not), all input is validated with Zod, uploads are checked by type, size and content and stored under random names, news HTML is sanitised, and every changing request needs a CSRF token.
