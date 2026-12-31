import { expect, test, type Page } from '@playwright/test';
import { readConfig, resetVisits, switchLanguage } from './helpers';

interface PickerConfig {
  labels: Record<string, string>;
  publishedTags: string[];
}

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key) =>
    vars[key] === undefined ? whole : String(vars[key]),
  );
}

async function openPicker(page: Page): Promise<PickerConfig> {
  await page.locator('[data-lang-open]').click();
  await expect(page.locator('[data-lang-popup]')).toBeVisible();
  const config = await readConfig<PickerConfig>(page, '[data-lang-picker]');
  await expect(page.locator('[data-lang-list] [role="option"]').first()).toBeVisible({
    timeout: 20_000,
  });
  return config;
}

test.beforeEach(() => {
  resetVisits(775);
});

test('the Japanese root highlights the browser language first and a saved language later', async ({ browser, page }) => {
  const english = await browser.newContext({ locale: 'en-US', timezoneId: 'Asia/Tokyo' });
  const englishPage = await english.newPage();
  try {
    await englishPage.goto('/');
    const hint = englishPage.locator('[data-root-hint]');
    await expect(hint).toBeVisible();
    await expect(englishPage).toHaveURL(/\/$/);
    await expect(englishPage.locator('[data-root-hint-text]')).toContainText('English');
    const link = englishPage.locator('[data-root-hint-link]');
    await expect(link).toHaveAttribute('href', '/en/');
    await link.click();
    await expect(englishPage).toHaveURL(/\/en\/$/);
    await expect(englishPage.locator('html')).toHaveAttribute('lang', 'en');
  } finally {
    await english.close();
  }

  await page.goto('/');
  await switchLanguage(page, 'ko', /\/ko\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mushoku.locale.v1') ?? '{}').locale)).toBe('ko');

  await page.goto('/');
  const hint = page.locator('[data-root-hint]');
  await expect(hint).toBeVisible();
  await expect(page.locator('[data-root-hint-link]')).toHaveAttribute('href', '/ko/');
  await expect(page.locator('[data-root-hint-text]')).toContainText('한국어');

  // A direct link wins over the saved preference.
  await page.goto('/en/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveURL(/\/en\/$/);
});

test('the picker finds a language by autonym, Japanese name, English name, or code, and pages 50 at a time', async ({ page }) => {
  await page.goto('/ja/home/');
  const { labels } = await openPicker(page);
  const search = page.locator('[data-lang-search]');
  const optionDe = page.locator('[data-lang-list] [role="option"][data-tag="de"]');

  for (const query of ['ドイツ語', 'German', 'de']) {
    await search.fill(query);
    await expect(optionDe, query).toBeVisible();
    await expect(optionDe).toContainText('Deutsch');
  }

  await search.fill('zzzzzzzzzz');
  await expect(page.locator('[data-lang-status]')).toHaveText(fill(labels.resultsCount, { count: 0 }));
  await expect(page.locator('[data-lang-empty]')).toContainText(labels.noResults);
  await expect(optionDe).toHaveCount(0);

  await search.fill('');
  const options = page.locator('[data-lang-list] [role="option"]');
  await expect(options.first()).toBeVisible();
  const firstPageCount = await options.count();
  expect(firstPageCount).toBeGreaterThanOrEqual(50);
  const more = page.locator('[data-lang-more-slot] button');
  await expect(more).toBeVisible();
  await expect(more).toContainText('続きを表示');
  await more.click();
  await expect.poll(() => options.count()).toBe(firstPageCount + 50);
  await expect(more).toContainText('続きを表示');
});

test('untranslated languages offer the nearest published language, English, Japanese, or staying on the page', async ({ page }) => {
  await page.goto('/ja/home/');
  const { labels } = await openPicker(page);
  const search = page.locator('[data-lang-search]');
  await search.fill('zh-Hant');
  await page.locator('[data-lang-list] [role="option"][data-tag="zh-Hant"]').click();

  const dialog = page.locator('[data-lang-dialog]');
  await expect(dialog).toBeVisible();
  await expect(page.locator('[data-lang-dialog-title]')).toContainText('繁體中文');
  const choices = page.locator('[data-lang-dialog-choices] button');
  await expect(choices).toHaveCount(4);
  await expect(choices.nth(0)).toHaveText(fill(labels.fallback, { language: '简体中文' }));
  await expect(choices.nth(1)).toHaveText(labels.english);
  await expect(choices.nth(2)).toHaveText(labels.japanese);
  await expect(choices.nth(3)).toHaveText(labels.stay);
  await expect(page).toHaveURL(/\/ja\/home\/$/);
  await expect(page.locator('[data-lang-list]')).toBeHidden();

  await choices.nth(3).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-lang-popup]')).toBeHidden();
  await expect(page).toHaveURL(/\/ja\/home\/$/);

  // Pick the same language again and take the nearest published language this time.
  await openPicker(page);
  await search.fill('zh-Hant');
  await page.locator('[data-lang-list] [role="option"][data-tag="zh-Hant"]').click();
  await expect(dialog).toBeVisible();
  await page.locator('[data-lang-dialog-choices] button').first().click();
  await expect(page).toHaveURL(/\/zh-Hans\/home\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
  const notice = page.locator('.machine-notice');
  await expect(notice).toBeVisible();
  await expect(notice.locator('a')).toHaveAttribute('href', '/ja/home/');
});

test('machine-translated pages show the notice and all pages carry canonical, hreflang, and OG metadata', async ({ page }) => {
  await page.goto('/ko/home/');
  const origin = new URL(page.url()).origin;
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await expect(page.locator('.machine-notice')).toBeVisible();
  await expect(page.locator('.machine-notice a')).toHaveAttribute('href', '/ja/home/');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${origin}/ko/home/`);
  await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(7);
  await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute('href', `${origin}/`);
  await expect(page.locator('link[rel="alternate"][hreflang="ja"]')).toHaveAttribute('href', `${origin}/ja/home/`);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', `${origin}/og/ko.png`);
  await expect(page.locator('meta[name="description"]')).not.toHaveAttribute('content', '');
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);

  await page.goto('/en/home/');
  await expect(page.locator('.machine-notice')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.goto('/ja/home/');
  await expect(page.locator('.machine-notice')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
});

test('the static language index is readable without JavaScript and matches the ledger', async ({ browser, request }) => {
  const data = (await (await request.get('/data/languages.json')).json()) as {
    meta: { counts: { searchable: number; reviewed: number; machine: number; translating: number } };
    languages: Array<{ tag: string; status: string; names: { ja: string; en: string }; autonym: string }>;
  };
  const { counts } = data.meta;
  expect(counts.searchable).toBe(data.languages.length);
  expect(counts.reviewed + counts.machine + counts.translating).toBe(counts.searchable);

  const context = await browser.newContext({ locale: 'ja-JP', javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    await page.goto('/languages/');
    await expect(page.locator('h1')).toHaveText('世界のことば');
    await expect(page.getByText(`検索できることば：${counts.searchable}`)).toBeVisible();
    await expect(page.locator('.plain-list li')).toHaveCount(counts.reviewed + counts.machine);
    await expect(page.locator('.plain-list .ring-status').filter({ hasText: '校閲済み' })).toHaveCount(counts.reviewed);
    await expect(page.locator('.plain-list .ring-status').filter({ hasText: '自動翻訳' })).toHaveCount(counts.machine);
    await expect(page.locator('.lang-index-list li')).toHaveCount(counts.translating);
    await expect(page.locator('.language-index-nav')).toBeVisible();
    await expect(page.locator('.lang-index-groups')).toContainText('Deutsch');
    await expect(page.locator('.lang-index-groups')).toContainText('繁體中文');
    await expect(page.getByText('手話動画はまだ用意していないにゃ。')).toBeVisible();
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
    await expect(page.locator('body')).toContainText('参加受付準備中');
  } finally {
    await context.close();
  }
});

test('the all-language index is fetched only when the picker is first opened', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/data/languages.json')) requested.push(request.url());
  });
  await page.goto('/ja/home/');
  await expect(page.locator('[data-counter-number]')).toHaveText('000776');
  expect(requested).toHaveLength(0);
  await openPicker(page);
  expect(requested.length).toBeGreaterThan(0);
});

test('the picker supports listbox keyboard navigation and Escape without navigating on focus alone', async ({ page }) => {
  await page.goto('/ja/home/');
  await openPicker(page);
  const search = page.locator('[data-lang-search]');
  await search.fill('Deutsch');
  await expect(page.locator('[data-lang-list] [role="option"][data-tag="de"]')).toBeVisible();
  await search.press('ArrowDown');
  const activeId = await search.getAttribute('aria-activedescendant');
  expect(activeId).toMatch(/^lp-opt-/);
  const active = page.locator(`#${activeId}`);
  await expect(active).toHaveClass(/is-active/);
  await expect(active).toContainText('Deutsch');
  await expect(page).toHaveURL(/\/ja\/home\/$/);

  await search.press('Enter');
  await expect(page.locator('[data-lang-dialog]')).toBeVisible();
  await expect(page.locator('[data-lang-dialog-title]')).toContainText('Deutsch');
  await expect(page).toHaveURL(/\/ja\/home\/$/);

  await page.keyboard.press('Escape');
  await expect(page.locator('[data-lang-dialog]')).toBeHidden();
  await expect(search).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-lang-popup]')).toBeHidden();
});

test('a language switch keeps the current page and its hash anchor', async ({ page }) => {
  await page.goto('/ja/home/#join');
  await expect(page.locator('#join')).toBeVisible();
  await switchLanguage(page, 'en', /\/en\/home\/#join$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#join')).toBeVisible();
  await expect(page.locator('#join h2')).toBeVisible();
});
