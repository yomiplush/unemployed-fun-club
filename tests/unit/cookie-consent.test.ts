import { describe, expect, it } from 'vitest';
import { dictionaries } from '../../src/i18n';
import { LOCALES } from '../../src/i18n/locales';
import {
  COOKIE_CONSENT_STORAGE_KEY,
  parseCookieConsent,
} from '../../src/lib/cookie-consent';

describe('cookie consent', () => {
  it('uses a versioned localStorage key', () => {
    expect(COOKIE_CONSENT_STORAGE_KEY).toBe('mushoku.cookieConsent.v1');
  });

  it('accepts only explicit accepted or rejected decisions', () => {
    expect(parseCookieConsent('accepted')).toBe('accepted');
    expect(parseCookieConsent('rejected')).toBe('rejected');
    for (const value of [null, '', 'true', 'accepted ', 'ACCEPTED', '{"choice":"accepted"}']) {
      expect(parseCookieConsent(value)).toBeNull();
    }
  });

  it('provides distinct accept and reject labels in every locale', () => {
    for (const locale of LOCALES) {
      const dictionary = dictionaries[locale.tag as keyof typeof dictionaries];
      expect(dictionary.cookie.accept.trim(), `${locale.tag} accept`).not.toBe('');
      expect(dictionary.cookie.reject.trim(), `${locale.tag} reject`).not.toBe('');
      expect(dictionary.cookie.accept, `${locale.tag} distinct labels`).not.toBe(
        dictionary.cookie.reject,
      );
      expect(dictionary.cookie.settings.trim(), `${locale.tag} settings`).not.toBe('');
    }
  });
});
