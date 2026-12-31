import { expect, test } from '@playwright/test';
import { readState, resetVisits, waitForCounter } from './helpers';

test.beforeEach(() => {
  resetVisits(775);
});

test('the Japanese entrance exposes its playful path and the source comment exactly once', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('h1')).toContainText('無職応援団');
  await expect(page.locator('.enter-button')).toHaveAttribute('href', '/ja/trap/');
  await expect(page.locator('.exit-button')).toHaveAttribute('href', '/ja/exit/');
  await expect(page.locator('.aa-link[href="/ja/attic/"]').first()).toBeVisible();
  await expect(page.locator('.aa-link[href="/ja/tea/"]').first()).toBeVisible();
  await expect(page.locator('.mascot-links a[href="/ja/works/"]')).toBeVisible();
  await expect(page.locator('.footer-halo')).toHaveAttribute('href', '/ja/attic/');
  await waitForCounter(page, '000776');
  await expect(page.locator('.counter__number-link')).toHaveAttribute('href', '/ja/kiriban/');
  await expect(page.locator('.copyright a')).toHaveAttribute('href', '/ja/home/');

  await page.locator('#hints summary').click();
  await expect(page.locator('#hints p')).toContainText('著作権のあたり');

  const html = await page.content();
  const occurrences = html.split('ソースを見るとはなかなかやるにゃ').length - 1;
  expect(occurrences).toBe(1);
  expect(html).toContain('ヒント　猫の頭の輪っかはひとつ。ページの下にも、もうひとつ。');
});

