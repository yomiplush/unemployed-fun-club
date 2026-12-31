import { expect, test } from '@playwright/test';
import { uuid } from './helpers';

test('with cheers disabled at build time and the API switched off, the static site still works standalone', async ({ browser, request }) => {
  const context = await browser.newContext({ locale: 'ja-JP' });
  await context.addInitScript(() => {
    const target = window as unknown as { __copied: string | null };
    target.__copied = null;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          target.__copied = text;
        },
      },
    });
  });
  const page = await context.newPage();
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiRequests.push(request.url());
  });

  try {
    const visitResponsePromise = page.waitForResponse(
      (response) => response.url().endsWith('/api/visits') && response.request().method() === 'POST',
    );
    await page.goto('/ja/home/');
    const cheers = page.locator('[data-cheers-mode="static"]');
    await expect(cheers).toBeVisible();
    await expect(page.locator('[data-cheers-send]')).toHaveCount(0);
    await expect(page.locator('input[name="cheer-kind"]')).toHaveCount(0);
    await expect(cheers).toContainText('応援のことばを持ち帰る');
    await expect(cheers).toContainText('このサイトの応援箱はお昼寝中にゃ。ことばだけ持って帰ってにゃ。');
    const details = page.locator('.cheer-copy-details');
    await expect(details).toHaveAttribute('open', '');
    const copyButtons = details.locator('[data-copy-button]');
    await expect(copyButtons).toHaveCount(3);
    const firstButton = copyButtons.first();
    const expectedCopy = await firstButton.getAttribute('data-copy-text');
    const expectedDone = await firstButton.getAttribute('data-copy-done');
    await firstButton.click();
    await expect(page.locator('#cheer-copy-status')).toHaveText(expectedDone ?? '');
    expect(await page.evaluate(() => (window as unknown as { __copied: string | null }).__copied)).toBe(expectedCopy);

    // The counter sees API 404 and honestly shows the napping message.
    const visitResponse = await visitResponsePromise;
    expect(visitResponse.status()).toBe(404);
    await expect(page.locator('[data-counter-sleeping]')).toBeVisible();
    await expect(page.locator('[data-counter-line]')).toBeHidden();
    await expect(page.locator('[data-counter-number]')).toHaveText('');
    expect(apiRequests.some((url) => url.endsWith('/api/visits'))).toBe(true);
    expect(apiRequests.some((url) => url.includes('/api/cheers'))).toBe(false);

    // The membership card is entirely local and keeps working.
    await page.locator('[data-card-issue]').click();
    await expect(page.locator('[data-card-image]')).toBeVisible({ timeout: 20_000 });
    await page.waitForFunction(() => {
      const image = document.querySelector<HTMLImageElement>('[data-card-image]');
      return Boolean(image && image.naturalWidth === 1200 && image.naturalHeight === 630);
    });

    // The language picker uses the static JSON index and navigates without an API.
    await page.locator('[data-lang-open]').click();
    await expect(page.locator('[data-lang-popup]')).toBeVisible();
    await page.locator('[data-lang-search]').fill('en');
    const option = page.locator('[data-lang-list] [role="option"][data-tag="en"]');
    await expect(option).toBeVisible({ timeout: 20_000 });
    await option.click();
    await expect(page).toHaveURL(/\/en\/home\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-cheers-mode="static"]')).toBeVisible();

    // Hidden rooms remain linked and readable.
    await page.goto('/ja/attic/');
    await expect(page.locator('h1')).toHaveText('堕天使の屋根裏');
    await expect(page.locator('img.banner-img')).toBeVisible();
  } finally {
    await context.close();
  }

  expect((await request.get('/api/visits')).status()).toBe(404);
  expect((await request.post('/api/visits', { data: { visitId: uuid('1') } })).status()).toBe(404);
  expect((await request.get('/api/cheers')).status()).toBe(404);
  expect((await request.post('/api/cheers', { data: { kind: 'rest', eventId: uuid('2') } })).status()).toBe(404);
  const notFound = await request.get('/api/visits');
  expect(await notFound.json()).toEqual({ error: 'not_found' });
});
