export interface LanguageLike {
  tag: string;
  autonym: string;
  names: Record<string, string>;
  aliases?: string[];
  status: string;
  fallback?: string | null;
  dir?: string;
}

function normalize(tag: string): string {
  return tag.trim().replaceAll('_', '-').toLowerCase();
}

/**
 * Pick the index entry that a browser language preference suggests.
 * Published languages win over unfinished variants for the same language family.
 */
export function resolveDeviceEntry<T extends LanguageLike>(
  browserTag: string,
  entries: T[],
): T | undefined {
  const tag = normalize(browserTag);
  const byTag = new Map(entries.map((entry) => [entry.tag.toLowerCase(), entry]));
  const pick = (...tags: string[]) => {
    for (const candidate of tags) {
      const found = byTag.get(candidate.toLowerCase());
      if (found) return found;
    }
    return undefined;
  };
  const parts = tag.split('-');
  const base = parts[0];
  if (base === 'en') return pick('en') ?? pick(tag);
  if (base === 'ja') return pick('ja') ?? pick(tag);
  if (base === 'ko') return pick('ko') ?? pick(tag);
  if (base === 'es') return pick('es') ?? pick('es-419') ?? pick(tag);
  if (base === 'pt') return pick('pt-br') ?? pick('pt') ?? pick(tag);
  if (base === 'zh') return pick('zh-hans') ?? pick('zh') ?? pick(tag);
  return pick(tag) ?? pick(base);
}

/** Same mapping, restricted to the currently published page locales. */
export function resolvePublishedLocale(browserTag: string, published: string[]): string | null {
  const tag = normalize(browserTag);
  const base = tag.split('-')[0];
  const has = (value: string) => published.includes(value);
  const pick = (...tags: string[]) => tags.find(has) ?? null;
  if (base === 'ja') return pick('ja');
  if (base === 'en') return pick('en');
  if (base === 'ko') return pick('ko');
  if (base === 'es') return pick('es');
  if (base === 'pt') return pick('pt-BR');
  if (base === 'zh') return pick('zh-Hans');
  return pick(tag, base);
}

export function browserPreferredLocale(published: string[]): string | null {
  const languages =
    typeof navigator !== 'undefined'
      ? navigator.languages?.length
        ? navigator.languages
        : [navigator.language]
      : [];
  for (const language of languages) {
    const match = resolvePublishedLocale(language, published);
    if (match) return match;
  }
  return null;
}
