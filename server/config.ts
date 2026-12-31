import path from 'node:path';

export interface ServerConfig {
  port: number;
  host: string;
  dbPath: string;
  distDir: string;
  siteOrigin: string | null;
  allowedOrigins: string[];
  cheersEnabled: boolean;
  apiEnabled: boolean;
  trustProxy: boolean;
  rateLimitMax: number;
}

function asOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function asPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const siteOrigin = asOrigin(env.PUBLIC_SITE_URL);
  const extraOrigins = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => asOrigin(item))
    .filter((item): item is string => Boolean(item));
  const allowedOrigins = [...new Set([...(siteOrigin ? [siteOrigin] : []), ...extraOrigins])];

  return {
    port: asPositiveInt(env.PORT, 4321),
    host: env.HOST?.trim() || '127.0.0.1',
    dbPath: path.resolve(process.cwd(), env.DB_PATH || 'var/mushoku.db'),
    distDir: path.resolve(process.cwd(), 'dist'),
    siteOrigin,
    allowedOrigins,
    cheersEnabled: env.PUBLIC_CHEERS_ENABLED === 'true',
    apiEnabled: env.API_ENABLED !== 'false',
    trustProxy: env.TRUST_PROXY === 'true',
    rateLimitMax: asPositiveInt(env.RATE_LIMIT_MAX, 10),
  };
}
