// End-to-end test of the contact form's mail path: POST /api/contact → Nodemailer → a local SMTP server
// (smtp-server, 127.0.0.1 only). It checks what actually goes over the wire: STARTTLS, the login, the
// envelope, the headers and the body, plus the 502 answers when the server refuses the login or the message.
// It never touches the database and never sends real mail: all SMTP/contact variables point at the local server.
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SMTPServer } from 'smtp-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

// Test-only login for the local server.
const USER = 'contact-test';
const PASS = 'local-test-pass';

type Received = { from: string | false; to: string[]; user: unknown; secure: boolean; raw: string };
let received: Received[] = [];
let acceptLogin = true;
let acceptMessage = true;

// The local server uses smtp-server's built-in self-signed certificate, so the client must not verify it.
// Vitest runs every test file in its own worker, so this setting stays inside this file.
const savedEnv: Record<string, string | undefined> = {};
const testEnv = {
  SMTP_PORT: '', // set once the server listens
  SMTP_HOST: '127.0.0.1',
  SMTP_USER: USER,
  SMTP_PASS: PASS,
  CONTACT_TO: 'office@example.com',
  CONTACT_FROM: 'site@example.com',
  NODE_TLS_REJECT_UNAUTHORIZED: '0',
};

const smtp = new SMTPServer({
  // STARTTLS stays on and plain-text login is refused, as on a real provider (port 587).
  allowInsecureAuth: false,
  authMethods: ['PLAIN', 'LOGIN'],
  logger: false,
  onAuth(auth, _session, callback) {
    if (acceptLogin && auth.username === USER && auth.password === PASS) return callback(null, { user: auth.username });
    return callback(new Error('Invalid login'));
  },
  onData(stream, session, callback) {
    const chunks: Buffer[] = [];
    stream.on('data', (chunk: Buffer) => chunks.push(chunk));
    stream.on('end', () => {
      if (!acceptMessage) {
        const err = Object.assign(new Error('Message rejected'), { responseCode: 550 });
        return callback(err);
      }
      received.push({
        from: session.envelope.mailFrom && session.envelope.mailFrom.address,
        to: session.envelope.rcptTo.map((r) => r.address),
        user: session.user,
        secure: session.secure,
        raw: Buffer.concat(chunks).toString('utf8'),
      });
      callback(null);
    });
  },
});

beforeAll(async () => {
  await new Promise<void>((resolve) => smtp.listen(0, '127.0.0.1', resolve));
  testEnv.SMTP_PORT = String((smtp.server.address() as AddressInfo).port);
  for (const [key, value] of Object.entries(testEnv)) {
    savedEnv[key] = process.env[key];
    process.env[key] = value;
  }
  process.env.JWT_SECRET ??= 'test-secret-for-vitest-only-0123456789abcdef';
  process.env.DATABASE_URL ??= 'postgresql://unused:unused@127.0.0.1:1/unused';
});

afterAll(async () => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await new Promise<void>((resolve) => smtp.close(() => resolve()));
});

beforeEach(() => {
  received = [];
  acceptLogin = true;
  acceptMessage = true;
});

// --- A small MIME reader, enough for the plain-text messages Nodemailer builds here. ---

/** Splits a raw message into unfolded headers (lower-case names) and the body. */
function parseMessage(raw: string) {
  const split = raw.indexOf('\r\n\r\n');
  const head = raw.slice(0, split).replace(/\r\n[ \t]+/g, ' ');
  const headers: Record<string, string> = {};
  for (const line of head.split('\r\n')) {
    const colon = line.indexOf(':');
    headers[line.slice(0, colon).toLowerCase()] = line.slice(colon + 1).trim();
  }
  return { headers, body: raw.slice(split + 4) };
}

/** Decodes RFC 2047 encoded words (=?UTF-8?B?...?= and =?UTF-8?Q?...?=). */
function decodeWords(value: string) {
  return value
    .replace(/\?=\s+=\?/g, '?==?')
    .replace(/=\?utf-8\?([bq])\?([^?]*)\?=/gi, (_m, enc: string, text: string) =>
      enc.toLowerCase() === 'b'
        ? Buffer.from(text, 'base64').toString('utf8')
        : decodeQuotedPrintable(text.replace(/_/g, ' ')),
    );
}

function decodeQuotedPrintable(text: string) {
  const bytes = text.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_m, hex: string) => `%${hex}`);
  return decodeURIComponent(bytes.replace(/%(?![0-9A-F]{2})/gi, '%25'));
}

function decodeBody(headers: Record<string, string>, body: string) {
  const encoding = (headers['content-transfer-encoding'] ?? '7bit').toLowerCase();
  if (encoding === 'base64') return Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8');
  if (encoding === 'quoted-printable') return decodeQuotedPrintable(body);
  return body;
}

// --- Tests ---

const TOKEN = 'a'.repeat(43);
const csrf = { cookie: `csrf_token=${TOKEN}`, 'X-CSRF-Token': TOKEN };
const valid = {
  name: 'Μαρία Παπαδοπούλου',
  email: 'maria@example.com',
  phone: '210 680 0000',
  message: 'Θα ήθελα πληροφορίες για τη Β΄ Λυκείου.\nΕυχαριστώ!',
};

/** Posts to /api/contact on a fresh app (each app has its own contact rate limiter). */
async function send(body: unknown) {
  const { createApp } = await import('../src/create-app.js');
  const server: Server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return await fetch(`${base}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...csrf },
      body: JSON.stringify(body),
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe('contact mail over SMTP', () => {
  it('sends one plain-text message over STARTTLS, logged in, with the visitor as Reply-To', async () => {
    const res = await send(valid);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    expect(received).toHaveLength(1);
    const mail = received[0]!;
    expect(mail.secure).toBe(true);
    expect(mail.user).toBe(USER);
    expect(mail.from).toBe('site@example.com');
    expect(mail.to).toEqual(['office@example.com']);

    const { headers, body } = parseMessage(mail.raw);
    expect(headers.from).toBe('site@example.com');
    expect(headers.to).toBe('office@example.com');
    expect(decodeWords(headers['reply-to'] ?? '')).toMatch(/Μαρία Παπαδοπούλου.*<maria@example\.com>/);
    expect(decodeWords(headers.subject ?? '')).toBe('Μήνυμα από την ιστοσελίδα: Μαρία Παπαδοπούλου');
    expect(headers['content-type']).toMatch(/^text\/plain/);

    const text = decodeBody(headers, body).replace(/\r\n/g, '\n');
    expect(text).toContain('Όνομα: Μαρία Παπαδοπούλου');
    expect(text).toContain('Email: maria@example.com');
    expect(text).toContain('Τηλέφωνο: 210 680 0000');
    expect(text).toContain('Θα ήθελα πληροφορίες για τη Β΄ Λυκείου.\nΕυχαριστώ!');
  });

  it('leaves the phone line out when no phone is given', async () => {
    const res = await send({ ...valid, phone: '' });
    expect(res.status).toBe(200);
    expect(received).toHaveLength(1);
    const { headers, body } = parseMessage(received[0]!.raw);
    expect(decodeBody(headers, body)).not.toContain('Τηλέφωνο');
  });

  it('answers 502 when the SMTP server refuses the message', async () => {
    acceptMessage = false;
    const res = await send(valid);
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain('δεν στάλθηκε');
    expect(received).toHaveLength(0);
  });

  it('answers 502 when the SMTP login fails', async () => {
    acceptLogin = false;
    const res = await send(valid);
    expect(res.status).toBe(502);
    expect(received).toHaveLength(0);
  });
});
