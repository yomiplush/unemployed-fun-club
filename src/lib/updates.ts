import updates from '../data/updates.json';

export interface UpdateEntry {
  date: string;
  key: string;
}

export interface UpdateListItem extends UpdateEntry {
  isNew: boolean;
}

const DAY = 86_400_000;

export function todayTokyo(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function isWithinDays(isoDate: string, days: number, now: Date = new Date()): boolean {
  const update = Date.parse(`${isoDate}T00:00:00Z`);
  const today = Date.parse(`${todayTokyo(now)}T00:00:00Z`);
  if (Number.isNaN(update) || Number.isNaN(today)) return false;
  const difference = Math.floor((today - update) / DAY);
  return difference >= 0 && difference <= days;
}

export function latestUpdates(now: Date = new Date()): UpdateListItem[] {
  return [...(updates as UpdateEntry[])]
    .sort((left, right) => right.date.localeCompare(left.date))
    .slice(0, 3)
    .map((entry) => ({ ...entry, isNew: isWithinDays(entry.date, 7, now) }));
}
