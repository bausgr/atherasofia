// HTTP-level tests that never reach the database: they cover routing, the auth guard and
// request validation, which all reject before any query runs.
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

let server: Server;
let base: string;

beforeAll(async () => {
  process.env.JWT_SECRET ??= 'test-secret-for-vitest-only-0123456789abcdef';
  // A placeholder URL is enough: these requests are rejected before any query.
  process.env.DATABASE_URL ??= 'postgresql://unused:unused@127.0.0.1:1/unused';
  const { createApp } = await import('../src/create-app.js');
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe('routing', () => {
  it('serves the health check', async () => {
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('answers unknown API routes with JSON 404', async () => {
    const res = await fetch(`${base}/api/does-not-exist`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Δεν βρέθηκε.' });
  });

  it('serves the admin sign-in page under /admin/', async () => {
    const res = await fetch(`${base}/admin/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('id="loginForm"');
    expect(html).toContain('/admin/js/login.js');
  });

  it('answers unknown pages with the HTML 404 page', async () => {
    const res = await fetch(`${base}/no-such-page`);
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('text/html');
  });
});

// State-changing requests need the CSRF cookie and matching header (see security.test.ts).
const TOKEN = 'a'.repeat(43);
const csrf = { cookie: `csrf_token=${TOKEN}`, 'X-CSRF-Token': TOKEN };

describe('auth guard', () => {
  const protectedRoutes: [string, string][] = [
    ['GET', '/api/auth/me'],
    ['GET', '/api/users'],
    ['POST', '/api/users'],
    ['PATCH', '/api/users/1'],
    ['DELETE', '/api/users/1'],
    ['GET', '/api/curricula'],
    ['POST', '/api/curricula'],
    ['PATCH', '/api/curricula/1'],
    ['DELETE', '/api/curricula/1'],
    ['GET', '/api/courses'],
    ['POST', '/api/courses'],
    ['PATCH', '/api/courses/1'],
    ['DELETE', '/api/courses/1'],
    ['GET', '/api/services'],
    ['POST', '/api/services'],
    ['PATCH', '/api/services/1'],
    ['PUT', '/api/services/1/file'],
    ['DELETE', '/api/services/1/file'],
    ['DELETE', '/api/services/1'],
    ['GET', '/api/gallery'],
    ['POST', '/api/gallery'],
    ['PATCH', '/api/gallery/1'],
    ['DELETE', '/api/gallery/1'],
    ['GET', '/api/news'],
    ['GET', '/api/news/1'],
    ['POST', '/api/news'],
    ['PATCH', '/api/news/1'],
    ['DELETE', '/api/news/1'],
    ['GET', '/api/stats/dashboard'],
  ];

  it.each(protectedRoutes)('%s %s needs a session', async (method, path) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...csrf }, body: method === 'GET' ? undefined : '{}' });
    expect(res.status).toBe(401);
  });

  it('rejects a forged access token cookie', async () => {
    const res = await fetch(`${base}/api/users`, { headers: { cookie: 'access_token=eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.' } });
    expect(res.status).toBe(401);
  });

  it('refresh without a cookie fails cleanly', async () => {
    const res = await fetch(`${base}/api/auth/refresh`, { method: 'POST', headers: csrf });
    expect(res.status).toBe(401);
  });
});

describe('login validation', () => {
  const login = (body: string) =>
    fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...csrf }, body });

  it('rejects malformed JSON with 400, not 500', async () => {
    const res = await login('{not json');
    expect(res.status).toBe(400);
  });

  it('rejects missing or invalid fields with 400', async () => {
    expect((await login('{}')).status).toBe(400);
    expect((await login(JSON.stringify({ email: 'not-an-email', password: 'x' }))).status).toBe(400);
    expect((await login(JSON.stringify({ email: 'a@example.com', password: '' }))).status).toBe(400);
  });
});

// The contact limiter allows 5 requests per 15 minutes per IP. Each test here gets its own app, and so its
// own in-memory limiter, so tests can be added without running into a 429.
describe('contact form', () => {
  let contactServer: Server;
  let contactBase: string;
  beforeEach(async () => {
    const { createApp } = await import('../src/create-app.js');
    contactServer = createApp().listen(0);
    await new Promise((resolve) => contactServer.once('listening', resolve));
    contactBase = `http://127.0.0.1:${(contactServer.address() as AddressInfo).port}`;
  });
  afterEach(() => new Promise<void>((resolve) => contactServer.close(() => resolve())));

  const send = (body: unknown, headers: Record<string, string> = csrf) =>
    fetch(`${contactBase}/api/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const valid = { name: 'Μαρία Παπαδοπούλου', email: 'maria@example.com', message: 'Θα ήθελα πληροφορίες για τη Β΄ Λυκείου.' };

  it('needs the CSRF token like every other API call', async () => {
    expect((await send(valid, {})).status).toBe(403);
  });

  it('rejects invalid fields with 400 and a message per field', async () => {
    const res = await send({ name: 'Μ', email: 'not-an-email', message: 'σύντομο' });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(Object.keys(body.fields).sort()).toEqual(['email', 'message', 'name']);
  });

  it('rejects line breaks in the name (it goes into the subject)', async () => {
    expect((await send({ ...valid, name: 'Μαρία\r\nBcc: x@example.com' })).status).toBe(400);
  });

  it('answers a filled honeypot like a success without sending anything', async () => {
    const res = await send({ ...valid, website: 'https://spam.example' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('says so (503) when SMTP is not configured here', async () => {
    // Clear any SMTP settings from a local .env, so this test never sends real mail.
    const saved = process.env.SMTP_HOST;
    delete process.env.SMTP_HOST;
    try {
      expect((await send(valid)).status).toBe(503);
    } finally {
      if (saved !== undefined) process.env.SMTP_HOST = saved;
    }
  });
});
