import sharp from 'sharp';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { configLabels, readConfig, switchLanguage } from './helpers';

const CARD_KEY = 'mushoku.card.v1';
const ROLE_KEY = 'mushoku.role.v1';

interface CardRole {
  id: string;
  name: string;
  english: string;
  pose: string;
  firstTask: string;
}

interface CardConfig {
  roles: CardRole[];
  labels: Record<string, string>;
  shareUrlAllowed: boolean;
  shareOrigin: string;
  localePath: string;
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key) => vars[key] ?? whole);
}

async function openHome(page: Page): Promise<CardConfig> {
  await page.goto('/ja/home/');
  return readConfig<CardConfig>(page, '[data-card]');
}

async function pickRole(page: Page, role: string): Promise<void> {
  await page.locator(`[data-card-role-input][value="${role}"]`).check();
}

async function issueCard(page: Page): Promise<void> {
  await page.locator('[data-card-issue]').click();
  const image = page.locator('[data-card-image]');
  await expect(image).toBeVisible({ timeout: 20_000 });
  await page.waitForFunction(() => {
    const element = document.querySelector<HTMLImageElement>('[data-card-image]');
    return Boolean(element && !element.hidden && element.naturalWidth === 1200 && element.naturalHeight === 630);
  });
}

async function readStoredCard(page: Page): Promise<{ role: string; issuedOn: string } | null> {
  const raw = await page.evaluate((key) => localStorage.getItem(key), CARD_KEY);
  return raw ? (JSON.parse(raw) as { role: string; issuedOn: string }) : null;
}

async function openShare(page: Page): Promise<void> {
  await page.locator('[data-card-share]').click();
  await expect(page.locator('[data-card-share-dialog]')).toBeVisible();
}

test('the sample, four roles, saved role, issued PNG download, language switch, and deletion all work', async ({ page }) => {
  const config = await openHome(page);
  const labels = config.labels;
  await expect(page.locator('[data-card-sample]')).toBeVisible();
  await expect(page.locator('[data-card-image]')).toBeHidden();
  await expect(page.locator('.stamp--sample')).toHaveText('見本 / SAMPLE');
  await expect(page.locator('[data-card-role-input]')).toHaveCount(4);
  await expect(page.locator('[data-card-role-input][value="nap"]')).toBeChecked();

  await pickRole(page, 'tea');
  await expect(page.locator('[data-card-sample-art]')).toHaveAttribute('src', '/assets/cat/role-tea.svg');
  await expect(page.locator('[data-card-sample-role]')).toHaveText('お茶係');
  await expect(page.locator('[data-card-sample-english]')).toHaveText('Tea Steward');
  expect(await readStoredCard(page)).toBeNull();
  expect(await page.evaluate((key) => sessionStorage.getItem(key), ROLE_KEY)).toBe('tea');

  await issueCard(page);
  await expect(page.locator('[data-card-sample]')).toBeHidden();
  await expect(page.locator('[data-card-complete]')).toBeVisible();
  await expect(page.locator('[data-card-complete]')).toHaveText('入団おめでとう。今日の活動はこれで終了です。');
  await expect(page.locator('[data-card-issued-note]')).toHaveText(labels.issuedNote);
  await expect(page.locator('[data-card-html]')).toBeVisible();
  await expect(page.locator('[data-card-html-role]')).toHaveText('お茶係 / Tea Steward');
  await expect(page.locator('[data-card-issue]')).toHaveText(labels.issueAgain);
  await expect(page.locator('[data-card-share]')).toBeEnabled();

  const stored = await readStoredCard(page);
  expect(stored?.role).toBe('tea');
  expect(stored?.issuedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  const expectedDate = await page.evaluate((iso) => {
    const [year, month, day] = iso.split('-').map(Number);
    return new Intl.DateTimeFormat('ja-JP', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(year, month - 1, day, 12)));
  }, stored!.issuedOn);
  await expect(page.locator('[data-card-html-date]')).toHaveText(expectedDate);

  const save = page.locator('[data-card-save]');
  await expect(save).toHaveAttribute('href', /^blob:/);
  await expect(save).toHaveAttribute('download', `mushoku-card-tea-${stored!.issuedOn}.png`);
  const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(download.suggestedFilename()).toBe(`mushoku-card-tea-${stored!.issuedOn}.png`);
  const file = await download.path();
  const metadata = await sharp(file as string).metadata();
  expect({ width: metadata.width, height: metadata.height }).toEqual({ width: 1200, height: 630 });

  await page.reload();
  await expect(page.locator('[data-card-image]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-card-role-input][value="tea"]')).toBeChecked();
  expect(await readStoredCard(page)).toEqual(stored);
  await expect(page.locator('[data-card-html-date]')).toHaveText(expectedDate);

  await switchLanguage(page, 'en', /\/en\/home\/$/);
  await expect(page.locator('[data-card-image]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-card-role-input][value="tea"]')).toBeChecked();
  expect(await readStoredCard(page)).toEqual(stored);
  const en = await readConfig<CardConfig>(page, '[data-card]');
  await expect(page.locator('[data-card-html-role]')).toHaveText('Tea Steward');
  await expect(page.locator('[data-card-issue]')).toHaveText(en.labels.issueAgain);

  await page.locator('[data-card-clear]').click();
  await expect(page.locator('[data-card-sample]')).toBeVisible();
  await expect(page.locator('[data-card-image]')).toBeHidden();
  await expect(page.locator('[data-card-role-input][value="nap"]')).toBeChecked();
  expect(await readStoredCard(page)).toBeNull();
  expect(await page.evaluate((key) => sessionStorage.getItem(key), ROLE_KEY)).toBeNull();
  await expect(page.locator('[data-card-message]')).toHaveText(en.labels.cleared);
});

