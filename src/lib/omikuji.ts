/**
 * The 2027 New Year omikuji is available from 2027-01-01 00:00 JST until just
 * before 2027-02-01 00:00 JST. Absolute timestamps keep the window the same for
 * visitors in other timezones.
 */
export const OMIKUJI_START = Date.parse('2027-01-01T00:00:00+09:00');
export const OMIKUJI_END = Date.parse('2027-02-01T00:00:00+09:00');

/** Weighted fortune table. Weights total 100. */
export const OMIKUJI_FORTUNES = [
  { id: 'daidaikichi', weight: 3 },
  { id: 'daikichi', weight: 12 },
  { id: 'chukichi', weight: 20 },
  { id: 'shokichi', weight: 20 },
  { id: 'kichi', weight: 20 },
  { id: 'suekichi', weight: 15 },
  { id: 'kyo', weight: 10 },
] as const;

export type OmikujiFortuneId = (typeof OMIKUJI_FORTUNES)[number]['id'];

export const OMIKUJI_TOTAL_WEIGHT = OMIKUJI_FORTUNES.reduce(
  (total, fortune) => total + fortune.weight,
  0,
);

export function isOmikujiSeason(now: number = Date.now()): boolean {
  return now >= OMIKUJI_START && now < OMIKUJI_END;
}

/**
 * Pick a fortune for a random value in [0, 1). Keeping this pure lets tests
 * cover every weight boundary.
 */
export function pickOmikujiFortune(roll: number): OmikujiFortuneId {
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) {
    throw new RangeError('roll must be between 0 (inclusive) and 1 (exclusive)');
  }
  const ticket = Math.min(
    OMIKUJI_TOTAL_WEIGHT - 1,
    Math.floor(roll * OMIKUJI_TOTAL_WEIGHT),
  );
  let boundary = 0;
  for (const fortune of OMIKUJI_FORTUNES) {
    boundary += fortune.weight;
    if (ticket < boundary) return fortune.id;
  }
  return OMIKUJI_FORTUNES[OMIKUJI_FORTUNES.length - 1].id;
}
