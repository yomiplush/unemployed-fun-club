import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { APIRoute } from 'astro';
import { t } from '../../i18n';
import { localeStaticPaths } from '../../i18n/locales';
import { buildOgSvg } from '../../lib/og-art';
import { measureTextWidth, renderTextSvg } from '../../lib/font-measure';

export function getStaticPaths() {
  return localeStaticPaths();
}

export const GET: APIRoute = async ({ params }) => {
  const locale = params.locale;
  if (!locale) return new Response('Not found', { status: 404 });
  const svg = buildOgSvg({
    siteName: t(locale, 'site.name'),
    siteNameEn: t(locale, 'site.nameEn'),
    measure: measureTextWidth,
    renderText: renderTextSvg,
  });
  const catFile = path.resolve(process.cwd(), 'public/assets/cat/role-tea.svg');
  let cat: Buffer | null = null;
  try {
    cat = await sharp(await readFile(catFile)).resize(560, 560).png().toBuffer();
  } catch {
    cat = null;
  }
  let image = sharp(Buffer.from(svg));
  if (cat) image = image.composite([{ input: cat, left: 24, top: 40 }]);
  const png = await image.png().toBuffer();
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
    },
  });
};
