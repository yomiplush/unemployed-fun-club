/** Kiriban (milestone number) rules: multiples of 100, 3+ identical digits, or 1234. */
export function isKiriban(number: number): boolean {
  if (!Number.isSafeInteger(number) || number <= 0) return false;
  if (number % 100 === 0) return true;
  if (number === 1234) return true;
  const text = String(number);
  return text.length >= 3 && /^(\d)\1+$/.test(text);
}

/** The smallest kiriban strictly greater than `number`. Always within 100 steps. */
export function nextKiriban(number: number): number {
  const floor = Math.max(0, Math.floor(number));
  for (let candidate = floor + 1; candidate <= floor + 100; candidate += 1) {
    if (isKiriban(candidate)) return candidate;
  }
  // Unreachable because the next multiple of 100 is always a kiriban.
  return Math.ceil((floor + 1) / 100) * 100;
}

/** Zero-pad to six digits, never truncate 7+ digit numbers. */
export function formatVisitNumber(number: number): string {
  return String(Math.max(0, Math.trunc(number))).padStart(6, '0');
}

/** Seven-segment digit patterns (a b c d e f g). Used by the browser renderer. */
export const SEVEN_SEGMENTS: Record<string, readonly string[]> = {
  '0': ['a', 'b', 'c', 'd', 'e', 'f'],
  '1': ['b', 'c'],
  '2': ['a', 'b', 'g', 'e', 'd'],
  '3': ['a', 'b', 'g', 'c', 'd'],
  '4': ['f', 'g', 'b', 'c'],
  '5': ['a', 'f', 'g', 'c', 'd'],
  '6': ['a', 'f', 'g', 'e', 'c', 'd'],
  '7': ['a', 'b', 'c'],
  '8': ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  '9': ['a', 'b', 'c', 'd', 'f', 'g'],
};
