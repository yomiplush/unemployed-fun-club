import { expect, test, type Page } from '@playwright/test';
import { switchLanguage } from './helpers';

const ACTIVE = Date.parse('2027-01-15T12:00:00+09:00');
const FEBRUARY_START = Date.parse('2027-02-01T00:00:00+09:00');
const JANUARY_START = Date.parse('2027-01-01T00:00:00+09:00');
const JAPANESE_LEVELS = ['大大吉', '大吉', '中吉', '小吉', '吉', '末吉', '凶'];
const ENGLISH_LEVELS = [
  'Super Great Fortune',
  'Great Fortune',
  'Good Fortune',
  'Small Fortune',
  'Fortune',
  'Future Fortune',
  'Bad Fortune',
];

async function freezeTime(page: Page, now: number): Promise<void> {
  await page.addInitScript((value: number) => {
    Date.now = () => value;
  }, now);
}

test('the January omikuji banner opens the page and draws replaceable fortunes', async ({ page }) => {
  await freezeTime(page, ACTIVE);
  await page.goto('/ja/home/');
  await expect(page.locator('html')).toHaveAttribute('data-omikuji-season', 'on');
  const banner = page.locator('[data-omikuji-banner]');
  await expect(banner).toBeVisible();
  await expect(banner.locator('a')).toHaveAttribute('href', '/ja/omikuji/');

  await page.goto('/ja/omikuji/');
  await expect(page.locator('h1')).toHaveText('2027年 おみくじ');
  await expect(page.locator('[data-omikuji-banner]')).toHaveCount(0);
  await expect(page.locator('[data-omikuji-active]')).toBeVisible();
  await expect(page.locator('[data-omikuji-closed]')).toBeHidden();
  const draw = page.locator('[data-omikuji-draw]');
  const result = page.locator('[data-omikuji-result]');
  await expect(draw).toBeVisible();
  await expect(result).toHaveAttribute('aria-live', 'polite');
  await expect(result).toBeEmpty();

  await draw.click();
  const slip = page.locator('.omikuji-slip');
  await expect(slip).toBeVisible();
  const level = (await page.locator('.omikuji-slip__level').innerText()).trim();
  expect(JAPANESE_LEVELS).toContain(level);
  await expect(page.locator('.omikuji-slip__message')).not.toBeEmpty();
  await expect(page.locator('.omikuji-slip__lucky-label')).toHaveText('ラッキーアイテム');
  await expect(page.locator('.omikuji-slip__lucky')).not.toBeEmpty();
  expect(await page.locator('.omikuji-slip').count()).toBe(1);

  // The button still works from the keyboard and replaces the previous slip.
  await draw.focus();
  await page.keyboard.press('Enter');
  await expect(slip).toBeVisible();
  expect(await page.locator('.omikuji-slip').count()).toBe(1);

  await page.setViewportSize({ width: 320, height: 800 });
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);
});

test('the omikuji page keeps the current page when switching languages', async ({ page }) => {
  await freezeTime(page, ACTIVE);
  await page.goto('/ja/omikuji/');
  await switchLanguage(page, 'en', /\/en\/omikuji\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('h1')).toHaveText('2027 Omikuji');
  await expect(page.locator('[data-omikuji-active]')).toBeVisible();
  await page.locator('[data-omikuji-draw]').click();
  const level = (await page.locator('.omikuji-slip__level').innerText()).trim();
  expect(ENGLISH_LEVELS).toContain(level);
});

for (const [label, now] of [
  ['before New Year', JANUARY_START - 1],
  ['from February 1 in Japan', FEBRUARY_START],
] as const) {
  test(`the seasonal banner and draw controls are off ${label}`, async ({ page }) => {
    await freezeTime(page, now);
    await page.goto('/ja/home/');
    await expect(page.locator('html')).toHaveAttribute('data-omikuji-season', 'off');
    await expect(page.locator('[data-omikuji-banner]')).toBeHidden();

    await page.goto('/ja/omikuji/');
    await expect(page.locator('[data-omikuji-banner]')).toHaveCount(0);
    await expect(page.locator('[data-omikuji-active]')).toBeHidden();
    await expect(page.locator('[data-omikuji-closed]')).toBeVisible();
    await expect(page.locator('[data-omikuji-closed]')).toContainText('おみくじは終了したにゃ');
    await expect(page.locator('[data-omikuji-closed] a[href="/ja/home/"]')).toBeVisible();
    await expect(page.locator('[data-omikuji-draw]')).toBeHidden();
  });
}
