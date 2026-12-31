import { expect, test } from '@playwright/test';

const STORAGE_KEY = 'mushoku.cookieConsent.v1';

test('the first visit shows equal accept and reject choices and remembers the decision', async ({ page }) => {
  await page.goto('/ja/home/');

  const banner = page.locator('[data-cookie-banner]');
  await expect(banner).toBeVisible();
  await expect(page.locator('#cookie-consent-title')).toHaveText('クッキーの確認');
  const accept = banner.getByRole('button', { name: '同意する' });
  const reject = banner.getByRole('button', { name: '拒否する' });
  await expect(accept).toBeVisible();
  await expect(reject).toBeVisible();
  await expect(banner.getByRole('link', { name: 'くわしく' })).toHaveAttribute(
    'href',
    '/ja/admin/#privacy',
  );

  const acceptBox = await accept.boundingBox();
  const rejectBox = await reject.boundingBox();
  expect(acceptBox, 'accept button should have a box').not.toBeNull();
  expect(rejectBox, 'reject button should have a box').not.toBeNull();
  expect(Math.abs((acceptBox?.width ?? 0) - (rejectBox?.width ?? 0))).toBeLessThanOrEqual(1);

  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();

  await reject.click();
  await expect(banner).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('data-cookie-consent', 'chosen');
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .toBe('rejected');

  await page.reload();
  await expect(banner).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('data-cookie-consent', 'chosen');

  const trigger = page.locator('.footer-links [data-cookie-open]');
  await expect(trigger).toHaveAttribute('href', '/ja/admin/#privacy');
  await trigger.click();
  await expect(banner).toBeVisible();
  const close = banner.getByRole('button', { name: '閉じる' });
  await expect(close).toBeVisible();
  await close.click();
  await expect(banner).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .toBe('rejected');

  await trigger.click();
  await expect(banner).toBeVisible();
  await accept.click();
  await expect(banner).toBeHidden();
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .toBe('accepted');

  await page.reload();
  await expect(banner).toBeHidden();
});

test('the notice uses the current language', async ({ page }) => {
  await page.goto('/en/home/');
  const banner = page.locator('[data-cookie-banner]');
  await expect(banner).toBeVisible();
  await expect(banner.locator('#cookie-consent-title')).toHaveText('Cookie check');
  await expect(banner.getByRole('button', { name: 'Accept' })).toBeVisible();
  await expect(banner.getByRole('button', { name: 'Reject' })).toBeVisible();
  await expect(banner.getByRole('link', { name: 'Learn more' })).toHaveAttribute(
    'href',
    '/en/admin/#privacy',
  );
});

test('an invalid stored value asks again', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, 'not-a-choice'), STORAGE_KEY);
  await page.goto('/ja/home/');
  await expect(page.locator('[data-cookie-banner]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-cookie-consent', 'open');
});

test('without JavaScript the notice stays hidden and the footer links to the privacy notes', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, locale: 'ja-JP' });
  const page = await context.newPage();
  try {
    await page.goto('/ja/home/');
    await expect(page.locator('[data-cookie-banner]')).toBeHidden();
    const fallback = page.locator('.footer-links [data-cookie-open]');
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveAttribute('href', '/ja/admin/#privacy');
    await fallback.click();
    await page.waitForURL(/\/ja\/admin\/#privacy$/);
    await expect(page.locator('#privacy')).toBeVisible();
  } finally {
    await context.close();
  }
});
