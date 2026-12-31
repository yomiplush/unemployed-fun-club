import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';

const dbPath = path.resolve(process.cwd(), process.env.E2E_DB_PATH ?? 'var/e2e.db');

function withDb<T>(run: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    return run(db);
  } finally {
    db.close();
  }
}

/** Reset the visit total and forget all visit receipts. */
export function resetVisits(total = 775): void {
  withDb((db) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE visits_total SET n = ? WHERE id = 1').run(total);
      db.prepare('DELETE FROM visit_receipts').run();
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
}

/** Reset all cheer counts and retire pending cheer receipts. */
export function resetCheers(): void {
  withDb((db) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM receipts').run();
      db.prepare('UPDATE cheers SET n = 0').run();
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
}

/** Test helper: set cheer totals directly (for number formatting tests). */
export function setCheers(counts: { rest: number; tea: number; here: number }): void {
  withDb((db) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const statement = db.prepare('UPDATE cheers SET n = ? WHERE kind = ?');
      statement.run(counts.rest, 'rest');
      statement.run(counts.tea, 'tea');
      statement.run(counts.here, 'here');
      db.prepare('DELETE FROM receipts').run();
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
}

export function readState(): { visits: number; cheers: { rest: number; tea: number; here: number } } {
  return withDb((db) => {
    const visitRow = db.prepare('SELECT n FROM visits_total WHERE id = 1').get() as { n: number } | undefined;
    const cheers = db.prepare('SELECT kind, n FROM cheers').all() as Array<{ kind: string; n: number }>;
    return {
      visits: visitRow?.n ?? 0,
      cheers: {
        rest: cheers.find((row) => row.kind === 'rest')?.n ?? 0,
        tea: cheers.find((row) => row.kind === 'tea')?.n ?? 0,
        here: cheers.find((row) => row.kind === 'here')?.n ?? 0,
      },
    };
  });
}

export function uuid(n: string | number): string {
  const suffix = String(n).replace(/[^0-9a-f]/gi, '').padStart(12, '0').slice(-12);
  return `00000000-0000-4000-8000-${suffix}`;
}

export async function readConfig<T = Record<string, unknown>>(page: Page, selector: string): Promise<T> {
  const raw = await page.locator(selector).first().getAttribute('data-config');
  expect(raw, `${selector} has data-config`).toBeTruthy();
  return JSON.parse(raw as string) as T;
}

export async function configLabels(page: Page, selector: string): Promise<Record<string, string>> {
  return (await readConfig<{ labels: Record<string, string> }>(page, selector)).labels;
}

export async function waitForCounter(page: Page, number: string): Promise<void> {
  await expect(page.locator('[data-counter-number]')).toHaveText(number);
}

/** Select a published language via the language picker and wait for navigation. */
export async function switchLanguage(page: Page, tag: string, urlPattern: string | RegExp): Promise<void> {
  await page.locator('[data-lang-open]').click();
  await expect(page.locator('[data-lang-popup]')).toBeVisible();
  await page.locator('[data-lang-search]').fill(tag);
  const option = page.locator(`[data-lang-list] [role="option"][data-tag="${tag}"]`);
  await expect(option).toBeVisible();
  await option.click();
  await expect(page).toHaveURL(urlPattern);
}

export async function openPickerAndSearch(page: Page, query: string): Promise<void> {
  await page.locator('[data-lang-open]').click();
  await expect(page.locator('[data-lang-popup]')).toBeVisible();
  await page.locator('[data-lang-search]').fill(query);
  await expect(page.locator(`[data-lang-list] [role="option"]`).first()).toBeVisible();
}

export function storageSnapshotScript(): string {
  return `JSON.stringify({
    local: Object.fromEntries(Object.keys(localStorage).sort().map((key) => [key, localStorage.getItem(key)])),
    session: Object.fromEntries(Object.keys(sessionStorage).sort().map((key) => [key, sessionStorage.getItem(key)])),
  })`;
}
