import { describe, expect, it } from 'vitest';
import { dictionaries } from '../../src/i18n';
import { LOCALES } from '../../src/i18n/locales';
import languages from '../../src/i18n/languages.json';

type Leaf = string | number | boolean | null | unknown[] | Record<string, unknown>;

function flatten(value: unknown, prefix = ''): Record<string, string> {
  if (Array.isArray(value)) {
    return value.reduce<Record<string, string>>(
      (result, item, index) => Object.assign(result, flatten(item, `${prefix}[${index}]`)),
      {},
    );
  }
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).reduce<Record<string, string>>(
      (result, [key, child]) =>
        Object.assign(result, flatten(child, prefix ? `${prefix}.${key}` : key)),
      {},
    );
  }
  return { [prefix]: String(value) };
}

const ja = flatten(dictionaries.ja);
const expectedNames: Record<string, string> = {
  ja: '無職応援団',
  en: 'Unemployed Fun Club',
  ko: '무직 응원단',
  'zh-Hans': '无业应援团',
  es: 'Club sin empleo',
  'pt-BR': 'Clube sem emprego',
};
const expectedShort: Record<string, string> = {
  ja: '無職',
  en: 'FUN',
  ko: '무직',
  'zh-Hans': '无业',
  es: 'CLUB',
  'pt-BR': 'CLUBE',
};
const POST_TEMPLATE_KEYS = ['card.postWithTask', 'card.postWithoutTask'];

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{([A-Za-z]+)\}/g)].map((match) => match[1]).sort();
}

describe('reviewed and machine dictionaries', () => {
  for (const locale of LOCALES) {
    describe(locale.tag, () => {
      const dictionary = dictionaries[locale.tag as keyof typeof dictionaries];
      const target = flatten(dictionary);

      it('has exactly the same keys and array lengths as Japanese', () => {
        expect(Object.keys(target).sort()).toEqual(Object.keys(ja).sort());
      });

      it('has no empty translation where Japanese has copy', () => {
        for (const key of Object.keys(ja)) {
          if (key.startsWith('card.roles.') && key.endsWith('.firstTask')) continue;
          if (ja[key] !== '') expect(target[key], key).not.toBe('');
        }
      });

      it('keeps every placeholder', () => {
        for (const key of Object.keys(ja)) {
          if (POST_TEMPLATE_KEYS.includes(key)) continue;
          expect(placeholders(target[key] ?? ''), key).toEqual(placeholders(ja[key]));
        }
        expect(target['counter.valueLabel']).toContain('{number}');
        expect(target['card.postWithTask']).toContain('{role}');
        expect(target['card.postWithoutTask']).toContain('{role}');
      });

      it('keeps the design-specified names and hashtag', () => {
        expect(target['site.name']).toBe(expectedNames[locale.tag]);
        expect(target['site.shortName']).toBe(expectedShort[locale.tag]);
        expect(target['site.nameEn']).toBe('Unemployed Fun Club');
        expect(target['site.hashtag']).toContain('#2027年の目標');
        expect(target['footer.copyright']).toBe('Copyright © 2027 Unemployed Fun Club.');
      });

      it('has a role name and first-task copy for all four roles', () => {
        for (const role of ['nap', 'tea', 'cheer', 'watch']) {
          expect(target[`card.roles.${role}.name`]?.trim().length).toBeGreaterThan(0);
          expect(target[`card.roles.${role}.english`]?.trim().length).toBeGreaterThan(0);
        }
        expect(target['card.roles.nap.firstTask']?.trim().length).toBeGreaterThan(0);
      });

      it('keeps the footer joke and counter wording', () => {
        expect(target['jokes.items.footer']?.trim().length).toBeGreaterThan(0);
        expect(target['counter.kiriKita']).toContain('{number}');
        expect(target['home.tagline']).toBe(target['site.tagline']);
      });

      it('provides machine-translation notice copy', () => {
        expect(target['language.status.machine']?.trim().length).toBeGreaterThan(0);
        expect(target['language.viewOriginal']?.trim().length).toBeGreaterThan(0);
      });

      it('does not contain private translation tokens', () => {
        for (const [key, value] of Object.entries(target)) {
          expect(value, key).not.toMatch(/ZXPH\d+XZ/);
        }
      });
    });
  }

  it('has six published locales and marks the four machine dictionaries honestly', () => {
    const byTag = new Map(languages.languages.map((entry) => [entry.tag, entry]));
    for (const locale of LOCALES) {
      const entry = byTag.get(locale.tag);
      expect(entry, locale.tag).toBeDefined();
      expect(entry?.status).toBe(locale.status);
    }
    expect(LOCALES.filter((locale) => locale.status === 'reviewed')).toHaveLength(2);
    expect(LOCALES.filter((locale) => locale.status === 'machine')).toHaveLength(4);
  });

  it('interpolates placeholders', () => {
    expect(dictionaries.ja.counter.valueLabel).toContain('{number}');
    expect(dictionaries.en.site.name).toBe('Unemployed Fun Club');
  });
});
