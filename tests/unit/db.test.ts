import { describe, expect, it } from 'vitest';
import { AppDb } from '../../server/db';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('visit counter database', () => {
  it('numbers visits sequentially and is idempotent per visit ID', () => {
    const db = new AppDb(':memory:');
    try {
      db.seedVisits(775);
      expect(db.getVisitTotal()).toBe(775);
      expect(db.postVisit(id(1))).toBe(776);
      expect(db.postVisit(id(1))).toBe(776);
      expect(db.getVisitTotal()).toBe(776);
      expect(db.postVisit(id(2))).toBe(777);
      expect(db.getVisitTotal()).toBe(777);
      expect(db.postVisit(id(1))).toBe(776);
      expect(db.getVisitTotal()).toBe(777);
    } finally {
      db.close();
    }
  });

  it('counts ten different visit IDs ten times', () => {
    const db = new AppDb(':memory:');
    try {
      db.seedVisits(100);
      for (let index = 0; index < 10; index += 1) {
        expect(db.postVisit(id(index + 1))).toBe(101 + index);
      }
      expect(db.getVisitTotal()).toBe(110);
    } finally {
      db.close();
    }
  });

  it('seedVisits rejects invalid values and clears receipts', () => {
    const db = new AppDb(':memory:');
    try {
      expect(() => db.seedVisits(-1)).toThrow();
      expect(() => db.seedVisits(1.5)).toThrow();
      expect(() => db.seedVisits(Number.MAX_SAFE_INTEGER + 1)).toThrow();
      db.postVisit(id(1));
      db.seedVisits(775);
      expect(db.getVisitTotal()).toBe(775);
      expect(db.postVisit(id(1))).toBe(776);
    } finally {
      db.close();
    }
  });
});

describe('cheer database', () => {
  it('increments per kind but is idempotent per event ID', () => {
    const db = new AppDb(':memory:');
    try {
      expect(db.getCheers()).toEqual({ counts: { rest: 0, tea: 0, here: 0 }, total: 0 });
      expect(db.postCheer(id(1), 'rest')).toEqual({
        conflict: false,
        counts: { counts: { rest: 1, tea: 0, here: 0 }, total: 1 },
      });
      expect(db.postCheer(id(1), 'rest')).toEqual({
        conflict: false,
        counts: { counts: { rest: 1, tea: 0, here: 0 }, total: 1 },
      });
      expect(db.postCheer(id(2), 'tea')).toEqual({
        conflict: false,
        counts: { counts: { rest: 1, tea: 1, here: 0 }, total: 2 },
      });
      expect(db.postCheer(id(3), 'here')).toEqual({
        conflict: false,
        counts: { counts: { rest: 1, tea: 1, here: 1 }, total: 3 },
      });
      expect(db.getCheers().total).toBe(3);
    } finally {
      db.close();
    }
  });

  it('rejects the same event ID with another kind without changing counts', () => {
    const db = new AppDb(':memory:');
    try {
      db.postCheer(id(1), 'rest');
      expect(db.postCheer(id(1), 'tea')).toEqual({ conflict: true });
      expect(db.getCheers()).toEqual({ counts: { rest: 1, tea: 0, here: 0 }, total: 1 });
      expect(db.postCheer(id(1), 'rest')).toEqual({
        conflict: false,
        counts: { counts: { rest: 1, tea: 0, here: 0 }, total: 1 },
      });
    } finally {
      db.close();
    }
  });

  it('resets cheers for previews', () => {
    const db = new AppDb(':memory:');
    try {
      db.postCheer(id(1), 'tea');
      db.resetCheers();
      expect(db.getCheers()).toEqual({ counts: { rest: 0, tea: 0, here: 0 }, total: 0 });
      // Receipts were cleared too, so the same event ID may count again.
      expect(db.postCheer(id(1), 'tea')).toEqual({
        conflict: false,
        counts: { counts: { rest: 0, tea: 1, here: 0 }, total: 1 },
      });
    } finally {
      db.close();
    }
  });
});

describe('receipt cleanup', () => {
  it('deletes receipts older than 48 hours only when writing', () => {
    const db = new AppDb(':memory:');
    try {
      db.seedVisits(10);
      const now = Date.now();
      const old = now - 49 * 60 * 60 * 1000;
      const edge = now - 47 * 60 * 60 * 1000;
      db.raw
        .prepare('INSERT INTO visit_receipts (visit_id, number, created_at) VALUES (?, ?, ?)')
        .run(id(900), 1, old);
      db.raw
        .prepare('INSERT INTO visit_receipts (visit_id, number, created_at) VALUES (?, ?, ?)')
        .run(id(901), 2, edge);
      db.raw
        .prepare('INSERT INTO receipts (event_id, kind, created_at) VALUES (?, ?, ?)')
        .run(id(902), 'tea', old);

      // Reads never clean up.
      expect(db.getVisitTotal()).toBe(10);
      expect(db.getCheers().total).toBe(0);
      const remaining = () =>
        (db.raw.prepare('SELECT COUNT(*) AS c FROM visit_receipts').get() as { c: number }).c;
      const remainingCheers = () =>
        (db.raw.prepare('SELECT COUNT(*) AS c FROM receipts').get() as { c: number }).c;
      expect(remaining()).toBe(2);
      expect(remainingCheers()).toBe(1);

      // A write cleans the expired receipts (both tables) but not the fresh one.
      db.postCheer(id(903), 'rest');
      expect(remaining()).toBe(1);
      expect(remainingCheers()).toBe(1);
      expect(
        db.raw.prepare('SELECT visit_id FROM visit_receipts').get() as { visit_id: string },
      ).toEqual({ visit_id: id(901) });
    } finally {
      db.close();
    }
  });

  it('passes SQLite integrity_check', () => {
    const db = new AppDb(':memory:');
    try {
      db.seedVisits(775);
      db.postVisit(id(1));
      db.postCheer(id(2), 'here');
      expect(db.integrityCheck()).toBe('ok');
    } finally {
      db.close();
    }
  });
});
