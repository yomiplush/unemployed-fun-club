import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../server/app';
import type { ServerConfig } from '../../server/config';
import { AppDb } from '../../server/db';

const validId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function makeConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  return {
    port: 4321,
    host: '127.0.0.1',
    dbPath: ':memory:',
    distDir: path.resolve(process.cwd(), 'dist'),
    siteOrigin: 'https://club.example',
    allowedOrigins: ['https://club.example'],
    cheersEnabled: true,
    apiEnabled: true,
    trustProxy: false,
    rateLimitMax: 1000,
    ...overrides,
  };
}

function post(
  app: FastifyInstance,
  url: string,
  payload: unknown,
  headers: Record<string, string> = {},
) {
  return app.inject({
    method: 'POST',
    url,
    payload: typeof payload === 'string' ? payload : JSON.stringify(payload),
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('HTTP API', () => {
  let db: AppDb;
  let app: FastifyInstance;

  beforeEach(async () => {
    db = new AppDb(':memory:');
    app = await buildApp({ config: makeConfig(), db, serveStatic: false });
  });

  afterEach(async () => {
    await app.close();
    db.close();
  });

  it('counts visits and returns the same number for the same visit ID', async () => {
    db.seedVisits(775);

    const first = await post(app, '/api/visits', { visitId: validId(1) });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ number: 776 });
    expect(first.headers['cache-control']).toBe('no-store');

    const again = await post(app, '/api/visits', { visitId: validId(1) });
    expect(again.json()).toEqual({ number: 776 });
    const second = await post(app, '/api/visits', { visitId: validId(2) });
    expect(second.json()).toEqual({ number: 777 });

    const total = await app.inject({ method: 'GET', url: '/api/visits' });
    expect(total.statusCode).toBe(200);
    expect(total.json()).toEqual({ total: 777 });
    expect(total.headers['cache-control']).toBe('no-store');
    expect(total.headers['x-content-type-options']).toBe('nosniff');
    expect(total.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  });

  it('counts cheers per kind and rejects conflicting reuse of an event ID', async () => {
    const before = await app.inject({ method: 'GET', url: '/api/cheers' });
    expect(before.json()).toEqual({ counts: { rest: 0, tea: 0, here: 0 }, total: 0 });

    const rest = await post(app, '/api/cheers', { kind: 'rest', eventId: validId(1) });
    expect(rest.statusCode).toBe(200);
    expect(rest.json()).toEqual({ counts: { rest: 1, tea: 0, here: 0 }, total: 1 });

    const duplicate = await post(app, '/api/cheers', { kind: 'rest', eventId: validId(1) });
    expect(duplicate.statusCode).toBe(200);
    expect(duplicate.json()).toEqual({ counts: { rest: 1, tea: 0, here: 0 }, total: 1 });

    const conflict = await post(app, '/api/cheers', { kind: 'tea', eventId: validId(1) });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: 'kind_mismatch' });

    const tea = await post(app, '/api/cheers', { kind: 'tea', eventId: validId(2) });
    expect(tea.json()).toEqual({ counts: { rest: 1, tea: 1, here: 0 }, total: 2 });
  });

  it('validates the exact request shape', async () => {
    for (const payload of [
      {},
      { visitId: 'not-a-uuid' },
      { visitId: validId(1), extra: true },
      { visitId: 42 },
      { visitId: validId(1).replace('-4', '-3') },
    ]) {
      const response = await post(app, '/api/visits', payload);
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(response.json()).toEqual({ error: 'bad_request' });
    }
    for (const payload of [
      { kind: 'unknown', eventId: validId(1) },
      { kind: 'rest', eventId: validId(1), extra: 1 },
      { kind: 'tea' },
      { kind: 5, eventId: validId(1) },
    ]) {
      const response = await post(app, '/api/cheers', payload);
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(response.json()).toEqual({ error: 'bad_request' });
    }
  });

  it('rejects malformed JSON and non-JSON content types', async () => {
    const malformed = await post(app, '/api/visits', '{"visitId":');
    expect(malformed.statusCode).toBe(400);
    expect(malformed.json()).toEqual({ error: 'bad_request' });

    const empty = await post(app, '/api/visits', '');
    expect(empty.statusCode).toBe(400);
    expect(empty.json()).toEqual({ error: 'bad_request' });

    const text = await app.inject({
      method: 'POST',
      url: '/api/visits',
      payload: JSON.stringify({ visitId: validId(1) }),
      headers: { 'content-type': 'text/plain' },
    });
    expect(text.statusCode).toBe(415);
    expect(text.json()).toEqual({ error: 'unsupported_media_type' });

    const form = await app.inject({
      method: 'POST',
      url: '/api/cheers',
      payload: 'kind=rest&eventId=' + validId(1),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    expect(form.statusCode).toBe(415);
  });

  it('accepts JSON with a charset parameter', async () => {
    const response = await post(
      app,
      '/api/visits',
      { visitId: validId(5) },
      { 'content-type': 'application/json; charset=utf-8' },
    );
    expect(response.statusCode).toBe(200);
  });

  it('blocks disallowed browser origins and cross-site fetch metadata', async () => {
    const allowed = await post(
      app,
      '/api/visits',
      { visitId: validId(1) },
      { origin: 'https://club.example' },
    );
    expect(allowed.statusCode).toBe(200);

    const foreign = await post(
      app,
      '/api/visits',
      { visitId: validId(2) },
      { origin: 'https://evil.example' },
    );
    expect(foreign.statusCode).toBe(403);
    expect(foreign.json()).toEqual({ error: 'forbidden' });

    const crossSite = await post(
      app,
      '/api/cheers',
      { kind: 'rest', eventId: validId(1) },
      { origin: 'https://club.example', 'sec-fetch-site': 'cross-site' },
    );
    expect(crossSite.statusCode).toBe(403);

    const sameSite = await post(
      app,
      '/api/visits',
      { visitId: validId(3) },
      { 'sec-fetch-site': 'same-origin' },
    );
    expect(sameSite.statusCode).toBe(200);

    // The origin allowlist is compared, not just the hostname suffix.
    const lookalike = await post(
      app,
      '/api/visits',
      { visitId: validId(4) },
      { origin: 'https://club.example.evil.example' },
    );
    expect(lookalike.statusCode).toBe(403);
  });

  it('returns a JSON 404 for unknown API routes and never shadows API 404s', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/unknown' });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'not_found' });
    expect(response.headers['cache-control']).toBe('no-store');

    const method = await app.inject({ method: 'PUT', url: '/api/visits' });
    expect(method.statusCode).toBe(404);
    expect(method.json()).toEqual({ error: 'not_found' });
  });

  it('rejects oversized JSON bodies with an API error', async () => {
    const response = await post(app, '/api/visits', { visitId: 'a'.repeat(4000) });
    expect(response.statusCode).toBe(413);
    expect(response.json()).toEqual({ error: 'payload_too_large' });
  });

  it('does not expose the API as HTML when static serving is off', async () => {
    const response = await app.inject({ method: 'GET', url: '/' });
    expect(response.statusCode).toBe(404);
    expect(response.headers['content-type']).toContain('text/plain');
  });
});

describe('rate limiting', () => {
  it('limits per IP per minute and sends Retry-After', async () => {
    const db = new AppDb(':memory:');
    const app = await buildApp({
      config: makeConfig({ rateLimitMax: 2, trustProxy: true }),
      db,
      serveStatic: false,
    });
    try {
      const send = (n: number, ip: string) =>
        post(app, '/api/visits', { visitId: validId(n) }, { 'x-forwarded-for': ip });
      expect((await send(1, '203.0.113.10')).statusCode).toBe(200);
      expect((await send(2, '203.0.113.10')).statusCode).toBe(200);
      const limited = await send(3, '203.0.113.10');
      expect(limited.statusCode).toBe(429);
      expect(limited.json()).toMatchObject({ error: 'rate_limited' });
      expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
      expect((limited.json() as { retryAfter: number }).retryAfter).toBeGreaterThan(0);

      // Another IP still has its own budget.
      expect((await send(4, '203.0.113.11')).statusCode).toBe(200);
    } finally {
      await app.close();
      db.close();
    }
  });

  it('shares one budget between visits and cheers', async () => {
    const db = new AppDb(':memory:');
    const app = await buildApp({
      config: makeConfig({ rateLimitMax: 1, trustProxy: true }),
      db,
      serveStatic: false,
    });
    try {
      const headers = { 'x-forwarded-for': '203.0.113.20' };
      expect((await post(app, '/api/visits', { visitId: validId(1) }, headers)).statusCode).toBe(200);
      expect(
        (await post(app, '/api/cheers', { kind: 'rest', eventId: validId(2) }, headers)).statusCode,
      ).toBe(429);
    } finally {
      await app.close();
      db.close();
    }
  });
});

describe('feature switches', () => {
  it('serves visits but hides cheers when the cheer box is disabled', async () => {
    const db = new AppDb(':memory:');
    const app = await buildApp({
      config: makeConfig({ cheersEnabled: false }),
      db,
      serveStatic: false,
    });
    try {
      const visits = await post(app, '/api/visits', { visitId: validId(1) });
      expect(visits.statusCode).toBe(200);
      expect(visits.json()).toEqual({ number: 1 });

      const getCheers = await app.inject({ method: 'GET', url: '/api/cheers' });
      expect(getCheers.statusCode).toBe(404);
      expect(getCheers.json()).toEqual({ error: 'not_found' });
      const postCheers = await post(app, '/api/cheers', { kind: 'rest', eventId: validId(2) });
      expect(postCheers.statusCode).toBe(404);
      expect(postCheers.json()).toEqual({ error: 'not_found' });
    } finally {
      await app.close();
      db.close();
    }
  });

  it('disables every API route with API_ENABLED=false', async () => {
    const db = new AppDb(':memory:');
    const app = await buildApp({
      config: makeConfig({ apiEnabled: false }),
      db,
      serveStatic: false,
    });
    try {
      for (const request of [
        { method: 'GET' as const, url: '/api/visits' },
        { method: 'POST' as const, url: '/api/visits' },
        { method: 'GET' as const, url: '/api/cheers' },
      ]) {
        const response = await app.inject(request);
        expect(response.statusCode, request.url).toBe(404);
        expect(response.json()).toEqual({ error: 'not_found' });
      }
      expect(db.getVisitTotal()).toBe(0);
    } finally {
      await app.close();
      db.close();
    }
  });

  it('creates its own database only when the API is enabled', async () => {
    // API disabled: no database file is required for static-only serving.
    const disabled = await buildApp({
      config: makeConfig({ apiEnabled: false, dbPath: '/nonexistent/path/should-not-exist.db' }),
      serveStatic: false,
    });
    await disabled.close();
  });
});
