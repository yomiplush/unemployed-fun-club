import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../server/config';

describe('server config', () => {
  it('has safe defaults', () => {
    const config = loadConfig({});
    expect(config.port).toBe(4321);
    expect(config.host).toBe('127.0.0.1');
    expect(config.dbPath).toBe(path.resolve(process.cwd(), 'var/mushoku.db'));
    expect(config.distDir).toBe(path.resolve(process.cwd(), 'dist'));
    expect(config.siteOrigin).toBeNull();
    expect(config.allowedOrigins).toEqual([]);
    expect(config.cheersEnabled).toBe(false);
    expect(config.apiEnabled).toBe(true);
    expect(config.trustProxy).toBe(false);
    expect(config.rateLimitMax).toBe(10);
  });

  it('normalizes origins and builds the allowlist', () => {
    const config = loadConfig({
      PUBLIC_SITE_URL: 'https://club.example/some/path/',
      ALLOWED_ORIGINS: 'https://admin.example,https://club.example, not a url ',
    });
    expect(config.siteOrigin).toBe('https://club.example');
    expect(config.allowedOrigins).toEqual(['https://club.example', 'https://admin.example']);
  });

  it('reads the operational flags and clamps invalid numbers', () => {
    const config = loadConfig({
      PUBLIC_CHEERS_ENABLED: 'true',
      API_ENABLED: 'false',
      TRUST_PROXY: 'true',
      RATE_LIMIT_MAX: '250',
      PORT: '8080',
      HOST: '0.0.0.0',
      DB_PATH: 'tmp/custom.db',
    });
    expect(config.cheersEnabled).toBe(true);
    expect(config.apiEnabled).toBe(false);
    expect(config.trustProxy).toBe(true);
    expect(config.rateLimitMax).toBe(250);
    expect(config.port).toBe(8080);
    expect(config.host).toBe('0.0.0.0');
    expect(config.dbPath).toBe(path.resolve(process.cwd(), 'tmp/custom.db'));
    expect(loadConfig({ RATE_LIMIT_MAX: '0', PORT: 'abc' }).rateLimitMax).toBe(10);
    expect(loadConfig({ RATE_LIMIT_MAX: '0', PORT: 'abc' }).port).toBe(4321);
  });
});
