import { loadConfig } from './config';
import { buildApp } from './app';

const config = loadConfig();
const app = await buildApp({ config });

try {
  await app.listen({ host: config.host, port: config.port });
  const origin = config.siteOrigin ?? `http://${config.host}:${config.port}`;
  console.log(`unemployed-fun-club listening on ${origin} (db=${config.dbPath}, api=${config.apiEnabled ? 'on' : 'off'}, cheers=${config.cheersEnabled ? 'on' : 'off'})`);
} catch (error) {
  console.error('failed to start server');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const shutdown = async (signal: string) => {
  try {
    await app.close();
    process.exit(0);
  } catch {
    console.error(`failed to shut down after ${signal}`);
    process.exit(1);
  }
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
