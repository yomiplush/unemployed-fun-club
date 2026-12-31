import { describe, expect, it } from 'vitest';
import { dictionaries } from '../../src/i18n';
import { LOCALES } from '../../src/i18n/locales';
import {
  OMIKUJI_END,
  OMIKUJI_FORTUNES,
  OMIKUJI_START,
  OMIKUJI_TOTAL_WEIGHT,
  isOmikujiSeason,
  pickOmikujiFortune,
} from '../../src/lib/omikuji';

const JANUARY_START = Date.parse('2027-01-01T00:00:00+09:00');
const FEBRUARY_START = Date.parse('2027-02-01T00:00:00+09:00');

describe('omikuji season', () => {
  it('covers all of January 2027 in Japan Standard Time', () => {
    expect(OMIKUJI_START).toBe(JANUARY_START);
    expect(OMIKUJI_END).toBe(FEBRUARY_START);
    expect(isOmikujiSeason(JANUARY_START - 1)).toBe(false);
    expect(isOmikujiSeason(JANUARY_START)).toBe(true);
    expect(isOmikujiSeason(FEBRUARY_START - 1)).toBe(true);
    expect(isOmikujiSeason(FEBRUARY_START)).toBe(false);
    expect(isOmikujiSeason(Date.parse('2028-01-15T12:00:00+09:00'))).toBe(false);
  });
});

describe('omikuji fortunes', () => {
  it('uses a 100-point weighted table with seven distinct fortunes', () => {
    expect(OMIKUJI_TOTAL_WEIGHT).toBe(100);
    expect(OMIKUJI_FORTUNES.map((fortune) => fortune.id)).toEqual([
      'daidaikichi',
      'daikichi',
      'chukichi',
      'shokichi',
      'kichi',
      'suekichi',
      'kyo',
    ]);
    for (const fortune of OMIKUJI_FORTUNES) {
      expect(fortune.weight).toBeGreaterThan(0);
    }
  });

  it('picks the expected fortune from every weight band', () => {
    expect(pickOmikujiFortune(0)).toBe(OMIKUJI_FORTUNES[0].id);
    expect(pickOmikujiFortune(0.999999)).toBe(
      OMIKUJI_FORTUNES[OMIKUJI_FORTUNES.length - 1].id,
    );

    let cumulative = 0;
    for (const fortune of OMIKUJI_FORTUNES) {
      const low = (cumulative + 0.5) / OMIKUJI_TOTAL_WEIGHT;
      const high = (cumulative + fortune.weight - 0.5) / OMIKUJI_TOTAL_WEIGHT;
      expect(pickOmikujiFortune(low), `${fortune.id} low`).toBe(fortune.id);
      expect(pickOmikujiFortune(high), `${fortune.id} high`).toBe(fortune.id);
      cumulative += fortune.weight;
    }
  });

  it('rejects random values outside [0, 1)', () => {
    for (const bad of [
      -0.01,
      1,
      1.2,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      expect(() => pickOmikujiFortune(bad)).toThrow(RangeError);
    }
  });

  it('has level, message, and lucky-item copy for every fortune in every locale', () => {
    for (const locale of LOCALES) {
      const dictionary = dictionaries[locale.tag];
      for (const fortune of OMIKUJI_FORTUNES) {
        const copy = dictionary.omikuji.fortunes[fortune.id];
        expect(copy.level.trim().length, `${locale.tag} ${fortune.id} level`).toBeGreaterThan(0);
        expect(copy.message.trim().length, `${locale.tag} ${fortune.id} message`).toBeGreaterThan(0);
        expect(copy.lucky.trim().length, `${locale.tag} ${fortune.id} lucky`).toBeGreaterThan(0);
      }
    }
  });
});