test('a role chosen before issuing survives a language switch', async ({ page }) => {
  await openHome(page);
  await pickRole(page, 'watch');
  expect(await readStoredCard(page)).toBeNull();
  expect(await page.evaluate((key) => sessionStorage.getItem(key), ROLE_KEY)).toBe('watch');
  await switchLanguage(page, 'en', /\/en\/home\/$/);
  await expect(page.locator('[data-card-role-input][value="watch"]')).toBeChecked();
  await expect(page.locator('[data-card-sample-english]')).toHaveText('Quiet Companion');
  await expect(page.locator('[data-card-image]')).toBeHidden();
});

test('when local storage is denied the card is still issued and a warning is shown', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ja-JP' });
  await context.addInitScript((key) => {
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (this: Storage, name: string, value: string) {
      if (this === window.localStorage && name === key) {
        throw new DOMException('blocked', 'QuotaExceededError');
      }
      return originalSet.call(this, name, value);
    };
  }, CARD_KEY);
  const page = await context.newPage();
  try {
    const config = await openHome(page);
    await pickRole(page, 'cheer');
    await issueCard(page);
    await expect(page.locator('[data-card-image]')).toBeVisible();
    await expect(page.locator('[data-card-message]')).toHaveText(config.labels.saveFailed);
    expect(await readStoredCard(page)).toBeNull();
    expect(await page.evaluate((key) => sessionStorage.getItem(key), ROLE_KEY)).toBe('cheer');

    await page.reload();
    await expect(page.locator('[data-card-sample]')).toBeVisible();
    await expect(page.locator('[data-card-image]')).toBeHidden();
    await expect(page.locator('[data-card-role-input][value="cheer"]')).toBeChecked();
  } finally {
    await context.close();
  }
});

