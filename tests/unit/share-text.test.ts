import { describe, expect, it } from 'vitest';
import { dictionaries } from '../../src/i18n';
import { buildShareText } from '../../src/lib/share-text';
import { isShareableOrigin } from '../../src/lib/site';

const ORIGIN = 'https://unemployed-fun-club.yomiplush.dev';

function options(locale: 'ja' | 'en', roleName: string, firstTask: string, overrides: Partial<{ siteOrigin: string; siteUrlAllowed: boolean; localePath: string }> = {}) {
  const d = dictionaries[locale];
  return {
    roleName,
    firstTask,
    labels: {
      postWithTask: d.card.postWithTask,
      postWithoutTask: d.card.postWithoutTask,
      tagline: d.site.tagline,
      postHashtag: d.site.hashtag,
    },
    siteOrigin: ORIGIN,
    siteUrlAllowed: true,
    localePath: `/${locale}/`,
    ...overrides,
  };
}

describe('membership-card share text', () => {
  it('matches the design examples for Japanese and English', () => {
    const ja = buildShareText(options('ja', '昼寝係', '初仕事は、寝ることです。', { siteUrlAllowed: false }));
    expect(ja).toBe(
      '無職応援団の昼寝係になりました。初仕事は、寝ることです。🐾\nみんにゃが無職ににゃりますように #2027年の目標',
    );
    const en = buildShareText(options('en', 'Nap Captain', 'My first assignment is a nap.', { siteUrlAllowed: false }));
    expect(en).toBe(
      'I joined the Unemployed Fun Club as Nap Captain. My first assignment is a nap. 🐾\n#2027Goals #2027年の目標',
    );
  });

  it('drops the first-task sentence when the role has none', () => {
    const ja = buildShareText(options('ja', 'お茶係', '', { siteUrlAllowed: false }));
    expect(ja).toBe(
      '無職応援団のお茶係になりました。🐾\nみんにゃが無職ににゃりますように #2027年の目標',
    );
    const en = buildShareText(options('en', 'Tea Steward', '', { siteUrlAllowed: false }));
    expect(en).toBe('I joined the Unemployed Fun Club as Tea Steward. 🐾\n#2027Goals #2027年の目標');
  });

  it('appends the public locale URL exactly once and never for a local origin', () => {
    const publicText = buildShareText(options('ja', '昼寝係', '初仕事は、寝ることです。'));
    expect(publicText.endsWith(`\n${ORIGIN}/ja/`)).toBe(true);
    expect(publicText.split(ORIGIN)).toHaveLength(2);
    expect(publicText.split('/ja/')).toHaveLength(2);

    const localText = buildShareText(
      options('ja', '昼寝係', '初仕事は、寝ることです。', {
        siteOrigin: 'http://127.0.0.1:4321',
        siteUrlAllowed: false,
      }),
    );
    expect(localText).not.toContain('http://127.0.0.1:4321');
    expect(localText).not.toContain(ORIGIN);
  });

  it('recognises only public HTTPS origins as shareable', () => {
    expect(isShareableOrigin(ORIGIN)).toBe(true);
    expect(isShareableOrigin('https://unemployed-fun-club.yomiplush.dev/')).toBe(true);
    expect(isShareableOrigin('http://unemployed-fun-club.yomiplush.dev')).toBe(false);
    expect(isShareableOrigin('https://localhost:4321')).toBe(false);
    expect(isShareableOrigin('http://127.0.0.1:4321')).toBe(false);
    expect(isShareableOrigin('')).toBe(false);
    expect(isShareableOrigin('not a url')).toBe(false);
  });
});
