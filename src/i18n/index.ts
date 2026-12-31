import ja from './ja.json';
import en from './en.json';
import ko from './ko.json';
import zhHans from './zh-Hans.json';
import es from './es.json';
import ptBR from './pt-BR.json';
import type { Locale } from './locales';

export const dictionaries = {
  ja,
  en,
  ko,
  'zh-Hans': zhHans,
  es,
  'pt-BR': ptBR,
} as const;

export type Dictionary = typeof ja;

export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const value = vars[key];
    return value === undefined ? whole : String(value);
  });
}

function lookup(locale: Locale, key: string): unknown {
  let current: unknown = dictionaries[locale] ?? dictionaries.ja;
  for (const part of key.split('.')) {
    if (typeof current !== 'object' || current === null) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

/** Translate a dot-path key. Falls back to Japanese, then to the key itself. */
export function t(
  locale: Locale | string,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const target = (locale in dictionaries ? locale : 'ja') as Locale;
  let value = lookup(target, key);
  if (typeof value !== 'string') value = lookup('ja', key);
  if (typeof value !== 'string') return key;
  return interpolate(value, vars);
}

export function tList(locale: Locale | string, key: string): string[] {
  const target = (locale in dictionaries ? locale : 'ja') as Locale;
  const value = lookup(target, key) ?? lookup('ja', key);
  return Array.isArray(value) ? value.map(String) : [];
}

export function allStrings(locale: Locale): string[] {
  const walk = (value: unknown): string[] => {
    if (typeof value === 'string') return [value];
    if (Array.isArray(value)) return value.flatMap(walk);
    if (value && typeof value === 'object') return Object.values(value).flatMap(walk);
    return [];
  };
  return walk(dictionaries[locale]);
}

export function flatKeys(value: unknown, prefix = ''): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return { [prefix]: value };
  return Object.entries(value as Record<string, unknown>).reduce<Record<string, unknown>>(
    (result, [key, child]) => {
      const next = prefix ? `${prefix}.${key}` : key;
      if (typeof child === 'object' && child !== null && !Array.isArray(child)) {
        Object.assign(result, flatKeys(child, next));
      } else {
        result[next] = child;
      }
      return result;
    },
    {},
  );
}