test('the share dialog opens the OS share sheet only after confirmation, with the card post text and PNG', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ja-JP' });
  await context.addInitScript(() => {
    const target = window as unknown as {
      __shareCalls: Array<{ title?: string; text?: string; files: Array<{ name: string; type: string; size: number }> }>;
      __copied: string | null;
    };
    target.__shareCalls = [];
    target.__copied = null;
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: { title?: string; text?: string; files?: File[] }) => {
        target.__shareCalls.push({
          title: data.title,
          text: data.text,
          files: (data.files ?? []).map((file) => ({ name: file.name, type: file.type, size: file.size })),
        });
      },
    });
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
  try {
    const config = await openHome(page);
    const labels = config.labels;
    await issueCard(page);
    const stored = await readStoredCard(page);
    await openShare(page);

    const shareText = page.locator('[data-card-post-text]');
    const role = config.roles.find((item) => item.id === 'nap')!;
    const expectedText = fill(labels.postWithTask, {
      role: role.name,
      firstTask: role.firstTask,
      tagline: labels.tagline,
      hashtag: labels.postHashtag,
    });
    await expect(shareText).toHaveValue(expectedText);
    const value = await shareText.inputValue();
    expect(value).not.toContain('http://127.0.0.1');
    expect(config.shareUrlAllowed).toBe(false);

    await expect(page.locator('[data-card-share-confirm]')).toBeVisible();
    await expect(page.locator('[data-card-share-note]')).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { __shareCalls: unknown[] }).__shareCalls.length)).toBe(0);

    await page.locator('[data-card-copy]').click();
    await expect(page.locator('[data-card-share-status]')).toHaveText(labels.copied);
    expect(await page.evaluate(() => (window as unknown as { __copied: string | null }).__copied)).toBe(value);

    await page.locator('[data-card-share-confirm]').click();
    await expect(page.locator('[data-card-share-dialog]')).toBeHidden();
    const calls = await page.evaluate(
      () => (window as unknown as { __shareCalls: Array<{ title?: string; text?: string; files: Array<{ name: string; type: string; size: number }> }> }).__shareCalls,
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].title).toBe(labels.shareTitle);
    expect(calls[0].text).toBe(value);
    expect(calls[0].files).toHaveLength(1);
    expect(calls[0].files[0].name).toBe(`mushoku-card-nap-${stored!.issuedOn}.png`);
    expect(calls[0].files[0].type).toBe('image/png');
    expect(calls[0].files[0].size).toBeGreaterThan(1000);
    expect(await readStoredCard(page)).toEqual(stored);
    await expect(page.locator('[data-card-image]')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('when file sharing is unsupported the dialog offers the image and copyable text', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ja-JP' });
  await context.addInitScript(() => {
    const target = window as unknown as { __copied: string | null };
    target.__copied = null;
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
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
  try {
    const config = await openHome(page);
    await issueCard(page);
    await openShare(page);
    await expect(page.locator('[data-card-share-confirm]')).toBeHidden();
    await expect(page.locator('[data-card-share-note]')).toBeVisible();
    await expect(page.locator('[data-card-share-note]')).toHaveText(config.labels.shareUnsupported);
    await expect(page.locator('[data-card-dialog-save]')).toBeVisible();
    await page.locator('[data-card-copy]').click();
    await expect(page.locator('[data-card-share-status]')).toHaveText(config.labels.copied);
    const value = await page.locator('[data-card-post-text]').inputValue();
    expect(await page.evaluate(() => (window as unknown as { __copied: string | null }).__copied)).toBe(value);
    await page.locator('[data-card-dialog-close]').click();
    await expect(page.locator('[data-card-share-dialog]')).toBeHidden();
    await expect(page.locator('[data-card-image]')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('cancelling the OS share sheet keeps the membership card and shows no error', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ja-JP' });
  await context.addInitScript(() => {
    let calls = 0;
    const target = window as unknown as { __shareCalls: number };
    target.__shareCalls = 0;
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async () => {
        calls += 1;
        target.__shareCalls = calls;
        throw new DOMException('The user cancelled the share sheet', 'AbortError');
      },
    });
  });
  const page = await context.newPage();
  try {
    await openHome(page);
    await issueCard(page);
    await openShare(page);
    await page.locator('[data-card-share-confirm]').click();
    await page.waitForFunction(() => (window as unknown as { __shareCalls: number }).__shareCalls === 1);
    await expect(page.locator('[data-card-share-dialog]')).toBeVisible();
    await expect(page.locator('[data-card-share-status]')).toHaveText('');
    await expect(page.locator('[data-card-image]')).toBeVisible();
    expect(await readStoredCard(page)).not.toBeNull();
    await page.locator('[data-card-dialog-close]').click();
    await expect(page.locator('[data-card-share-dialog]')).toBeHidden();
  } finally {
    await context.close();
  }
});

test('invalid saved card or role values are ignored and fall back to the sample', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mushoku.card.v1', JSON.stringify({ role: 'not-a-role', issuedOn: '2026-99-99' }));
    sessionStorage.setItem('mushoku.role.v1', 'also-not-a-role');
  });
  await openHome(page);
  await expect(page.locator('[data-card-sample]')).toBeVisible();
  await expect(page.locator('[data-card-image]')).toBeHidden();
  await expect(page.locator('[data-card-role-input][value="nap"]')).toBeChecked();
});
