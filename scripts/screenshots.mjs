#!/usr/bin/env node
/**
 * Capture the mobile presentation for every published locale and export all
 * twenty-four membership-card variants. The script owns its own server and a
 * throw-away preview database; stop any development server on the port first.
 *
 * The screenshot database is seeded with the design's preview values
 * (775 visits; cheer counts 12/7/5). Production must start at zero.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.join(ROOT, 'docs', 'screenshots');
const MOBILE_DIR = path.join(OUTPUT, 'mobile');
const CARDS_DIR = path.join(OUTPUT, 'cards');
const PORT = Number(process.env.SCREENSHOT_PORT ?? '4321');
const BASE = `http://127.0.0.1:${PORT}`;
const DB_REL = 'var/screenshots.db';
const DB_PATH = path.join(ROOT, DB_REL);
const VIEWPORT = { width: 390, height: 844 };
const DPR = 2;

const LOCALES = [
  { tag: 'ja', intl: 'ja-JP' },
  { tag: 'en', intl: 'en-US' },
  { tag: 'ko', intl: 'ko-KR' },
  { tag: 'zh-Hans', intl: 'zh-CN' },
  { tag: 'es', intl: 'es-ES' },
  { tag: 'pt-BR', intl: 'pt-BR' },
];

const PAGES = [
  { name: 'entrance', suffix: '/', fullPage: true },
  { name: 'home', suffix: '/home/', fullPage: true },
  { name: 'trap', suffix: '/trap/', fullPage: false },
  { name: 'exit', suffix: '/exit/', fullPage: false },
  { name: 'attic', suffix: '/attic/', fullPage: false },
  { name: 'tea', suffix: '/tea/', fullPage: false },
  { name: 'kiriban', suffix: '/kiriban/', fullPage: false },
  { name: 'works', suffix: '/works/', fullPage: false },
  { name: 'banners', suffix: '/banners/', fullPage: false },
  { name: 'ring', suffix: '/ring/', fullPage: false },
  { name: 'admin', suffix: '/admin/', fullPage: false },
];

const ROLES = ['nap', 'tea', 'cheer', 'watch'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fail(message) {
  throw new Error(message);
}

async function seedPreviewDatabase() {
  await mkdir(path.dirname(DB_PATH), { recursive: true });
  for (const suffix of ['', '-wal', '-shm']) {
    await rm(`${DB_PATH}${suffix}`, { force: true });
  }
  const seed = spawnSync(
    process.execPath,
    ['--import', 'tsx', 'server/scripts/seed.ts', '--db', DB_REL, '--visits', '775'],
    { cwd: ROOT, encoding: 'utf8', env: { ...process.env, DB_PATH: DB_REL } },
  );
  if (seed.status !== 0) {
    fail(`could not seed ${DB_REL}:\n${seed.stderr ?? seed.stdout ?? ''}`);
  }
  // Preview data mirroring the design document's example counts.
  const db = new DatabaseSync(DB_PATH);
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    db.prepare(
      "UPDATE cheers SET n = CASE kind WHEN 'rest' THEN 12 WHEN 'tea' THEN 7 WHEN 'here' THEN 5 END",
    ).run();
    db.prepare('DELETE FROM receipts').run();
  } finally {
    db.close();
  }
}

/** Reset the preview visit total so every locale starts from the same 776. */
function resetPreviewVisits(total = 775) {
  const db = new DatabaseSync(DB_PATH);
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    db.exec('BEGIN IMMEDIATE');
    db.prepare('UPDATE visits_total SET n = ? WHERE id = 1').run(total);
    db.prepare('DELETE FROM visit_receipts').run();
    db.exec('COMMIT');
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw error;
  } finally {
    db.close();
  }
}

async function startServer() {
  if (!existsSync(path.join(ROOT, 'dist', 'index.html'))) {
    fail('dist/index.html is missing. Run "npm run build:e2e" first (npm run screenshots does this automatically).');
  }
  const logs = [];
  const server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PUBLIC_SITE_URL: BASE,
      PUBLIC_CHEERS_ENABLED: 'true',
      API_ENABLED: 'true',
      DB_PATH: DB_REL,
      PORT: String(PORT),
      HOST: '127.0.0.1',
      RATE_LIMIT_MAX: '1000',
      TRUST_PROXY: 'false',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.setEncoding('utf8');
  server.stderr.setEncoding('utf8');
  server.stdout.on('data', (chunk) => logs.push(chunk));
  server.stderr.on('data', (chunk) => logs.push(chunk));

  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (server.exitCode !== null) {
      fail(`the screenshot server exited (${server.exitCode}):\n${logs.join('')}`);
    }
    try {
      const response = await fetch(`${BASE}/`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return { server, logs };
    } catch {
      // not ready yet
    }
    await sleep(100);
  }
  server.kill('SIGTERM');
  fail(`the screenshot server did not become ready on ${BASE}:\n${logs.join('')}`);
}

