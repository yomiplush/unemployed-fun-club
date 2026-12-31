export const JOKE_IDS = [
  'announce',
  'leader',
  'outage',
  'recovery',
  'language',
  'feedback',
  'footer',
] as const;

export type JokeId = (typeof JOKE_IDS)[number];

/** Jokes placed permanently elsewhere (language bar / footer) are not in the daily rotation. */
export const DAILY_JOKE_IDS: JokeId[] = ['announce', 'leader', 'outage', 'recovery', 'feedback'];

/** Date in Asia/Tokyo as YYYY-MM-DD (the site's editorial day). */
export function tokyoDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Pick one joke per day. The result depends only on the date, never on the UI
 * language, so switching languages in the same tab keeps the same joke ID.
 */
export function dailyJokeId(date: Date = new Date()): JokeId {
  const day = tokyoDateString(date);
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  const daysSinceEpoch = Math.floor(Date.UTC(year, month - 1, dayOfMonth) / 86_400_000);
  const index = ((daysSinceEpoch % DAILY_JOKE_IDS.length) + DAILY_JOKE_IDS.length) % DAILY_JOKE_IDS.length;
  return DAILY_JOKE_IDS[index];
}
