import { devices, expect, test } from '@playwright/test';
import { resetVisits, waitForCounter } from './helpers';

const MAIN_PAGES = [
  '/ja/',
  '/ja/home/',
  '/ja/trap/',
  '/ja/exit/',
  '/ja/attic/',
  '/ja/tea/',
  '/ja/kiriban/',
  '/ja/omikuji/',
  '/ja/works/',
  '/ja/banners/',
  '/ja/ring/',
  '/ja/admin/',
  '/languages/',
  '/ja/ring/unknown-site/next/',
];

async function horizontalOverflow(page: import('@playwright/test').Page): Promise<{ scrollWidth: number; innerWidth: number }> {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
}

test('the headquarters reflows without sideways scrolling at 320, 390, 768, and 1440 CSS px', async ({ page }) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/ja/home/');
    await expect(page.locator('h1')).toBeVisible();
    await page.waitForLoadState('load');
    const { scrollWidth, innerWidth } = await horizontalOverflow(page);
    expect(scrollWidth, `${width}px`).toBeLessThanOrEqual(innerWidth + 1);
  }
});

test('every page stays inside a 320px viewport, including when RTL is forced, and ASCII art stays left-to-right', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const path of MAIN_PAGES) {
    await page.goto(path);
    await page.waitForLoadState('load');
    const { scrollWidth, innerWidth } = await horizontalOverflow(page);
    expect(scrollWidth, `${path} at 320px`).toBeLessThanOrEqual(innerWidth + 1);

    const pres = page.locator('pre[data-aa]');
    const count = await pres.count();
    for (let index = 0; index < count; index += 1) {
      await expect(pres.nth(index)).toHaveAttribute('dir', 'ltr');
    }
    await expect(page.locator('img:not([alt])'), `${path} images need alt`).toHaveCount(0);

    await page.evaluate(() => {
      document.documentElement.dir = 'rtl';
    });
    await page.waitForTimeout(50);
    const rtl = await horizontalOverflow(page);
    expect(rtl.scrollWidth, `${path} with dir=rtl at 320px`).toBeLessThanOrEqual(rtl.innerWidth + 1);
    for (let index = 0; index < count; index += 1) {
      await expect(pres.nth(index)).toHaveAttribute('dir', 'ltr');
    }
    await page.goto('about:blank');
  }
});

test('all six ASCII-art poses have a generated SVG asset, including the celebration pose in the narrow layout', async ({ page, request }) => {
  for (const pose of ['leader', 'welcome', 'kiriban', 'nap', 'simple', 'jobCenter']) {
    const response = await request.get(`/assets/aa/${pose}.svg`);
    expect(response.status(), pose).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');
    const body = await response.text();
    expect(body).toContain('<svg');
    expect(body).toContain('</svg>');
  }

  resetVisits(776);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/ja/');
  await waitForCounter(page, '000777');
  await expect(page.locator('[data-counter-celebrate]')).toBeVisible();
  const celebrate = page.locator('[data-counter-celebrate]');
  await expect(celebrate.locator('pre[data-aa]')).toHaveAttribute('dir', 'ltr');
  const { scrollWidth, innerWidth } = await horizontalOverflow(page);
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth + 1);
}, );

test('animation stops within four seconds, and reduced motion removes it', async ({ browser, page }) => {
  await page.goto('/ja/');
  const star = await page.locator('.shooting-star').evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      display: style.display,
      duration: style.animationDuration,
      iterations: style.animationIterationCount,
      delay: style.animationDelay,
    };
  });
  expect(star.display).not.toBe('none');
  expect(star.iterations).toBe('1');
  expect(Number.parseFloat(star.duration) + Number.parseFloat(star.delay)).toBeLessThan(4.1);
  const eyes = await page.locator('.blink-cat .cat-eyes').first().evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      name: style.animationName,
      duration: style.animationDuration,
      iterations: style.animationIterationCount,
    };
  });
  expect(eyes.name).not.toBe('none');
  expect(Number.parseFloat(eyes.duration) * Number.parseFloat(eyes.iterations)).toBeLessThanOrEqual(4);

  const reduced = await browser.newContext({ locale: 'ja-JP', reducedMotion: 'reduce' });
  const reducedPage = await reduced.newPage();
  try {
    await reducedPage.goto('/ja/');
    await expect(reducedPage.locator('.shooting-star')).toBeHidden();
    const reducedName = await reducedPage
      .locator('.blink-cat .cat-eyes')
      .first()
      .evaluate((node) => getComputedStyle(node).animationName);
    expect(reducedName).toBe('none');
  } finally {
    await reduced.close();
  }
});

