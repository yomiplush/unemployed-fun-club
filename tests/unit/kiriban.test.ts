import { describe, expect, it } from 'vitest';
import { formatVisitNumber, isKiriban, nextKiriban } from '../../src/lib/kiriban';

describe('kiriban rules', () => {
  it('recognises multiples of 100, 3+ repeated digits, and 1234', () => {
    for (const value of [100, 200, 300, 1000, 111, 222, 777, 999, 1111, 2222, 1234]) {
      expect(isKiriban(value), String(value)).toBe(true);
    }
    for (const value of [0, 1, 99, 101, 110, 120, 123, 1001, 1201, 1233, 1235, 12345]) {
      expect(isKiriban(value), String(value)).toBe(false);
    }
  });

  it('finds the next kiriban within 100 steps', () => {
    expect(nextKiriban(0)).toBe(100);
    expect(nextKiriban(776)).toBe(777);
    expect(nextKiriban(777)).toBe(800);
    expect(nextKiriban(999)).toBe(1000);
    expect(nextKiriban(1233)).toBe(1234);
    expect(nextKiriban(1234)).toBe(1300);
    expect(nextKiriban(1233)).toBeLessThanOrEqual(1233 + 100);
  });

  it('zero-pads to six digits without truncating larger numbers', () => {
    expect(formatVisitNumber(776)).toBe('000776');
    expect(formatVisitNumber(777)).toBe('000777');
    expect(formatVisitNumber(1234567)).toBe('1234567');
  });
});
