import type { APIRoute } from 'astro';
import languages from '../../i18n/languages.json';

export const GET: APIRoute = () =>
  new Response(JSON.stringify(languages), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