test('Tab reveals the skip link and it moves focus into the main content', async ({ page }) => {
  await page.goto('/ja/home/');
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    return { tag: active?.tagName, href: active?.getAttribute('href'), className: active?.className };
  });
  expect(focused.className).toContain('skip-link');
  expect(focused.href).toBe('#main');
  await expect(page.locator('.skip-link')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('main');
});

test('all hidden rooms can be reached and left by touch on a phone-sized viewport', async ({ browser }) => {
  resetVisits(775);
  const context = await browser.newContext({ ...devices['Pixel 7'], locale: 'ja-JP' });
  const page = await context.newPage();
  try {
    await page.goto('/ja/');
    await waitForCounter(page, '000776');
    await expect
      .poll(async () => (await page.evaluate(() => document.documentElement.scrollWidth)) <= (await page.evaluate(() => window.innerWidth)) + 1)
      .toBe(true);

    await page.locator('.aa-link[href="/ja/attic/"]').first().tap();
    await expect(page).toHaveURL(/\/ja\/attic\/$/);
    await expect(page.locator('h1')).toHaveText('堕天使の屋根裏');
    await page.locator('nav.return-links a').first().tap();
    await expect(page).toHaveURL(/\/ja\/$/);

    await page.locator('.aa-link[href="/ja/tea/"]').first().tap();
    await expect(page).toHaveURL(/\/ja\/tea\/$/);
    await page.locator('nav.return-links a').first().tap();
    await expect(page).toHaveURL(/\/ja\/$/);

    await waitForCounter(page, '000776');
    await page.locator('.counter__number-link').tap();
    await expect(page).toHaveURL(/\/ja\/kiriban\/$/);
    await expect(page.locator('h1')).toHaveText('キリ番記念館');
    await page.locator('nav.return-links a').first().tap();
    await expect(page).toHaveURL(/\/ja\/$/);

    await page.locator('.mascot-links a[href="/ja/works/"]').tap();
    await expect(page).toHaveURL(/\/ja\/works\/$/);
    await page.locator('nav.return-links a').first().tap();
    await expect(page).toHaveURL(/\/ja\/$/);
  } finally {
    await context.close();
  }
});

test('with JavaScript disabled, the rules and content remain readable, controls that need JS are hidden, and the counter naps', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ja-JP', javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    await page.goto('/ja/home/');
    await expect(page.locator('h1')).toHaveText('みんにゃが無職ににゃりますように');
    await expect(page.locator('.home-hero__welcome')).toContainText('ようこそ');
    await expect(page.locator('#about')).toBeVisible();
    await expect(page.locator('#rules .rule-list li')).toHaveCount(3);
    await expect(page.locator('[data-card-sample]')).toBeVisible();
    await expect(page.locator('[data-card-issue]')).toBeHidden();
    await expect(page.locator('[data-counter-sleeping]')).toBeVisible();
    await expect(page.locator('[data-counter-line]')).toBeHidden();
    await expect(page.locator('noscript a[href="/languages/"]')).toBeVisible();
    await expect(page.locator('a[href="/ja/admin/"]').first()).toBeVisible();
    await expect(page.getByText('本文へスキップ')).toBeAttached();

    await page.goto('/ja/');
    await expect(page.locator('.aa-link[href="/ja/attic/"]').first()).toBeVisible();
    await expect(page.locator('.aa-link[href="/ja/tea/"]').first()).toBeVisible();
    await expect(page.locator('.mascot-links a[href="/ja/works/"]')).toBeVisible();
    await expect(page.locator('[data-counter-sleeping]')).toBeVisible();

    await page.goto('/ja/attic/');
    await expect(page.locator('h1')).toHaveText('堕天使の屋根裏');
    await expect(page.locator('img.banner-img')).toBeVisible();
    await expect(page.locator('a[download="attic-200x40.png"]')).toBeVisible();
    await page.locator('nav.return-links a').first().click();
    await expect(page).toHaveURL(/\/ja\/$/);
  } finally {
    await context.close();
  }
});
