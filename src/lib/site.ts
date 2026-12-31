/** Build-time site configuration. */
export const SITE_URL = (import.meta.env.PUBLIC_SITE_URL ?? '').trim().replace(/\/+$/, '');
export const HAS_SITE = SITE_URL !== '';
export const CHEERS_ENABLED = import.meta.env.PUBLIC_CHEERS_ENABLED === 'true';

const rawContact = (import.meta.env.PUBLIC_RING_CONTACT_URL ?? '').trim();
export const RING_CONTACT_URL = /^https?:\/\/[^\s]+$/i.test(rawContact) ? rawContact : '';

export function absoluteUrl(pathname: string): string {
  if (!HAS_SITE) return pathname;
  try {
    return new URL(pathname, `${SITE_URL}/`).toString();
  } catch {
    return pathname;
  }
}

/** True only for an https, non-local origin (safe to put in share text). */
export function isShareableOrigin(origin = SITE_URL): boolean {
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:') return false;
    return !['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(url.hostname);
  } catch {
    return false;
  }
}

export function entrancePath(locale: string): string {
  return `/${locale}/`;
}

export function hqPath(locale: string): string {
  return `/${locale}/home/`;
}

export function pagePath(locale: string, suffix: string): string {
  const clean = suffix.replace(/^\/+/, '').replace(/\/?$/, '/');
  return `/${locale}/${clean}`;
}

export { escapeHtml } from './html';
