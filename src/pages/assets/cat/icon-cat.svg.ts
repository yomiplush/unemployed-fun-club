import type { APIRoute } from 'astro';
import { pixelCatSvg } from '../../../lib/banner-art';

export const GET: APIRoute = () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" role="img" aria-label="Unemployed-kun">
  ${pixelCatSvg(0, 0, 64)}
</svg>`;
  return new Response(svg, {
    headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' },
  });
};
