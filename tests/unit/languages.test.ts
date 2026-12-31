import { describe, expect, it } from 'vitest';
import languages from '../../src/i18n/languages.json';
import { LOCALES } from '../../src/i18n/locales';
import { resolveDeviceEntry, resolvePublishedLocale } from '../../src/scripts/lib/lang-match';

const data = languages;
const entries = data.languages;

describe('world language index', () => {
  it('keeps counts and the ledger in agreement', () => {
    const { counts } = data.meta;
    expect(counts.searchable).toBe(entries.length);
    expect(counts.reviewed + counts.machine + counts.translating).toBe(entries.length);
    expect(counts.reviewed).toBe(2);
    expect(counts.machine).toBe(4);
    expect(counts.translating).toBe(entries.length - 6);
    expect(data.meta.coverage.included).toBe(entries.length);
    expect(data.meta.coverage.missingFromIndex).toEqual([]);
    expect(data.meta.coverage.missingFromIndex).toEqual([]);
    expect(data.meta.coverage.iso6393LivingIndividual + data.meta.coverage.iso6393LivingMacrolanguages).toBeLessThanOrEqual(entries.length);
  });

  it('contains all published locales with the same status as the page metadata', () => {
    const byTag = new Map(entries.map((entry) => [entry.tag, entry]));
    for (const locale of LOCALES) {
      const entry = byTag.get(locale.tag);
      expect(entry, locale.tag).toBeDefined();
      expect(entry?.status).toBe(locale.status);
      expect(locale.tag).toBe(entry?.tag);
    }
    expect(new Set(entries.map((entry) => entry.tag)).size).toBe(entries.length);
  });

  it('gives every entry the required fields', () => {
    for (const entry of entries) {
      expect(entry.tag).toMatch(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/);
      expect(entry.autonym.trim().length).toBeGreaterThan(0);
      expect(entry.script.trim().length).toBeGreaterThan(0);
      expect(['ltr', 'rtl']).toContain(entry.dir);
      expect(['reviewed', 'machine', 'translating']).toContain(entry.status);
      expect(Array.isArray(entry.aliases)).toBe(true);
      for (const locale of LOCALES) {
        expect(entry.names[locale.tag]?.trim().length, `${entry.tag} ${locale.tag}`).toBeGreaterThan(0);
      }
    }
  });

  it('resolves every fallback without loops', () => {
    const byTag = new Map(entries.map((entry) => [entry.tag, entry]));
    for (const entry of entries) {
      if (entry.status === 'reviewed' || entry.status === 'machine') {
        expect(entry.fallback, entry.tag).toBeNull();
        continue;
      }
      expect(typeof entry.fallback, entry.tag).toBe('string');
      if (!entry.fallback) continue;
      const fallback = byTag.get(entry.fallback);
      expect(fallback, `${entry.tag} -> ${entry.fallback}`).toBeDefined();
      expect(['reviewed', 'machine']).toContain(fallback?.status);
      expect(fallback?.tag).not.toBe(entry.tag);
    }
  });

  it('marks right-to-left scripts correctly', () => {
    const byTag = new Map(entries.map((entry) => [entry.tag, entry]));
    expect(byTag.get('ar')?.dir).toBe('rtl');
    expect(byTag.get('he')?.dir).toBe('rtl');
    expect(byTag.get('fa')?.script).toBe('Arab');
    expect(byTag.get('ja')?.dir).toBe('ltr');
    for (const entry of entries) {
      if (entry.dir === 'rtl') {
        expect(['Arab', 'Hebr', 'Thaa', 'Syrc', 'Nkoo', 'Adlm', 'Mand', 'Mend', 'Samr', 'Rohg', 'Ougr']).toContain(entry.script);
      }
    }
  });

  it('keeps code/region variants that matter, without making a full grid', () => {
    const tags = new Set(entries.map((entry) => entry.tag));
    for (const tag of ['zh-Hans', 'zh-Hant', 'pt-BR', 'pt-PT', 'es-419']) {
      expect(tags.has(tag), tag).toBe(true);
    }
    expect(tags.size).toBeLessThan(7200);
  });

  it('suggests published languages for common browser tags', () => {
    expect(resolveDeviceEntry('en-US', entries)?.tag).toBe('en');
    expect(resolveDeviceEntry('zh-TW', entries)?.tag).toBe('zh-Hans');
    expect(resolveDeviceEntry('pt-PT', entries)?.tag).toBe('pt-BR');
    expect(resolveDeviceEntry('es-MX', entries)?.tag).toBe('es');
    expect(resolveDeviceEntry('de-DE', entries)?.tag).toBe('de');
    expect(resolvePublishedLocale('de-DE', LOCALES.map((locale) => locale.tag))).toBeNull();
    expect(resolvePublishedLocale('zh-TW', LOCALES.map((locale) => locale.tag))).toBe('zh-Hans');
    expect(resolvePublishedLocale('pt-PT', LOCALES.map((locale) => locale.tag))).toBe('pt-BR');
    expect(resolvePublishedLocale('fr-FR', LOCALES.map((locale) => locale.tag))).toBeNull();
  });
});
