/** Locales with a complete, reviewed page set. */
export const LOCALES = [
  { tag: 'ja', autonym: '日本語', english: 'Japanese', dir: 'ltr', intl: 'ja-JP', status: 'reviewed' },
  { tag: 'en', autonym: 'English', english: 'English', dir: 'ltr', intl: 'en', status: 'reviewed' },
  { tag: 'ko', autonym: '한국어', english: 'Korean', dir: 'ltr', intl: 'ko-KR', status: 'machine' },
  { tag: 'zh-Hans', autonym: '简体中文', english: 'Simplified Chinese', dir: 'ltr', intl: 'zh-CN', status: 'machine' },
  { tag: 'es', autonym: 'español', english: 'Spanish', dir: 'ltr', intl: 'es', status: 'machine' },
  { tag: 'pt-BR', autonym: 'português (Brasil)', english: 'Brazilian Portuguese', dir: 'ltr', intl: 'pt-BR', status: 'machine' },
] as const;

export type Locale = (typeof LOCALES)[number]['tag'];

export const LOCALE_TAGS: Locale[] = LOCALES.map((locale) => locale.tag);
export const DEFAULT_LOCALE: Locale = 'ja';

export function isLocale(value: string): value is Locale {
  return (LOCALE_TAGS as string[]).includes(value);
}

export function localeMeta(tag: string) {
  return LOCALES.find((locale) => locale.tag === tag) ?? LOCALES[0];
}

export function intlLocale(tag: string): string {
  return localeMeta(tag).intl;
}

export function localeStaticPaths() {
  return LOCALES.map(({ tag }) => ({ params: { locale: tag }, props: { locale: tag } }));
}
