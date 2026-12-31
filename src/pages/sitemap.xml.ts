import type { APIRoute } from 'astro';
import { LOCALE_TAGS } from '../i18n/locales';
import { HAS_SITE, absoluteUrl } from '../lib/site';
import { activeRingSites, RING_MOVES, validateRingSites } from '../lib/ring';
import ringData from '../data/ring.json';

const PAGES = [
  '',
  'home/',
  'trap/',
  'exit/',
  'attic/',
  'tea/',
  'kiriban/',
  'omikuji/',
  'works/',
  'banners/',
  'ring/',
  'admin/',
];

function xmlEscape(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export const GET: APIRoute = () => {
  const urls: string[] = [];
  if (HAS_SITE) {
    urls.push(absoluteUrl('/'));
    urls.push(absoluteUrl('/languages/'));
    for (const tag of LOCALE_TAGS) {
      for (const page of PAGES) urls.push(absoluteUrl(`/${tag}/${page}`));
    }
    const sites = activeRingSites(validateRingSites(ringData));
    for (const site of sites) {
      for (const tag of LOCALE_TAGS) {
        for (const move of RING_MOVES) {
          urls.push(absoluteUrl(`/${tag}/ring/${site.id}/${move}/`));
        }
      }
    }
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${xmlEscape(url)}</loc></url>`).join('\n')}
</urlset>
`;
  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
