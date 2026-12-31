import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from 'fastify';
import fastifyStatic from '@fastify/static';
import { AppDb, CHEER_KINDS, type CheerKind } from './db';
import type { ServerConfig } from './config';

export interface BuildAppOptions {
  config: ServerConfig;
  /** Optional external database (tests); the app only closes databases it owns. */
  db?: AppDb;
  serveStatic?: boolean;
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RATE_WINDOW_MS = 60_000;

class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(private readonly max: number) {}

  consume(ip: string, now: number = Date.now()): { allowed: boolean; retryAfter: number } {
    const recent = (this.hits.get(ip) ?? []).filter((time) => now - time < RATE_WINDOW_MS);
    if (recent.length >= this.max) {
      this.hits.set(ip, recent);
      const waitMs = Math.max(1, recent[0] + RATE_WINDOW_MS - now);
      return { allowed: false, retryAfter: Math.ceil(waitMs / 1000) };
    }
    recent.push(now);
    this.hits.set(ip, recent);

    if (this.hits.size > 5000) {
      for (const [key, times] of this.hits) {
        if (!times.some((time) => now - time < RATE_WINDOW_MS)) this.hits.delete(key);
      }
    }
    return { allowed: true, retryAfter: 0 };
  }
}

function isApiUrl(url: string): boolean {
  return url === '/api' || url.startsWith('/api/');
}

function isExactObject(value: unknown, expected: readonly string[]): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === expected.length && keys.every((key) => expected.includes(key));
}

function isAllowedOrigin(request: FastifyRequest, config: ServerConfig): boolean {
  const origin = request.headers.origin;
  if (origin) {
    if (config.allowedOrigins.includes(origin)) return true;
    try {
      const parsed = new URL(origin);
      if (parsed.host === request.headers.host) return true;
    } catch {
      return false;
    }
    return false;
  }
  return true;
}

function staticCacheControl(url: string): string | null {
  const pathname = url.split('?')[0];
  if (pathname.startsWith('/_astro/')) return 'public, max-age=31536000, immutable';
  if (/\.(?:png|jpg|jpeg|webp|svg|ico)$/i.test(pathname)) return 'public, max-age=3600';
  if (/\.(?:json|xml|txt)$/i.test(pathname)) return 'public, max-age=3600';
  if (pathname.endsWith('/') || pathname.endsWith('.html') || !path.extname(pathname)) {
    return 'no-cache';
  }
  return 'public, max-age=3600';
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { config } = options;
  const serveStatic = options.serveStatic !== false;
  let db: AppDb | null = options.db ?? null;
  const ownsDb = !options.db;
  if (config.apiEnabled && !db) {
    db = new AppDb(config.dbPath);
  }

  const app = Fastify({
    logger: false,
    trustProxy: config.trustProxy,
    bodyLimit: 64 * 1024,
  });

  const limiter = new RateLimiter(config.rateLimitMax);

  const guardPost = (request: FastifyRequest, reply: FastifyReply): boolean => {
    if (!isAllowedOrigin(request, config)) {
      void reply.code(403).send({ error: 'forbidden' });
      return true;
    }
    const fetchSite = request.headers['sec-fetch-site'];
    if (typeof fetchSite === 'string' && fetchSite !== 'same-origin' && fetchSite !== 'none') {
      void reply.code(403).send({ error: 'forbidden' });
      return true;
    }
    const contentType = (request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    if (contentType !== 'application/json') {
      void reply.code(415).send({ error: 'unsupported_media_type' });
      return true;
    }
    const rate = limiter.consume(request.ip);
    if (!rate.allowed) {
      void reply.header('Retry-After', String(rate.retryAfter));
      void reply.code(429).send({ error: 'rate_limited', retryAfter: rate.retryAfter });
      return true;
    }
    return false;
  };

  if (config.apiEnabled && db) {
    const database = db;
    app.get('/api/visits', async () => ({ total: database.getVisitTotal() }));

    app.post('/api/visits', { bodyLimit: 1024 }, async (request, reply) => {
      if (guardPost(request, reply)) return;
      const body: unknown = request.body;
      if (!isExactObject(body, ['visitId']) || typeof body.visitId !== 'string' || !UUID_V4.test(body.visitId)) {
        return reply.code(400).send({ error: 'bad_request' });
      }
      return reply.send({ number: database.postVisit(body.visitId) });
    });

    if (config.cheersEnabled) {
      app.get('/api/cheers', async () => database.getCheers());

      app.post('/api/cheers', { bodyLimit: 1024 }, async (request, reply) => {
        if (guardPost(request, reply)) return;
        const body: unknown = request.body;
        if (
          !isExactObject(body, ['kind', 'eventId']) ||
          typeof body.kind !== 'string' ||
          !(CHEER_KINDS as readonly string[]).includes(body.kind) ||
          typeof body.eventId !== 'string' ||
          !UUID_V4.test(body.eventId)
        ) {
          return reply.code(400).send({ error: 'bad_request' });
        }
        const result = database.postCheer(body.eventId, body.kind as CheerKind);
        if (result.conflict) return reply.code(409).send({ error: 'kind_mismatch' });
        return reply.send(result.counts);
      });
    }
  }

  app.addHook('onSend', async (request, reply, payload) => {
    void reply.header('X-Content-Type-Options', 'nosniff');
    void reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (isApiUrl(request.url)) {
      void reply.header('Cache-Control', 'no-store');
    } else if (!reply.getHeader('cache-control')) {
      const cache = staticCacheControl(request.url);
      if (cache) void reply.header('Cache-Control', cache);
    }
    return payload;
  });

  let notFoundHtml: string | null = null;
  if (serveStatic) {
    if (!existsSync(path.join(config.distDir, 'index.html'))) {
      throw new Error(`Static site not found at ${config.distDir}. Run "npm run build" first.`);
    }
    try {
      notFoundHtml = readFileSync(path.join(config.distDir, '404.html'), 'utf8');
    } catch {
      notFoundHtml = null;
    }
    await app.register(fastifyStatic, {
      root: config.distDir,
      prefix: '/',
      index: ['index.html'],
      cacheControl: false,
      etag: true,
      lastModified: true,
    });
  } else if (config.apiEnabled) {
    // API-only test harness: no static fallback.
  }

  app.setNotFoundHandler((request, reply) => {
    if (isApiUrl(request.url)) {
      return reply.code(404).send({ error: 'not_found' });
    }
    if ((request.method === 'GET' || request.method === 'HEAD') && notFoundHtml) {
      return reply.code(404).type('text/html; charset=utf-8').send(notFoundHtml);
    }
    return reply.code(404).type('text/plain; charset=utf-8').send('Not found');
  });

  app.setErrorHandler((error, request, reply) => {
    if (!isApiUrl(request.url)) {
      return reply.code(500).type('text/plain; charset=utf-8').send('Internal Server Error');
    }
    const rawStatus = typeof error.statusCode === 'number' ? error.statusCode : 500;
    const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
    let code = 'server_error';
    if (status === 413) code = 'payload_too_large';
    else if (status === 415) code = 'unsupported_media_type';
    else if (status === 400) code = 'bad_request';
    return reply.code(status).send({ error: code });
  });

  app.addHook('onClose', async () => {
    if (ownsDb && db) db.close();
  });

  return app;
}