async function stopServer(server) {
  if (!server) return;
  server.kill('SIGTERM');
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (server.exitCode !== null) return;
    await sleep(100);
  }
  server.kill('SIGKILL');
}

async function settlePage(page) {
  await page.evaluate(async () => {
    for (const image of document.querySelectorAll('img[loading="lazy"]')) {
      image.loading = 'eager';
    }
    if (document.fonts?.ready) await document.fonts.ready;
    await Promise.all(
      [...document.images].map((image) =>
        image.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              image.addEventListener('load', resolve, { once: true });
              image.addEventListener('error', resolve, { once: true });
            }),
      ),
    );
  });
  if (await page.locator('[data-counter-number]').count()) {
    await page.waitForFunction(
      () => {
        const element = document.querySelector('[data-counter-number]');
        return Boolean(element && /\d/.test(element.textContent ?? ''));
      },
      null,
      { timeout: 15_000 },
    );
  }
  const send = page.locator('[data-cheers-send]');
  if (await send.count()) {
    await page.waitForFunction(
      () => {
        const button = document.querySelector('[data-cheers-send]');
        return Boolean(button && !button.disabled);
      },
      null,
      { timeout: 15_000 },
    );
  }
  await page.waitForTimeout(160);
}

async function capture(page, url, file, fullPage) {
  await page.goto(url, { waitUntil: 'load' });
  await settlePage(page);
  await page.screenshot({
    path: file,
    fullPage,
    animations: 'disabled',
    caret: 'hide',
  });
  console.log(`captured ${path.relative(ROOT, file)}`);
}

async function captureLocalePages(browser) {
  for (const locale of LOCALES) {
    resetPreviewVisits(775);
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: DPR,
      isMobile: true,
      hasTouch: true,
      locale: locale.intl,
      timezoneId: 'Asia/Tokyo',
    });
    const page = await context.newPage();
    const directory = path.join(MOBILE_DIR, locale.tag);
    await mkdir(directory, { recursive: true });
    try {
      for (const entry of PAGES) {
        await capture(
          page,
          `${BASE}/${locale.tag}${entry.suffix}`,
          path.join(directory, `${entry.name}.png`),
          entry.fullPage,
        );
      }
    } finally {
      await context.close();
    }
  }

  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: DPR,
    isMobile: true,
    hasTouch: true,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
  });
  const page = await context.newPage();
  try {
    await capture(page, `${BASE}/languages/`, path.join(MOBILE_DIR, 'ja', 'languages.png'), false);
    await capture(
      page,
      `${BASE}/ja/ring/unknown-site/next/`,
      path.join(MOBILE_DIR, 'ja', '404.png'),
      false,
    );
  } finally {
    await context.close();
  }
}

async function captureCards(browser) {
  for (const locale of LOCALES) {
    resetPreviewVisits(775);
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: DPR,
      isMobile: true,
      hasTouch: true,
      locale: locale.intl,
      timezoneId: 'Asia/Tokyo',
    });
    const page = await context.newPage();
    const directory = path.join(CARDS_DIR, locale.tag);
    await mkdir(directory, { recursive: true });
    try {
      await page.goto(`${BASE}/${locale.tag}/home/`, { waitUntil: 'load' });
      await settlePage(page);
      for (const [index, role] of ROLES.entries()) {
        await page.locator(`[data-card-role-input][value="${role}"]`).check();
        if (index === 0) {
          await page.locator('[data-card-issue]').click();
        }
        await page.waitForFunction(
          (roleId) => {
            const image = document.querySelector('[data-card-image]');
            const save = document.querySelector('[data-card-save]');
            return Boolean(
              image instanceof HTMLImageElement &&
                !image.hidden &&
                image.naturalWidth === 1200 &&
                image.naturalHeight === 630 &&
                save &&
                (save.getAttribute('download') ?? '').includes(`-${roleId}-`),
            );
          },
          role,
          { timeout: 20_000 },
        );
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          page.locator('[data-card-save]').click(),
        ]);
        const target = path.join(directory, `${role}.png`);
        await download.saveAs(target);
        console.log(`issued ${path.relative(ROOT, target)}`);
      }
    } finally {
      await context.close();
    }
  }
}

