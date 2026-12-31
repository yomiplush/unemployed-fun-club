import sharp from 'sharp';
import type { APIRoute } from 'astro';
import { t } from '../../../../i18n';
import { LOCALE_TAGS } from '../../../../i18n/locales';
import { buildBannerSvg, type BannerVariant } from '../../../../lib/banner-art';
import { measureTextWidth, renderTextSvg } from '../../../../lib/font-measure';

const SIZES = ['88x31', '200x40'] as const;

export function getStaticPaths() {
  const paths: Array<{ params: { locale: string; size: string } }> = [];
  for (const locale of LOCALE_TAGS) {
    for (const size of SIZES) paths.push({ params: { locale, size } });
    paths.push({ params: { locale, size: 'attic-200x40' } });
  }
  for (const size of SIZES) paths.push({ params: { locale: 'und', size } });
  return paths;
}

export const GET: APIRoute = async ({ params }) => {
  const locale = params.locale ?? '';
  const size = params.size ?? '';
  const isUniversal = locale === 'und';
  let variant: BannerVariant = isUniversal ? 'universal' : 'normal';
  let width = 0;
  let height = 0;
  let text: string | null = null;

  if (locale !== 'und' && !(LOCALE_TAGS as string[]).includes(locale)) {
    return new Response('Not found', { status: 404 });
  }

  if (size === 'attic-200x40' && !isUniversal) {
    variant = 'attic';
    width = 200;
    height = 40;
    text = t(locale, 'attic.bannerText');
  } else if (size === '88x31') {
    width = 88;
    height = 31;
    text = isUniversal ? null : t(locale, 'site.shortName');
  } else if (size === '200x40') {
    width = 200;
    height = 40;
    text = isUniversal ? null : t(locale, 'site.name');
  } else {
    return new Response('Not found', { status: 404 });
  }

  if (variant === 'universal') text = null;
  const svg = buildBannerSvg({
    width,
    height,
    variant,
    text,
    measure: measureTextWidth,
    renderText: renderTextSvg,
  });
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
    },
  });
};
