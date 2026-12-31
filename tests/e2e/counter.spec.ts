import sharp from 'sharp';
import { expect, test } from '@playwright/test';
import { readState, resetVisits, switchLanguage, uuid, waitForCounter } from './helpers';

test.describe('fallen-angel counter', () => {
  test.beforeEach(() => {
    resetVisits(775);
  });

  test('775 -> 776 at the entrance, a second tab gets 777 with a souvenir PNG, and the first tab keeps 776', async ({ page, context }) => {
    await page.goto('/ja/');
    await waitForCounter(page, '000776');
    await expect(page.locator('[data-counter-next]')).toContainText('000777');
    await expect(page.locator('[data-counter-celebrate]')).toBeHidden();
    const digits = await page
      .locator('[data-counter-display] .seg7-digit')
      .evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).dataset.v ?? ''));
    expect(digits.join('')).toBe('000776');
    expect(readState().visits).toBe(776);

    // Reloading the same tab must not count again.
    await page.reload();
    await waitForCounter(page, '000776');
    expect(readState().visits).toBe(776);

    // A second tab is a new visit: 777, a kiriban.
    const second = await context.newPage();
    await second.goto('/ja/');
    await waitForCounter(second, '000777');
    await expect(second.locator('[data-counter-celebrate]')).toBeVisible();
    await expect(second.locator('[data-counter-kita]')).toContainText('777');
    const image = second.locator('[data-counter-image]');
    await expect(image).toBeVisible({ timeout: 20_000 });
    await second.waitForFunction(() => {
      const element = document.querySelector<HTMLImageElement>('[data-counter-image]');
      return Boolean(element && !element.hidden && element.naturalWidth === 1200 && element.naturalHeight === 630);
    });
    const download = second.locator('[data-counter-download]');
    await expect(download).toBeVisible();
    await expect(download).toHaveAttribute('download', 'mushoku-kiriban-000777.png');
    await expect(download).toHaveAttribute('href', /^blob:/);
    expect(readState().visits).toBe(777);

    await page.reload();
    await waitForCounter(page, '000776');

    // Only the tab that actually holds 777 may reissue the souvenir PNG.
    await page.goto('/ja/kiriban/');
    await expect(page.locator('[data-kiriban-current]')).toContainText('000776');
    await expect(page.locator('[data-kiriban-eligibility]')).toHaveText('このタブの番号はキリ番ではないにゃ。');
    await expect(page.locator('[data-kiriban-reissue]')).toBeHidden();

    await second.goto('/ja/kiriban/');
    await expect(second.locator('[data-kiriban-current]')).toContainText('000777');
    await expect(second.locator('[data-kiriban-eligibility]')).toHaveText('キリ番にゃ！ 記念画像を再発行できるにゃ。');
    const [file] = await Promise.all([
      second.waitForEvent('download'),
      second.locator('[data-kiriban-reissue]').click(),
    ]);
    expect(file.suggestedFilename()).toBe('mushoku-kiriban-000777.png');
    const filePath = await file.path();
    expect(filePath).toBeTruthy();
    const metadata = await sharp(filePath as string).metadata();
    expect(metadata.width).toBe(1200);
    expect(metadata.height).toBe(630);
  });

  test('the same visit ID counts once even when posted ten times at once, while ten IDs count ten times', async ({ request }) => {
    resetVisits(100);
    const visitId = uuid('abc123');
    const same = await Promise.all(
      Array.from({ length: 10 }, () => request.post('/api/visits', { data: { visitId } })),
    );
    for (const response of same) {
      expect(response.status()).toBe(200);
      expect(await response.json()).toEqual({ number: 101 });
    }
    expect(readState().visits).toBe(101);

    const ids = Array.from({ length: 10 }, (_, index) => uuid(index + 1));
    const different = await Promise.all(
      ids.map((id) => request.post('/api/visits', { data: { visitId: id } })),
    );
    const numbers = await Promise.all(
      different.map(async (response) => {
        expect(response.status()).toBe(200);
        return (await response.json()).number as number;
      }),
    );
    expect([...numbers].sort((left, right) => left - right)).toEqual([102, 103, 104, 105, 106, 107, 108, 109, 110, 111]);
    expect(readState().visits).toBe(111);
  });

  test('switching language keeps the visit number and stores the explicit choice', async ({ page }) => {
    await page.goto('/ja/home/');
    await waitForCounter(page, '000776');

    await switchLanguage(page, 'en', /\/en\/home\/$/);
    await waitForCounter(page, '000776');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(readState().visits).toBe(776);
    const saved = await page.evaluate(() => localStorage.getItem('mushoku.locale.v1'));
    expect(JSON.parse(saved ?? '{}').locale).toBe('en');

    await switchLanguage(page, 'ko', /\/ko\/home\/$/);
    await waitForCounter(page, '000776');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
    expect(readState().visits).toBe(776);
  });

  test('when tab storage is unavailable only the real total is shown, with no invented number', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'ja-JP' });
    await context.addInitScript(() => {
      const originalGet = Storage.prototype.getItem;
      const originalSet = Storage.prototype.setItem;
      const deny = function (this: Storage) {
        if (this === window.sessionStorage) throw new DOMException('blocked', 'SecurityError');
      };
      Storage.prototype.getItem = function (this: Storage, key: string) {
        deny.call(this);
        return originalGet.call(this, key);
      };
      Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
        deny.call(this);
        return originalSet.call(this, key, value);
      };
    });
    const page = await context.newPage();
    try {
      await page.goto('/ja/');
      await expect(page.locator('[data-counter-total]')).toBeVisible();
      await expect(page.locator('[data-counter-total]')).toContainText('775');
      await expect(page.locator('[data-counter-line]')).toBeHidden();
      await expect(page.locator('[data-counter-number]')).toHaveText('');
      await page.waitForLoadState('networkidle');
      expect(readState().visits).toBe(775);
    } finally {
      await context.close();
    }
  });

  test('when the counter API is unreachable it stays napping and never fabricates a number', async ({ page }) => {
    await page.route('**/api/visits', (route) => route.abort());
    await page.goto('/ja/');
    await expect(page.locator('[data-counter-sleeping]')).toBeVisible();
    await expect(page.locator('[data-counter-sleeping]')).toHaveText('カウンターは只今お昼寝中');
    await expect(page.locator('[data-counter-line]')).toBeHidden();
    await expect(page.locator('[data-counter-total]')).toBeHidden();
    await expect(page.locator('[data-counter-celebrate]')).toBeHidden();
    expect(readState().visits).toBe(775);
  });
});