async function makeOverviewHome() {
  const gap = 16;
  const tileWidth = 300;
  const cellHeight = Math.round((tileWidth * VIEWPORT.height) / VIEWPORT.width);
  const tiles = [];
  for (const [index, locale] of LOCALES.entries()) {
    const file = path.join(MOBILE_DIR, locale.tag, 'home.png');
    const meta = await sharp(file).metadata();
    const cropHeight = Math.min(meta.height ?? VIEWPORT.height * DPR, VIEWPORT.height * DPR);
    const tile = await sharp(file)
      .extract({ left: 0, top: 0, width: meta.width, height: cropHeight })
      .resize({ width: tileWidth })
      .png()
      .toBuffer();
    const column = index % 3;
    const row = Math.floor(index / 3);
    tiles.push({
      input: tile,
      left: gap + column * (tileWidth + gap),
      top: gap + row * (cellHeight + gap),
    });
  }
  const width = gap + 3 * (tileWidth + gap);
  const height = gap + 2 * (cellHeight + gap);
  const target = path.join(OUTPUT, 'overview-home.png');
  await sharp({
    create: { width, height, channels: 4, background: '#000033' },
  })
    .composite(tiles)
    .png()
    .toFile(target);
  console.log(`contact sheet ${path.relative(ROOT, target)}`);
}

async function makeOverviewCards() {
  const gap = 12;
  const tileWidth = 480;
  const cellHeight = Math.round((tileWidth * 630) / 1200);
  const tiles = [];
  for (const [index, locale] of LOCALES.entries()) {
    const file = path.join(CARDS_DIR, locale.tag, 'nap.png');
    const tile = await sharp(file).resize({ width: tileWidth }).png().toBuffer();
    const column = index % 2;
    const row = Math.floor(index / 2);
    tiles.push({
      input: tile,
      left: gap + column * (tileWidth + gap),
      top: gap + row * (cellHeight + gap),
    });
  }
  const width = gap + 2 * (tileWidth + gap);
  const height = gap + 3 * (cellHeight + gap);
  const target = path.join(OUTPUT, 'overview-cards.png');
  await sharp({
    create: { width, height, channels: 4, background: '#10104a' },
  })
    .composite(tiles)
    .png()
    .toFile(target);
  console.log(`contact sheet ${path.relative(ROOT, target)}`);
}

async function makeOverviewCardsAll() {
  const gap = 10;
  const tileWidth = 290;
  const cellHeight = Math.round((tileWidth * 630) / 1200);
  const tiles = [];
  for (const [row, locale] of LOCALES.entries()) {
    for (const [column, role] of ROLES.entries()) {
      const file = path.join(CARDS_DIR, locale.tag, `${role}.png`);
      const tile = await sharp(file).resize({ width: tileWidth }).png().toBuffer();
      tiles.push({
        input: tile,
        left: gap + column * (tileWidth + gap),
        top: gap + row * (cellHeight + gap),
      });
    }
  }
  const width = gap + ROLES.length * (tileWidth + gap);
  const height = gap + LOCALES.length * (cellHeight + gap);
  const target = path.join(OUTPUT, 'overview-cards-all.png');
  await sharp({
    create: { width, height, channels: 4, background: '#000033' },
  })
    .composite(tiles)
    .png()
    .toFile(target);
  console.log(`contact sheet ${path.relative(ROOT, target)}`);
}

async function main() {
  await seedPreviewDatabase();
  const { server } = await startServer();
  let browser;
  try {
    browser = await chromium.launch();
    await rm(MOBILE_DIR, { recursive: true, force: true });
    await rm(CARDS_DIR, { recursive: true, force: true });
    await mkdir(MOBILE_DIR, { recursive: true });
    await mkdir(CARDS_DIR, { recursive: true });
    await captureLocalePages(browser);
    await captureCards(browser);
    await makeOverviewHome();
    await makeOverviewCards();
    await makeOverviewCardsAll();
    console.log(`done: ${LOCALES.length} locales, ${PAGES.length} pages each, ${LOCALES.length * ROLES.length} cards`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    await stopServer(server);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  if (error instanceof Error && error.stack) console.error(error.stack);
  process.exitCode = 1;
});
