import 'dotenv/config';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authRouter } from './auth/routes.js';
import { contactRouter } from './contact/routes.js';
import { coursesRouter } from './courses/routes.js';
import { curriculaRouter } from './curricula/routes.js';
import { galleryRouter } from './gallery/routes.js';
import { newsRouter } from './news/routes.js';
import { servicesRouter } from './services/routes.js';
import { siteRouter } from './site/routes.js';
import { statsRouter } from './stats/routes.js';
import { createLimiter, csrfProtection, issueCsrfCookie, securityHeaders } from './lib/security.js';
import { usersRouter } from './users/routes.js';

// public/ and views/ sit next to src/ and dist/, so resolve them from this file's folder.
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(rootDir, 'public');
const viewsDir = path.join(rootDir, 'views');

/** Builds the Express app without listening, so tests can start it on a random port. */
export function createApp() {
  const app = express();

  // On Vercel the edge overwrites X-Forwarded-For with the real client IP, so trust exactly one hop
  // (req.ip then keys the rate limiters per visitor). Elsewhere stay off so the header can't be spoofed.
  if (process.env.VERCEL) app.set('trust proxy', 1);
  app.set('view engine', 'ejs');
  app.set('views', viewsDir);

  app.use(securityHeaders());
  // Limiters run before body parsing and the CSRF check, so malformed, oversized or forged
  // requests are throttled too.
  app.use('/api', createLimiter({ name: 'api', windowMs: 60_000, limit: 300 }));
  app.use(
    '/api/auth/login',
    createLimiter({
      name: 'login',
      windowMs: 15 * 60_000,
      limit: 10,
      message: 'Πάρα πολλές προσπάθειες σύνδεσης. Δοκιμάστε ξανά σε 15 λεπτά.',
    }),
  );
  app.use('/api/auth/refresh', createLimiter({ name: 'refresh', windowMs: 60_000, limit: 30 }));
  app.use(
    '/api/contact',
    createLimiter({
      name: 'contact',
      windowMs: 15 * 60_000,
      limit: 5,
      message: 'Στείλατε πολλά μηνύματα σε λίγο χρόνο. Δοκιμάστε ξανά αργότερα ή καλέστε μας.',
    }),
  );
  // API responses carry session data: never let a shared cache store them.
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(issueCsrfCookie);
  app.use('/api', csrfProtection);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/contact', contactRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/curricula', curriculaRouter);
  app.use('/api/courses', coursesRouter);
  app.use('/api/services', servicesRouter);
  app.use('/api/gallery', galleryRouter);
  app.use('/api/news', newsRouter);
  app.use('/api/stats', statsRouter);

  // Unknown API routes return JSON, not the static 404 page.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Δεν βρέθηκε.' });
  });

  // The public page, rendered from the database.
  app.use(siteRouter);

  // Local only: on Vercel the CDN serves public/ (admin pages under /admin/) and express.static is ignored.
  app.use(express.static(publicDir));

  app.use((_req, res) => {
    res.status(404).type('html').send(PAGE_404);
  });

  // Express 5 forwards rejected async handlers here.
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const isApi = req.originalUrl.startsWith('/api');
    // Body-parser errors (malformed JSON, body too large) carry their own 4xx status.
    const status = (err as { status?: number }).status;
    if (status && status >= 400 && status < 500) {
      res.status(status).json({ error: 'Μη έγκυρο αίτημα.' });
      return;
    }
    console.error(err);
    if (isApi) res.status(500).json({ error: 'Κάτι πήγε στραβά. Δοκιμάστε ξανά.' });
    else res.status(500).type('html').send(PAGE_500);
  });

  return app;
}

const page = (title: string, text: string) => `<!DOCTYPE html><html lang="el"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Αθέρα Σοφία</title>
<link rel="stylesheet" href="/css/site.css"></head><body><main class="wrap section"><h1 class="h2">${title}</h1>
<p class="mt-4 lead">${text}</p><p class="mt-8"><a class="btn btn-ink" href="/">Αρχική σελίδα</a></p></main></body></html>`;
const PAGE_404 = page('Η σελίδα δεν βρέθηκε', 'Η διεύθυνση που ανοίξατε δεν υπάρχει. Ξεκινήστε από την αρχική σελίδα.');
const PAGE_500 = page('Κάτι πήγε στραβά', 'Η σελίδα δεν φορτώθηκε. Δοκιμάστε ξανά σε λίγο.');
