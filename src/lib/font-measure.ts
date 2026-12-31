import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import * as fontkitNamespace from 'fontkit';

type AnyFont = {
  unitsPerEm: number;
  postscriptName?: string;
  fullName?: string;
  layout: (text: string) => { advanceWidth: number };
  hasGlyphForCodePoint?: (codePoint: number) => boolean;
};

type AnyCollection = { fonts?: AnyFont[]; unitsPerEm?: number } & Partial<AnyFont>;

let cachedFont: AnyFont | null | undefined;

function findFontFile(style: 'Bold' | 'Regular'): string | null {
  try {
    const output = execFileSync(
      'fc-match',
      ['-f', '%{file}', `Noto Sans CJK JP:style=${style}`],
      { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
    if (output && existsSync(output)) return output;
  } catch {
    // fontconfig may be missing (macOS, Windows, slim containers)
  }
  for (const candidate of [
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
    '/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc',
    '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc',
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function loadFont(): AnyFont | null {
  if (cachedFont !== undefined) return cachedFont;
  const file = findFontFile('Bold');
  if (!file) {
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
    cachedFont = chosen ?? null;
  } catch {
    cachedFont = null;
  }
  return cachedFont;
}

/** Measured advance width in SVG user units, or null when no CJK font can be found. */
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
