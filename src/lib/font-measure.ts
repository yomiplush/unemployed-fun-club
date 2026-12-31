import { existsSync } from 'node:fs';
import path from 'node:path';
import * as fontkitNamespace from 'fontkit';
import type { SvgTextRenderer } from './svg-text';

type AnyFont = {
  unitsPerEm: number;
  postscriptName?: string;
  fullName?: string;
  layout: (text: string) => {
    advanceWidth: number;
    glyphs: Array<{ path?: { toSVG?: () => string } }>;
    positions: Array<{
      xAdvance: number;
      xOffset?: number;
      yOffset?: number;
    }>;
  };
  hasGlyphForCodePoint?: (codePoint: number) => boolean;
};

type AnyCollection = { fonts?: AnyFont[]; unitsPerEm?: number } & Partial<AnyFont>;

let cachedFont: AnyFont | null | undefined;

const BUNDLED_FONT_PATH = path.join(
  'assets',
  'fonts',
  'NotoSansCJKjp-Bold-subset.otf',
);

function loadFont(): AnyFont | null {
  if (cachedFont !== undefined) return cachedFont;
  const file = path.resolve(process.cwd(), BUNDLED_FONT_PATH);
  if (!existsSync(file)) {
    cachedFont = null;
    return null;
  }
  try {
    const fontkit = (fontkitNamespace as unknown as { default?: typeof fontkitNamespace }).default ?? fontkitNamespace;
    const opened = fontkit.openSync(file) as unknown as AnyCollection;
    const fonts = opened.fonts;
    const chosen =
      fonts?.find(
        (font) => /NotoSansCJKjp/i.test(font.postscriptName ?? '') || /CJK JP/i.test(font.fullName ?? ''),
      ) ??
      fonts?.[0] ??
      (opened as unknown as AnyFont);
    cachedFont = chosen && typeof chosen.layout === 'function' ? chosen : null;
  } catch {
    cachedFont = null;
  }
  return cachedFont;
}

/** Measured advance width in SVG user units, or null when the bundled font is unavailable. */
export function measureTextWidth(text: string, fontSize: number): number | null {
  const font = loadFont();
  if (!font) return null;
  try {
    return (font.layout(text).advanceWidth / font.unitsPerEm) * fontSize;
  } catch {
    return null;
  }
}

/** Code points in `text` that the banner font cannot draw. Empty when unknown (no font). */
export function missingGlyphCodePoints(text: string): number[] {
  const font = loadFont();
  if (!font?.hasGlyphForCodePoint) return [];
  const missing: number[] = [];
  for (const character of text) {
    const codePoint = character.codePointAt(0);
    if (codePoint === undefined || /\s/.test(character)) continue;
    if (!font.hasGlyphForCodePoint(codePoint)) missing.push(codePoint);
  }
  return missing;
}

function formatNumber(value: number): string {
  return Number(value.toFixed(3)).toString();
}

/**
 * Convert one line of text to vector outlines using the same bundled font that
 * measureTextWidth uses. This keeps sizing independent of fonts installed on
 * the build host.
 */
export const renderTextSvg: SvgTextRenderer = ({
  text,
  fontSize,
  x,
  baseline,
  fill,
  stroke,
  strokeWidth = 0,
  maxWidth,
}) => {
  const font = loadFont();
  if (!font) return null;
  try {
    const run = font.layout(text);
    const naturalWidth = (run.advanceWidth / font.unitsPerEm) * fontSize;
    const scale = fontSize / font.unitsPerEm;
    const compress =
      maxWidth !== undefined && naturalWidth > maxWidth && naturalWidth > 0
        ? maxWidth / naturalWidth
        : 1;
    const scaleX = scale * compress;
    let cursor = 0;
    const outlines: string[] = [];
    for (let index = 0; index < run.glyphs.length; index += 1) {
      const glyph = run.glyphs[index];
      const position = run.positions[index];
      const pathData = glyph.path?.toSVG?.();
      if (pathData) {
        const glyphX = cursor + (position?.xOffset ?? 0);
        const glyphY = position?.yOffset ?? 0;
        outlines.push(
          `<path d="${pathData}" transform="translate(${formatNumber(glyphX)} ${formatNumber(glyphY)})"/>`,
        );
      }
      cursor += position?.xAdvance ?? 0;
    }
    const strokeAttribute =
      stroke && strokeWidth > 0
        ? ` stroke="${stroke}" stroke-width="${formatNumber(strokeWidth / scaleX)}"`
        : '';
    return `<g transform="translate(${formatNumber(x)} ${formatNumber(baseline)}) scale(${formatNumber(scaleX)} ${formatNumber(-scale)})" fill="${fill}"${strokeAttribute} paint-order="stroke">${outlines.join('')}</g>`;
  } catch {
    return null;
  }
};
