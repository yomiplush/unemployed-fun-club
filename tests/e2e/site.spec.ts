import sharp from 'sharp';
import { expect, test } from '@playwright/test';

const LOCALES = [
  { tag: 'ja', autonym: '日本語', siteName: '無職応援団', alt: '無職応援団 本部' },
  { tag: 'en', autonym: 'English', siteName: 'Unemployed Fun Club', alt: 'Unemployed Fun Club HQ' },
  { tag: 'ko', autonym: '한국어', siteName: '무직 응원단', alt: '무직 응원단 본부' },
  { tag: 'zh-Hans', autonym: '简体中文', siteName: '无业应援团', alt: '无业应援团总部' },
  { tag: 'es', autonym: 'español', siteName: 'Club sin empleo', alt: 'Sede Club sin empleo' },
  { tag: 'pt-BR', autonym: 'português (Brasil)', siteName: 'Clube sem emprego', alt: 'QG Clube sem emprego' },
];

test('the empty ring roster is honest, explains how to join, and links unknown member IDs to the 404 page', async ({ page }) => {
  await page.goto('/ja/ring/');
  await expect(page.locator('h1')).toHaveText('無職同盟の輪');
  await expect(page.locator('[data-ring-roster]')).toBeVisible();
  await expect(page.locator('.ring-empty')).toContainText('第一号サイト募集中');
  await expect(page.locator('.ring-empty')).toContainText('参加するサイトはまだないにゃ。');
  await expect(page.locator('.ring-empty a[href="/ja/banners/"]')).toBeVisible();
  await expect(page.getByText('参加受付準備中')).toBeVisible();
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  await expect(page.locator('.ring-roster li')).toHaveCount(0);
  await expect(page.locator('#ring-join-heading')).toHaveText('参加の流れ');

  const response = await page.goto('/ja/ring/unknown-site/next/');
  expect(response?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('ページが見つからないにゃ');
  await expect(page.locator('main a[href="/ja/home/"]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'リング名簿へ' })).toBeVisible();
  await expect(page.locator('main a[href="/languages/"]')).toBeVisible();
});

test('the banner shelf has both sizes for every published language plus a text-free universal banner, with exact downloadable files and embed HTML', async ({ page, request }) => {
  await page.goto('/ja/banners/');
  const origin = new URL(page.url()).origin;
  await expect(page.locator('.banner-group')).toHaveCount(7);
  await expect(page.locator('.banner-item')).toHaveCount(14);
  await expect(page.locator('.banner-item img')).toHaveCount(28);

  for (const locale of LOCALES) {
    const group = page.locator(`section[aria-labelledby="banner-lang-${locale.tag}"]`);
    await expect(group).toBeVisible();
    await expect(group.locator(`[id="banner-item-${locale.tag}-200x40"]`)).toBeVisible();
    await expect(group.locator(`[id="banner-item-${locale.tag}-88x31"]`)).toBeVisible();
    await expect(group.locator(`#banner-lang-${locale.tag}`)).toContainText(locale.autonym);

    const html200 = await page.locator(`#banner-${locale.tag}-200x40`).inputValue();
    expect(html200).toBe(
      `<a href="${origin}/${locale.tag}/"><img src="./200x40.png" width="200" height="40" alt="${locale.alt}"></a>`,
    );
    const html88 = await page.locator(`#banner-${locale.tag}-88x31`).inputValue();
    expect(html88).toBe(
      `<a href="${origin}/${locale.tag}/"><img src="./88x31.png" width="88" height="31" alt="${locale.alt}"></a>`,
    );
    expect(html200).not.toContain('target=');

    for (const size of ['200x40', '88x31']) {
      const item = `#banner-item-${locale.tag}-${size}`;
      const link = page.locator(`${item} a[download]`);
      await expect(link).toHaveAttribute('href', `/banners/v1/${locale.tag}/${size}.png`);
      await expect(link).toHaveAttribute('download', `${size}.png`);
      const originals = page.locator(`${item} img.banner-img:not(.banner-img--enlarged)`);
      await expect(originals).toHaveAttribute('src', `/banners/v1/${locale.tag}/${size}.png`);
      const enlarged = page.locator(`${item} img.banner-img--enlarged`);
      await expect(enlarged).toHaveAttribute('src', `/banners/v1/${locale.tag}/${size}.png`);
      expect(await enlarged.evaluate((node) => getComputedStyle(node).imageRendering)).toBe('pixelated');
    }
  }

  await expect(page.locator('#banner-lang-und')).toContainText('文字なし共通バナー');
  for (const size of ['200x40', '88x31']) {
    const code = await page.locator(`#banner-und-${size}`).inputValue();
    expect(code).toBe(
      `<a href="${origin}/"><img src="./${size}.png" width="${size.split('x')[0]}" height="${size.split('x')[1]}" alt="無職応援団 本部"></a>`,
    );
    await expect(page.locator(`#banner-item-und-${size} a[download]`)).toHaveAttribute(
      'href',
      `/banners/v1/und/${size}.png`,
    );
  }

  for (const locale of LOCALES) {
    for (const [size, width, height] of [
      ['200x40', 200, 40],
      ['88x31', 88, 31],
    ] as const) {
      const response = await request.get(`/banners/v1/${locale.tag}/${size}.png`);
      expect(response.status(), `${locale.tag}/${size}`).toBe(200);
      expect(response.headers()['content-type']).toContain('image/png');
      const metadata = await sharp(await response.body()).metadata();
      expect({ width: metadata.width, height: metadata.height }, `${locale.tag}/${size}`).toEqual({
        width,
        height,
      });
    }
  }
  for (const [size, width, height] of [
    ['200x40', 200, 40],
    ['88x31', 88, 31],
  ] as const) {
    const response = await request.get(`/banners/v1/und/${size}.png`);
    expect(response.status()).toBe(200);
    const metadata = await sharp(await response.body()).metadata();
    expect({ width: metadata.width, height: metadata.height }).toEqual({ width, height });
  }

  // The save button downloads the original-size file.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#banner-item-ja-200x40 a[download]').click(),
  ]);
  expect(download.suggestedFilename()).toBe('200x40.png');
  const saved = await sharp(await download.path()).metadata();
  expect({ width: saved.width, height: saved.height }).toEqual({ width: 200, height: 40 });

  // A ring with no members still lets people take the banners home.
  await expect(page.getByText('名簿に参加しているサイトがまだないにゃ。')).toBeVisible();
  await expect(page.locator('.panel a[href="/ja/ring/"]')).toBeVisible();

  for (const locale of LOCALES) {
    const og = await request.get(`/og/${locale.tag}.png`);
    expect(og.status(), `og ${locale.tag}`).toBe(200);
    const metadata = await sharp(await og.body()).metadata();
    expect({ width: metadata.width, height: metadata.height }).toEqual({ width: 1200, height: 630 });
  }
});

test('the real update list is separate from the fictional diary and home only links out to Nest', async ({ page }) => {
  await page.goto('/ja/home/');
  await expect(page.locator('.update-list li')).toHaveCount(3);
  const homeUpdates = await page.locator('.update-list').innerText();
  expect(homeUpdates.trim().length).toBeGreaterThan(0);

  const externalLinks = await page.locator('a[href]').evaluateAll((anchors) => {
    const origin = location.origin;
    return anchors
      .map((anchor) => (anchor as HTMLAnchorElement).href)
      .filter((href) => href.startsWith('http') && !href.startsWith(origin));
  });
  expect(new Set(externalLinks.map((href) => new URL(href).host))).toEqual(
    new Set(['nest.yomiplush.dev']),
  );
  expect(externalLinks).toHaveLength(2);
  await expect(page.locator('a[href="https://nest.yomiplush.dev/twemoji/1f440.svg"]')).toHaveCount(1);
  await expect(page.locator('a[href^="https://nest.yomiplush.dev/tags/"]')).toHaveText('#2027年の目標');
  expect(await page.locator('iframe').count()).toBe(0);
  const externalResources = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((url) => !url.startsWith(location.origin)),
  );
  expect(externalResources).toEqual([]);

  await page.goto('/ja/admin/');
  await expect(page.locator('.diary p')).toHaveCount(3);
  const diaryLines = await page.locator('.diary p').allInnerTexts();
  const adminUpdates = await page.locator('.update-list').innerText();
  for (const line of diaryLines) {
    expect(homeUpdates, line).not.toContain(line);
    expect(adminUpdates, line).not.toContain(line);
  }
});

test('robots and sitemap advertise the built site without advertising 404 pages', async ({ page, request }) => {
  await page.goto('/ja/home/');
  const origin = new URL(page.url()).origin;
  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain(`Sitemap: ${origin}/sitemap.xml`);

  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();
  expect(xml).toContain(`${origin}/ja/home/`);
  expect(xml).toContain(`${origin}/ja/kiriban/`);
  expect(xml).toContain(`${origin}/ja/omikuji/`);
  expect(xml).not.toContain('404');
});
