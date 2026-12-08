import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { rateLimit, type Store } from 'express-rate-limit';
import {
  contentSecurityPolicy,
  crossOriginOpenerPolicy,
  crossOriginResourcePolicy,
  originAgentCluster,
  referrerPolicy,
  strictTransportSecurity,
  xContentTypeOptions,
  xDnsPrefetchControl,
  xDownloadOptions,
  xFrameOptions,
  xPermittedCrossDomainPolicies,
  xPoweredBy,
  xXssProtection,
} from 'helmet';
import { RedisStore, type RedisReply } from 'rate-limit-redis';
import { createClient } from 'redis';

// Vercel previews may run without NODE_ENV=production; they are HTTPS too, so treat them as production.
const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

export const CSRF_COOKIE = 'csrf_token';
export const CSRF_HEADER = 'x-csrf-token';

/**
 * Security headers. Scripts come only from this site (Tailwind is built locally, page scripts are files, no
 * inline handlers). Styles keep 'unsafe-inline' for the style attributes set by Leaflet, Quill and the bars.
 * Images may come from Vercel Blob (uploads) and OpenStreetMap (map tiles). Keep vercel.json in step.
 */
export function securityHeaders(): RequestHandler {
  // helmet()'s defaults, built from its named middlewares: Vercel's TypeScript build types the default
  // `helmet` import as the module namespace ("not callable"), while the named exports type the same everywhere.
  const middlewares = [
    contentSecurityPolicy({
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com'],
        imgSrc: ["'self'", 'data:', 'https://*.public.blob.vercel-storage.com', 'https://tile.openstreetmap.org'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        // Would break plain-http localhost; only upgrade in production.
        upgradeInsecureRequests: isProduction ? [] : null,
      },
    }),
    crossOriginOpenerPolicy(),
    crossOriginResourcePolicy(),
    originAgentCluster(),
    referrerPolicy(),
    strictTransportSecurity(),
    xContentTypeOptions(),
    xDnsPrefetchControl(),
    xDownloadOptions(),
    xFrameOptions(),
    xPermittedCrossDomainPolicies(),
    xPoweredBy(),
    xXssProtection(),
  ];
  return (req, res, next) => {
    let index = 0;
    const run = (err?: unknown) => {
      const middleware = middlewares[index++];
      if (err || !middleware) return next(err);
      middleware(req, res, run);
    };
    run();
  };
}

/** Redis URL for the shared rate-limit store. The Upstash Vercel integration sets REDIS_URL (older ones KV_URL). */
export function redisUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return env.REDIS_URL || env.KV_URL || undefined;
}

const REDIS_TIMEOUT_MS = 2000;

/** Rejects if the promise takes longer than `ms`, so a stalled Redis turns into a quick 500. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Redis command timed out')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

type RedisClient = ReturnType<typeof createClient>;
let redisClient: Promise<RedisClient> | undefined;

/** One shared, lazily connected client per instance (reused across requests on Fluid compute). */
function getRedis(url: string): Promise<RedisClient> {
  redisClient ??= createClient({
    url,
    // Fail fast during an outage instead of queueing commands until the function times out.
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 2000,
      reconnectStrategy: (retries: number) => (retries > 3 ? new Error('Redis unreachable') : Math.min(retries * 100, 500)),
    },
  })
    // Without a listener node-redis crashes the process on connection errors; it reconnects itself.
    .on('error', (err: Error) => console.error('Redis error:', err.message))
    .connect()
    .catch((err: unknown) => {
      redisClient = undefined; // retry on the next request
      throw err;
    }) as Promise<RedisClient>;
  return redisClient;
}

let warnedMemoryStore = false;

/**
 * Store for the rate limiters: Redis when a URL is configured, so limits are shared by all serverless
 * instances and survive restarts; otherwise express-rate-limit's in-memory store (local dev and tests).
 * Production without Redis refuses to start, because in-memory limits are per instance and reset on every
 * cold start, unless RATE_LIMIT_STORE=memory accepts that explicitly (e.g. a private demo).
 */
export function limiterStore(name: string, env: NodeJS.ProcessEnv = process.env): Store | undefined {
  const url = redisUrl(env);
  if (!url) {
    if (env.NODE_ENV === 'production' || env.VERCEL) {
      if (env.RATE_LIMIT_STORE !== 'memory') {
        throw new Error('REDIS_URL is not set. Rate limiting needs Redis in production (or set RATE_LIMIT_STORE=memory).');
      }
      if (!warnedMemoryStore) {
        warnedMemoryStore = true;
        console.warn('RATE_LIMIT_STORE=memory: rate limits are per instance and reset on restart. Use Redis for real use.');
      }
    }
    return undefined;
  }
  return new RedisStore({
    prefix: `rl:${name}:`,
    sendCommand: (...args: string[]) =>
      withTimeout(
        getRedis(url).then((client) => client.sendCommand(args) as Promise<RedisReply>),
        REDIS_TIMEOUT_MS,
      ),
  });
}

/**
 * Per-IP rate limiter answering 429 JSON. `name` keeps each limiter's Redis keys apart.
 * If Redis is unreachable the request fails (500) instead of skipping the limit.
 */
export function createLimiter(options: {
  name: string;
  windowMs: number;
  limit: number;
  message?: string;
}): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    store: limiterStore(options.name),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ error: options.message ?? 'Πάρα πολλά αιτήματα. Δοκιμάστε ξανά σε λίγο.' });
    },
  });
}

const CSRF_TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

/** Cookie the browser script copies into the X-CSRF-Token header (double-submit). Not httpOnly on purpose. */
function csrfCookieOptions() {
  return { httpOnly: false, secure: isProduction, sameSite: 'lax' as const, path: '/' };
}

/** Gives every client a CSRF token cookie, including on the static pages, so the sign-in page has one. */
export function issueCsrfCookie(req: Request, res: Response, next: NextFunction) {
  // Replace anything that isn't the 43-char base64url token this server issues (e.g. a planted value).
  if (!CSRF_TOKEN_FORMAT.test(req.cookies?.[CSRF_COOKIE] ?? '')) {
    const token = crypto.randomBytes(32).toString('base64url');
    res.cookie(CSRF_COOKIE, token, csrfCookieOptions());
    // Make it visible to the check below if this same request is state-changing.
    req.cookies = { ...req.cookies, [CSRF_COOKIE]: token };
  }
  next();
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function sameOrigin(req: Request): boolean {
  // Browsers send Sec-Fetch-Site on every request; reject anything cross-site.
  const site = req.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = req.get('origin');
  if (origin) {
    try {
      return new URL(origin).host === req.get('host');
    } catch {
      return false;
    }
  }
  return true;
}

function tokensMatch(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || !a) return false;
  // Compare byte lengths, not string lengths: non-ASCII text of equal length would make timingSafeEqual throw.
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/** CSRF protection for state-changing requests: Origin / Sec-Fetch-Site check plus a double-submit token. */
export function csrfProtection(req: Request, res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (!sameOrigin(req) || !tokensMatch(req.get(CSRF_HEADER), req.cookies?.[CSRF_COOKIE])) {
    res.status(403).json({ error: 'Η σελίδα έληξε. Ανανεώστε τη σελίδα και δοκιμάστε ξανά.' });
    return;
  }
  next();
}
