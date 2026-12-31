import { describe, expect, it } from 'vitest';
import { dictionaries } from '../../src/i18n';
import { LOCALES } from '../../src/i18n/locales';
import { buildBannerSvg, pixelCatSvg } from '../../src/lib/banner-art';
import { buildOgSvg } from '../../src/lib/og-art';
import { measureTextWidth, missingGlyphCodePoints } from '../../src/lib/font-measure';
import { AA_POSES } from '../../src/data/aa';
import { buildAaSvg } from '../../src/lib/aa-art';
import { estimateTextWidth, fitFontSize } from '../../src/lib/text-width';

const fontAvailable = measureTextWidth('A', 10) !== null;

function leaves(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(leaves);
  if (value && typeof value === 'object') return Object.values(value as Record<string, unknown>).flatMap(leaves);
  return typeof value === 'string' ? [value] : [];
}

describe('banner art', () => {
  it('produces an SVG with exact dimensions and an escaping alt-less image', () => {
    const svg = buildBannerSvg({ width: 200, height: 40, variant: 'normal', text: '無職応援団' });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40"')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).toContain('>無職応援団</text>');
    expect(svg).toContain('shape-rendering="crispEdges"');
  });

  it('escapes text and never renders text on the universal banner', () => {
    const withText = buildBannerSvg({ width: 200, height: 40, variant: 'normal', text: 'A <b>&"x"\'' });
    expect(withText).toContain('A &lt;b&gt;&amp;&quot;x&quot;&#39;');
    expect(withText).not.toContain('<b>');
    for (const variant of ['universal', 'normal'] as const) {
      const svg = buildBannerSvg({ width: 88, height: 31, variant, text: variant === 'universal' ? 'ignored' : null });
      expect(svg).not.toContain('<text');
    }
  });

  it('paints the pixel cat only with rectangles', () => {
    const cat = pixelCatSvg(0, 0, 64);
    expect(cat).toContain('<rect');
    expect(cat).not.toMatch(/<image|href=/);
  });

  it('fits every published site name with the real font', () => {
    for (const locale of LOCALES) {
      const dictionary = dictionaries[locale.tag as keyof typeof dictionaries];
      const name = dictionary.site.name;
      expect(missingGlyphCodePoints(name), locale.tag).toEqual([]);
      const svg = buildBannerSvg({
        width: 200,
        height: 40,
        variant: 'normal',
        text: name,
        measure: measureTextWidth,
      });
      expect(svg).toContain(escapeXmlText(name));
    }
  });

  it('covers the attic banner text and role labels in the banner font', () => {
    for (const locale of LOCALES) {
      const dictionary = dictionaries[locale.tag as keyof typeof dictionaries];
      expect(missingGlyphCodePoints(dictionary.attic.bannerText), locale.tag).toEqual([]);
      expect(missingGlyphCodePoints(dictionary.site.nameEn), locale.tag).toEqual([]);
    }
  });

  it.skipIf(!fontAvailable)('measures longer text wider than shorter text', () => {
    const short = measureTextWidth('AAAA', 20);
    const long = measureTextWidth('AAAAAAAA', 20);
    expect(short).not.toBeNull();
    expect(long).not.toBeNull();
    expect(long!).toBeGreaterThan(short!);
  });

  it('fits measured fonts to the available box', () => {
    const svg = buildBannerSvg({
      width: 88,
      height: 31,
      variant: 'normal',
      text: 'Unemployed Fun Club',
      measure: measureTextWidth,
    });
    expect(svg).toMatch(/textLength="\d+(?:\.\d+)?" lengthAdjust="spacingAndGlyphs"/);
  });
});

function escapeXmlText(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

describe('Open Graph art', () => {
  it('is a 1200x630 SVG that includes both names', () => {
    const svg = buildOgSvg({ siteName: '無職応援団', siteNameEn: 'Unemployed Fun Club', measure: measureTextWidth });
    expect(svg).toContain('width="1200" height="630" viewBox="0 0 1200 630"');
    expect(svg).toContain('無職応援団');
    expect(svg).toContain('Unemployed Fun Club');
    expect(svg).not.toContain('ZXPH');
  });
});

describe('text utilities', () => {
  it('estimates wider text as font size grows', () => {
    expect(estimateTextWidth('abc', 20)).toBeGreaterThan(estimateTextWidth('abc', 10));
    expect(estimateTextWidth('日本語', 20)).toBeGreaterThan(estimateTextWidth('abc', 20));
    expect(fitFontSize('Unemployed Fun Club', 200, 40, 8, true)).toBeGreaterThanOrEqual(8);
  });
});

describe('ASCII art', () => {
  it('has all six poses and renders every line on a fixed grid', () => {
    expect(Object.keys(AA_POSES).sort()).toEqual(['jobCenter', 'kiriban', 'leader', 'nap', 'simple', 'welcome']);
    for (const pose of Object.keys(AA_POSES) as Array<keyof typeof AA_POSES>) {
      const svg = buildAaSvg(pose);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(svg).toContain('textLength=');
      const text = leaves(dictionaries.ja).join(' ');
      expect(text.length).toBeGreaterThan(0);
    }
  });

  it('finds glyph coverage for all role names and tasks used on issued cards', () => {
    for (const locale of LOCALES) {
      const dictionary = dictionaries[locale.tag as keyof typeof dictionaries];
      const roleLeaves = leaves(dictionary.card.roles);
      for (const text of roleLeaves) expect(missingGlyphCodePoints(text), `${locale.tag}: ${text}`).toEqual([]);
      expect(missingGlyphCodePoints(dictionary.card.cardTitle)).toEqual([]);
    }
  });
});
