import {
  COOKIE_CONSENT_STORAGE_KEY,
  parseCookieConsent,
  type CookieConsentChoice,
} from '../lib/cookie-consent';

function readConsent(): CookieConsentChoice | null {
  try {
    return parseCookieConsent(localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

function saveConsent(choice: CookieConsentChoice): boolean {
  try {
    localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, choice);
    return true;
  } catch {
    return false;
  }
}

const root = document.documentElement;
const banner = document.querySelector<HTMLElement>('[data-cookie-banner]');

if (banner) {
  const status = banner.querySelector<HTMLElement>('[data-cookie-status]');
  const closeButton = banner.querySelector<HTMLButtonElement>('[data-cookie-close]');
  const choiceButtons = [
    ...banner.querySelectorAll<HTMLButtonElement>('[data-cookie-choice]'),
  ];
  const triggers = [
    ...document.querySelectorAll<HTMLAnchorElement>('[data-cookie-open]'),
  ];
  let lastTrigger: HTMLElement | null = null;

  const focusAfterClose = (): void => {
    const target = lastTrigger;
    lastTrigger = null;
    if (target) target.focus();
    else document.getElementById('main')?.focus();
  };

  const hideNotice = (): void => {
    root.dataset.cookieConsent = 'chosen';
    if (closeButton) closeButton.hidden = true;
    if (status) status.textContent = '';
    focusAfterClose();
  };

  const openNotice = (): void => {
    root.dataset.cookieConsent = 'open';
    if (status) status.textContent = '';
    if (closeButton) closeButton.hidden = readConsent() === null;
    banner.focus({ preventScroll: true });
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    banner.scrollIntoView({
      block: 'center',
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  };

  root.dataset.cookieConsent = readConsent() ? 'chosen' : 'open';

  for (const button of choiceButtons) {
    button.addEventListener('click', () => {
      const choice = button.dataset.cookieChoice;
      if (choice !== 'accepted' && choice !== 'rejected') return;
      if (!saveConsent(choice)) {
        if (status) status.textContent = banner.dataset.cookieError ?? '';
        return;
      }
      hideNotice();
    });
  }

  closeButton?.addEventListener('click', () => {
    hideNotice();
  });

  for (const trigger of triggers) {
    trigger.addEventListener('click', (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      lastTrigger = trigger;
      openNotice();
    });
  }
}
