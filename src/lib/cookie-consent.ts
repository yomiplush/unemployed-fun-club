/**
 * The site does not set cookies for analytics or advertising today. This key
 * records a visitor's answer to the optional-cookie notice so the same choice
 * can be reused by future optional integrations. Bump the version if the
 * purposes change, so consent is collected again.
 */
export const COOKIE_CONSENT_STORAGE_KEY = 'mushoku.cookieConsent.v1';

export type CookieConsentChoice = 'accepted' | 'rejected';

/** Only the two explicit decisions count; anything else asks again. */
export function parseCookieConsent(value: string | null): CookieConsentChoice | null {
  return value === 'accepted' || value === 'rejected' ? value : null;
}
