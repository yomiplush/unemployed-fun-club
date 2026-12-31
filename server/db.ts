import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const CHEER_KINDS = ['rest', 'tea', 'here'] as const;
export type CheerKind = (typeof CHEER_KINDS)[number];

export const RECEIPT_TTL_MS = 48 * 60 * 60 * 1000;

export interface CheerCounts {
  counts: Record<CheerKind, number>;
  total: number;
}

export type CheerResult =
  | { conflict: false; counts: CheerCounts }
  | { conflict: true };

export class AppDb {
  readonly raw: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.raw = new DatabaseSync(dbPath);
    this.raw.exec('PRAGMA journal_mode = WAL');
    this.raw.exec('PRAGMA busy_timeout = 5000');
    this.raw.exec('PRAGMA foreign_keys = ON');
    this.init();
  }

  private init() {
    this.raw.exec(`
      CREATE TABLE IF NOT EXISTS visits_total (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        n INTEGER NOT NULL DEFAULT 0 CHECK (n >= 0)
      );
      INSERT OR IGNORE INTO visits_total (id, n) VALUES (1, 0);

      CREATE TABLE IF NOT EXISTS visit_receipts (
        visit_id TEXT PRIMARY KEY,
        number INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS visit_receipts_created_at ON visit_receipts (created_at);

      CREATE TABLE IF NOT EXISTS cheers (
        kind TEXT PRIMARY KEY CHECK (kind IN ('rest', 'tea', 'here')),
        n INTEGER NOT NULL DEFAULT 0 CHECK (n >= 0)
      );
      INSERT OR IGNORE INTO cheers (kind, n) VALUES ('rest', 0), ('tea', 0), ('here', 0);

      CREATE TABLE IF NOT EXISTS receipts (
        event_id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('rest', 'tea', 'here')),
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS receipts_created_at ON receipts (created_at);
    `);
    // WAL is persistent, but make sure every connection uses the same mode.
    this.raw.exec('PRAGMA journal_mode = WAL');
  }

  close() {
    this.raw.close();
  }

  private transaction<T>(fn: () => T): T {
    this.raw.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.raw.exec('COMMIT');
      return result;
    } catch (error) {
      try {
        this.raw.exec('ROLLBACK');
      } catch {
        // ignore rollback failures
      }
      throw error;
    }
  }

  /** Remove receipts older than 48 hours (large writes only, never on GET). */
  cleanup(now: number = Date.now()) {
    const cutoff = now - RECEIPT_TTL_MS;
    this.raw.prepare('DELETE FROM visit_receipts WHERE created_at < ?').run(cutoff);
    this.raw.prepare('DELETE FROM receipts WHERE created_at < ?').run(cutoff);
  }

  getVisitTotal(): number {
    const row = this.raw.prepare('SELECT n FROM visits_total WHERE id = 1').get() as
      | { n: number }
      | undefined;
    return row?.n ?? 0;
  }

  /** Count one tab visit. An existing visit ID returns the same number without incrementing. */
  postVisit(visitId: string, now: number = Date.now()): number {
    return this.transaction(() => {
      this.cleanup(now);
      const existing = this.raw
        .prepare('SELECT number FROM visit_receipts WHERE visit_id = ?')
        .get(visitId) as { number: number } | undefined;
      if (existing) return existing.number;

      const number = this.getVisitTotal() + 1;
      this.raw.prepare('UPDATE visits_total SET n = ? WHERE id = 1').run(number);
      this.raw
        .prepare('INSERT INTO visit_receipts (visit_id, number, created_at) VALUES (?, ?, ?)')
        .run(visitId, number, now);
      return number;
    });
  }

  private readCheers(): CheerCounts {
    const rows = this.raw.prepare('SELECT kind, n FROM cheers').all() as Array<{
      kind: string;
      n: number;
    }>;
    const counts: Record<CheerKind, number> = { rest: 0, tea: 0, here: 0 };
    for (const row of rows) {
      if ((CHEER_KINDS as readonly string[]).includes(row.kind)) {
        counts[row.kind as CheerKind] = row.n;
      }
    }
    const total = counts.rest + counts.tea + counts.here;
    return { counts, total };
  }

  getCheers(): CheerCounts {
    return this.readCheers();
  }

  /**
   * Add one cheer. The same event ID with the same kind is a no-op returning
   * the current counts; the same event ID with another kind is a conflict.
   */
  postCheer(eventId: string, kind: CheerKind, now: number = Date.now()): CheerResult {
    return this.transaction(() => {
      this.cleanup(now);
      const existing = this.raw
        .prepare('SELECT kind FROM receipts WHERE event_id = ?')
        .get(eventId) as { kind: string } | undefined;
      if (existing) {
        if (existing.kind !== kind) return { conflict: true };
        return { conflict: false, counts: this.readCheers() };
      }

      this.raw
        .prepare('INSERT INTO receipts (event_id, kind, created_at) VALUES (?, ?, ?)')
        .run(eventId, kind, now);
      this.raw
        .prepare(
          'INSERT INTO cheers (kind, n) VALUES (?, 1) ON CONFLICT(kind) DO UPDATE SET n = n + 1',
        )
        .run(kind);
      return { conflict: false, counts: this.readCheers() };
    });
  }

  /** Development/preview helper: set the visit total and clear receipts. */
  seedVisits(total: number) {
    if (!Number.isSafeInteger(total) || total < 0) {
      throw new Error('visits must be a non-negative safe integer');
    }
    this.transaction(() => {
      this.raw.prepare('UPDATE visits_total SET n = ? WHERE id = 1').run(total);
      this.raw.prepare('DELETE FROM visit_receipts').run();
    });
  }

  /** Testing/development helper. */
  resetCheers() {
    this.transaction(() => {
      this.raw.prepare('DELETE FROM receipts').run();
      this.raw.prepare("UPDATE cheers SET n = 0").run();
    });
  }

  integrityCheck(): string {
    const row = this.raw.prepare('PRAGMA integrity_check').get() as { integrity_check?: string } | undefined;
    return row?.integrity_check ?? 'unknown';
  }
}
