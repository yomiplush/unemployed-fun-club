import { existsSync } from 'node:fs';
import process from 'node:process';
import { defineConfig } from 'astro/config';

// The build guard below must see the same values that Astro/Vite will expose to
// the site. Astro loads .env after this file is evaluated, so load it here first;
// variables already present in the environment keep their precedence.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const siteUrl = (process.env.PUBLIC_SITE_URL ?? '').trim().replace(/\/+$/, '');
const isBuild = process.argv.includes('build');

if (isBuild && !siteUrl) {
  throw new Error(
    'PUBLIC_SITE_URL is required for a production build (e.g. PUBLIC_SITE_URL=https://unemployed-fun-club.yomiplush.dev npm run build).',
  );
}

export default defineConfig({
  output: 'static',
  site: siteUrl || undefined,
  trailingSlash: 'always',
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  vite: {
    build: { assetsInlineLimit: 0 },
  },
});
