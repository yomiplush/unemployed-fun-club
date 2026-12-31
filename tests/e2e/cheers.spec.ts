import { expect, test, type Page } from '@playwright/test';
import {
  readConfig,
  readState,
  resetCheers,
  setCheers,
  uuid,
} from './helpers';

interface CheersConfig {
  kinds: Array<{ id: string; label: string }>;
  labels: Record<string, string>;
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key) => vars[key] ?? whole);
}

const PENDING_KEY = 'mushoku.cheer-pending.v1';

async function openCheers(page: Page): Promise<{ config: CheersConfig; labels: Record<string, string> }> {
  await page.goto('/ja/home/');
  const config = await readConfig<CheersConfig>(page, '[data-cheers-mode="api"]');
  return { config, labels: config.labels };
}

async function waitForLoaded(page: Page): Promise<void> {
  await expect(page.locator('[data-cheers-send]')).toBeEnabled();
}

test.describe('world cheer box (API mode)', () => {
  test.beforeEach(() => {
    resetCheers();
  });

  test('shows the first paw when empty, then the live counts, and sends a fixed phrase', async ({ page, request }) => {
    const { config, labels } = await openCheers(page);
    const total = page.locator('[data-cheers-total]');
    await waitForLoaded(page);
    await expect(total).toHaveText(labels.firstPaw);
    await expect(page.locator('[data-cheers-counts]')).toBeHidden();
    await expect(page.locator('input[name="cheer-kind"][value="rest"]')).toBeChecked();

    // Some other visitor sends a phrase. The page reads the shared aggregate.
    const sent = await request.post('/api/cheers', {
      data: { kind: 'tea', eventId: uuid('feed1') },
    });
    expect(sent.ok()).toBe(true);
    await page.reload();
    await waitForLoaded(page);
    await expect(total).toHaveText(fill(labels.totalValue, { count: '1' }));
    const list = page.locator('[data-cheers-counts]');
    await expect(list).toBeVisible();
    await expect(list.locator('li')).toHaveCount(3);
    await expect(list.locator('li').nth(1)).toHaveText(
      `${config.kinds[1].label}: ${fill(labels.count, { count: '1' })}`,
    );

    await page.locator('input[name="cheer-kind"][value="here"]').check();
    await page.locator('[data-cheers-send]').click();
    await expect(page.locator('[data-cheers-status]')).toHaveText(labels.success);
    await expect(page.locator('[data-cheers-send]')).toBeEnabled();
    await expect(total).toHaveText(fill(labels.totalValue, { count: '2' }));
    await expect(list.locator('li').nth(2)).toHaveText(
      `${config.kinds[2].label}: ${fill(labels.count, { count: '1' })}`,
    );
    expect(readState().cheers).toEqual({ rest: 0, tea: 1, here: 1 });
    expect(await page.evaluate((key) => sessionStorage.getItem(key), PENDING_KEY)).toBeNull();
  });

  test('a 500 keeps the same event ID and the retry then succeeds', async ({ page }) => {
    resetCheers();
    const requests: Array<{ kind: string; eventId: string }> = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/api/cheers')) {
        requests.push(request.postDataJSON() as { kind: string; eventId: string });
      }
    });
    let firstPost = true;
    await page.route('**/api/cheers', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      if (firstPost) {
        firstPost = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'server_error' }),
        });
        return;
      }
      return route.continue();
    });
    const { labels } = await openCheers(page);
    await waitForLoaded(page);
    const send = page.locator('[data-cheers-send]');
    await send.click();
    await expect(page.locator('[data-cheers-status]')).toHaveText(labels.error);
    await expect(send).toHaveText(labels.retry);
    await expect(send).toBeEnabled();
    const pending = await page.evaluate((key) => sessionStorage.getItem(key), PENDING_KEY);
    expect(pending).toBeTruthy();
    const parsed = JSON.parse(pending as string) as { kind: string; eventId: string };
    expect(parsed.kind).toBe('rest');
    expect(parsed.eventId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(readState().cheers.rest).toBe(0);

    await send.click();
    await expect(page.locator('[data-cheers-status]')).toHaveText(labels.success);
    await expect(send).toHaveText(labels.send);
    expect(readState().cheers.rest).toBe(1);
    expect(requests).toHaveLength(2);
    expect(requests[0].eventId).toBe(requests[1].eventId);
    expect(requests[0].kind).toBe('rest');
    expect(await page.evaluate((key) => sessionStorage.getItem(key), PENDING_KEY)).toBeNull();
  });

  test('a 429 shows the available retry time and temporarily disables sending', async ({ page }) => {
    await page.route('**/api/cheers', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      return route.fulfill({
        status: 429,
        headers: { 'retry-after': '1', 'content-type': 'application/json' },
        body: JSON.stringify({ error: 'rate_limited', retryAfter: 1 }),
      });
    });
    const { labels } = await openCheers(page);
    await waitForLoaded(page);
    const send = page.locator('[data-cheers-send]');
    await send.click();
    const [before, after = ''] = labels.rateLimited.split('{time}');
    await expect(page.locator('[data-cheers-status]')).toContainText(before.trim());
    if (after.trim()) await expect(page.locator('[data-cheers-status]')).toContainText(after.trim());
    await expect(page.locator('[data-cheers-status]')).not.toContainText('{time}');
    await expect(send).toBeDisabled();
    await expect(send).toHaveText(labels.retry);
    const pending = await page.evaluate((key) => sessionStorage.getItem(key), PENDING_KEY);
    expect(pending).toBeTruthy();
    await expect(send).toBeEnabled({ timeout: 5_000 });
    expect(await page.evaluate((key) => sessionStorage.getItem(key), PENDING_KEY)).toBe(pending);
    expect(readState().cheers).toEqual({ rest: 0, tea: 0, here: 0 });
  });

  test('a conflict (409) clears the pending event and allows a fresh attempt', async ({ page }) => {
    await page.route('**/api/cheers', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      return route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'kind_mismatch' }),
      });
    });
    const { labels } = await openCheers(page);
    await waitForLoaded(page);
    await page.locator('[data-cheers-send]').click();
    await expect(page.locator('[data-cheers-status]')).toHaveText(labels.error);
    const send = page.locator('[data-cheers-send]');
    await expect(send).toHaveText(labels.send);
    await expect(send).toBeEnabled();
    expect(await page.evaluate((key) => sessionStorage.getItem(key), PENDING_KEY)).toBeNull();
    expect(readState().cheers).toEqual({ rest: 0, tea: 0, here: 0 });
  });

  test('a failed count load hides the numbers, keeps the copy phrases, and does not block the membership card', async ({ page }) => {
    await page.route('**/api/cheers', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server_error"}' });
        return;
      }
      return route.continue();
    });
    const { labels } = await openCheers(page);
    await expect(page.locator('[data-cheers-total]')).toBeHidden();
    await expect(page.locator('[data-cheers-counts]')).toBeHidden();
    await expect(page.locator('[data-cheers-load-error]')).toBeVisible();
    await expect(page.locator('[data-cheers-load-error]')).toHaveText(labels.loadFailed);
    await expect(page.locator('.cheer-copy-details')).toBeVisible();
    await expect(page.locator('.cheer-copy-details [data-copy-button]')).toHaveCount(3);

    // The card office is an independent, local feature.
    await page.locator('[data-card-issue]').click();
    await expect(page.locator('[data-card-image]')).toBeVisible({ timeout: 20_000 });
    await page.waitForFunction(() => {
      const element = document.querySelector<HTMLImageElement>('[data-card-image]');
      return Boolean(element && element.naturalWidth === 1200);
    });
  });

  test('malformed JSON is treated as a failed load, with copy buttons still available', async ({ page }) => {
    await page.route('**/api/cheers', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: 'this is not json' });
        return;
      }
      return route.continue();
    });
    const { labels } = await openCheers(page);
    await expect(page.locator('[data-cheers-load-error]')).toHaveText(labels.loadFailed);
    await expect(page.locator('[data-cheers-total]')).toBeHidden();
    await expect(page.locator('.cheer-copy-details [data-copy-button]')).toHaveCount(3);
  });

  test('formats counts with the reader language grouping', async ({ page }) => {
    setCheers({ rest: 1234, tea: 12, here: 7 });
    const { config, labels } = await openCheers(page);
    await expect(page.locator('[data-cheers-total]')).toHaveText(fill(labels.totalValue, { count: '1,253' }));
    await expect(page.locator('[data-cheers-counts] li').first()).toHaveText(
      `${config.kinds[0].label}: ${fill(labels.count, { count: '1,234' })}`,
    );
  });

  test('the same event ID counts once even when posted ten times at once; ten events count ten times', async ({ request }) => {
    resetCheers();
    const eventId = uuid('e0e1');
    const same = await Promise.all(
      Array.from({ length: 10 }, () =>
        request.post('/api/cheers', { data: { kind: 'rest', eventId } }),
      ),
    );
    for (const response of same) {
      expect(response.status()).toBe(200);
      const payload = (await response.json()) as { counts: Record<string, number>; total: number };
      expect(payload.counts).toEqual({ rest: 1, tea: 0, here: 0 });
      expect(payload.total).toBe(1);
    }

    const different = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        request.post('/api/cheers', { data: { kind: 'tea', eventId: uuid(index + 10) } }),
      ),
    );
    for (const response of different) expect(response.status()).toBe(200);
    expect(readState().cheers).toEqual({ rest: 1, tea: 10, here: 0 });
  });
});
