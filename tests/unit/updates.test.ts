import { describe, expect, it } from 'vitest';
import updates from '../../src/data/updates.json';
import { isWithinDays, latestUpdates, todayTokyo } from '../../src/lib/updates';
import { DAILY_JOKE_IDS, JOKE_IDS, dailyJokeId, tokyoDateString } from '../../src/lib/jokes';

describe('real update history', () => {
  it('has real entries and shows the newest three', () => {
    expect(Array.isArray(updates)).toBe(true);
    expect(updates.length).toBeGreaterThan(0);
    for (const entry of updates) expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const list = latestUpdates(new Date('2026-12-31T03:00:00Z'));
    expect(list.length).toBe(Math.min(3, updates.length));
    expect(list[0].date >= list[list.length - 1].date).toBe(true);
  });

  it('marks only entries within seven days as NEW', () => {
    const updateDay = updates[0].date;
    const inside = new Date(`${updateDay}T00:00:00+09:00`);
    expect(isWithinDays(updateDay, 7, inside)).toBe(true);
    expect(isWithinDays(updateDay, 7, new Date(inside.getTime() + 7 * 86_400_000 + 3_600_000))).toBe(true);
    expect(isWithinDays(updateDay, 7, new Date(inside.getTime() + 8 * 86_400_000))).toBe(false);
    expect(isWithinDays('not-a-date', 7, inside)).toBe(false);
  });

  it('uses the Asia/Tokyo editorial day', () => {
    expect(todayTokyo(new Date('2026-12-31T14:59:59Z'))).toBe('2026-12-31');
    expect(todayTokyo(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
  });
});

describe('jokes', () => {
  it('has seven jokes and five in the daily rotation', () => {
    expect(JOKE_IDS).toHaveLength(7);
    expect(DAILY_JOKE_IDS).toHaveLength(5);
    expect(DAILY_JOKE_IDS.every((id) => JOKE_IDS.includes(id))).toBe(true);
    expect(new Set(JOKE_IDS).size).toBe(JOKE_IDS.length);
  });

  it('picks one ID per Tokyo date, regardless of the time of day', () => {
    const morning = new Date('2026-12-31T00:30:00Z');
    const evening = new Date('2026-12-31T14:30:00Z');
    expect(tokyoDateString(morning)).toBe(tokyoDateString(evening));
    expect(dailyJokeId(morning)).toBe(dailyJokeId(evening));
    expect(DAILY_JOKE_IDS).toContain(dailyJokeId(morning));
    const nextDay = new Date('2026-12-31T15:30:00Z');
    expect(tokyoDateString(nextDay)).toBe('2027-01-01');
    expect(dailyJokeId(nextDay)).not.toBe(dailyJokeId(morning));
  });


});
