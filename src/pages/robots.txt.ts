import type { APIRoute } from 'astro';
import { HAS_SITE, absoluteUrl } from '../lib/site';

export const GET: APIRoute = () => {
  const lines = ['User-agent: *', 'Allow: /'];
  if (HAS_SITE) lines.push('', `Sitemap: ${absoluteUrl('/sitemap.xml')}`);
  return new Response(`${lines.join('\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