test('ENTER -> job centre -> hint -> © -> HQ keeps the same visit number and does not trap history', async ({ page }) => {
  await page.goto('/ja/');
  await waitForCounter(page, '000776');

  await page.locator('.enter-button').click();
  await expect(page).toHaveURL(/\/ja\/trap\/$/);
  await expect(page.locator('h1')).toHaveText('猫の職業安定所');
  await expect(page.getByText('履歴書を持ってきたか？')).toBeVisible();
  await expect(page.getByText('残念！ ここは猫の職業安定所です。')).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.locator('form')).toHaveCount(0);

  await page.getByRole('link', { name: '履歴書を破り捨てて戻る' }).click();
  await expect(page).toHaveURL(/\/ja\/#hints$/);
  await waitForCounter(page, '000776');
  await expect(page.locator('#hints p')).toContainText('著作権のあたり');

  await page.locator('.copyright a').click();
  await expect(page).toHaveURL(/\/ja\/home\/$/);
  await waitForCounter(page, '000776');
  expect(readState().visits).toBe(776);

  // Returning through history must not bounce back into the joke flow.
  await page.goBack();
  await expect(page).not.toHaveURL(/\/ja\/home\/$/);
  await expect(page).toHaveURL(/\/ja\/(?:trap\/)?(?:#hints)?$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/ja\/trap\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/ja\/$/);
});

test('direct HQ link lands on the same club room and EXIT is a normal page', async ({ page }) => {
  await page.goto('/ja/home/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('h1')).toHaveText('みんにゃが無職ににゃりますように');
  await expect(page.locator('.home-hero__welcome')).toContainText('ようこそ');
  await expect(page.locator('.menu li')).toHaveCount(6);
  await expect(page.locator('.menu a[href="#about"]')).toBeVisible();
  await expect(page.locator('.menu a[href="#join"]')).toBeVisible();
  await expect(page.locator('.menu a[href="#cheers"]')).toBeVisible();
  await expect(page.locator('.menu a[href="/ja/banners/"]')).toBeVisible();
  await expect(page.locator('.menu a[href="/ja/ring/"]')).toBeVisible();
  await expect(page.locator('.menu a[href="/ja/admin/"]')).toBeVisible();
  await expect(page.locator('.footer-links a[href="/ja/banners/"]')).toBeVisible();
  await expect(page.locator('.footer-links a[href="/ja/ring/"]')).toBeVisible();

  await page.goto('/ja/');
  await page.locator('.exit-button').click();
  await expect(page).toHaveURL(/\/ja\/exit\/$/);
  await expect(page.locator('h1')).toHaveText('おつかれさまでした');
  await expect(page.getByText('逃がさないにゃ……と言いたいところですが、おつかれさまでした。')).toBeVisible();
  expect(await page.evaluate(() => window.onbeforeunload)).toBeNull();

  await page.goBack();
  await expect(page).toHaveURL(/\/ja\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/ja\/exit\/$/);
});

test('hidden rooms are public, link back, and the refill steam appears once per press', async ({ page }) => {
  await page.goto('/ja/');
  await waitForCounter(page, '000776');

  await page.locator('.footer-halo').click();
  await expect(page).toHaveURL(/\/ja\/attic\/$/);
  await expect(page.locator('h1')).toHaveText('堕天使の屋根裏');
  await expect(page.getByText('ここを見つける集中力、履歴書に書いていいにゃ')).toBeVisible();
  const banner = page.locator('img.banner-img');
  await expect(banner).toHaveAttribute('src', '/banners/v1/ja/attic-200x40.png');
  await expect(banner).toHaveAttribute('alt', '堕天使の屋根裏 限定の金色バナー');
  await expect(page.locator('a[download="attic-200x40.png"]')).toBeVisible();
  const bannerResponse = await page.request.get('/banners/v1/ja/attic-200x40.png');
  expect(bannerResponse.status()).toBe(200);
  expect(bannerResponse.headers()['content-type']).toContain('image/png');
  expect((await bannerResponse.body()).byteLength).toBeGreaterThan(1000);
  const [bannerDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('a[download="attic-200x40.png"]').click(),
  ]);
  expect(bannerDownload.suggestedFilename()).toBe('attic-200x40.png');

  await expect(page.locator('nav.return-links a')).toHaveCount(2);
  await page.locator('nav.return-links a').first().click();
  await expect(page).toHaveURL(/\/ja\/$/);

  await page.locator('.aa-link[href="/ja/tea/"]').first().click();
  await expect(page).toHaveURL(/\/ja\/tea\/$/);
  await expect(page.getByText('お茶が冷めるまでは、何もしなくていいにゃ。')).toBeVisible();
  const steam = page.locator('.tea-steam');
  await expect(steam).not.toHaveClass(/is-visible/);
  const refill = page.locator('[data-tea-refill]');
  await refill.click();
  await expect(steam).toHaveClass(/is-visible/);
  await expect(refill).toBeDisabled();
  await expect(page.locator('[data-tea-status]')).toHaveText('湯気が立ったにゃ。');
  await expect(refill).toBeEnabled({ timeout: 6_000 });
  await expect(steam).not.toHaveClass(/is-visible/);

  await page.locator('nav.return-links a').first().click();
  await expect(page).toHaveURL(/\/ja\/$/);
  await page.locator('.mascot-links a[href="/ja/works/"]').click();
  await expect(page).toHaveURL(/\/ja\/works\/$/);
  await expect(page.locator('h1')).toHaveText('工事中');
  await expect(page.getByText('完成予定日　明日')).toBeVisible();
  await expect(page.getByText('残りの１％は明日の自分に任せました')).toBeVisible();
  await expect(page.locator('[role="progressbar"]')).toHaveAttribute('aria-valuenow', '99');
  await expect(page.locator('nav.return-links a')).toHaveCount(2);
});

test('the fake authentication gimmick works in all four states without network or storage writes', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) requests.push(request.url());
  });
  await page.goto('/ja/admin/');
  await expect(page.locator('h1')).toBeVisible();
  const before = await page.evaluate(`
    JSON.stringify({
      local: Object.fromEntries(Object.keys(localStorage).sort().map((key) => [key, localStorage.getItem(key)])),
      session: Object.fromEntries(Object.keys(sessionStorage).sort().map((key) => [key, sessionStorage.getItem(key)])),
    })
  `);
  const checks = page.locator('[data-auth-check]');
  const button = page.locator('[data-auth-button]');

  for (const [first, second] of [
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ]) {
    await checks.nth(0).setChecked(first);
    await checks.nth(1).setChecked(second);
    await button.click();
    await expect(page.locator('[data-auth-result]')).toBeVisible();
    await expect(page.locator('[data-auth-result]')).toContainText('審査員が寝ているため、全員合格です。');
    await expect(page.locator('[data-auth-result] [data-aa]')).toBeVisible();
  }
  await page.waitForTimeout(250);
  const after = await page.evaluate(`
    JSON.stringify({
      local: Object.fromEntries(Object.keys(localStorage).sort().map((key) => [key, localStorage.getItem(key)])),
      session: Object.fromEntries(Object.keys(sessionStorage).sort().map((key) => [key, sessionStorage.getItem(key)])),
    })
  `);
  expect(after).toBe(before);
  expect(requests).toEqual([]);
});
