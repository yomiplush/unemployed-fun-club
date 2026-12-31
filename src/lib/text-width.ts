import { isWideCodePoint } from '../data/aa';

/** Rough advance widths (in em) for the Latin glyphs used in banners and OG images. */
function charWidthEm(character: string): number {
  const codePoint = character.codePointAt(0) ?? 0;
  if (codePoint >= 0x0300 && codePoint <= 0x036f) return 0;
  if (isWideCodePoint(codePoint)) return 1;
  if (character === ' ') return 0.26;
  if (character >= 'A' && character <= 'Z') {
    if (character === 'I') return 0.3;
    if (character === 'J') return 0.47;
    if (character === 'M') return 0.86;
    if (character === 'W') return 0.9;
    return 0.68;
  }
  if (character >= 'a' && character <= 'z') {
    if (character === 'i' || character === 'j' || character === 'l') return 0.28;
    if (character === 'f' || character === 't') return 0.37;
    if (character === 'r') return 0.41;
    if (character === 'm' || character === 'w') return 0.84;
    return 0.55;
  }
  if (character >= '0' && character <= '9') return 0.58;
  if ('.!|,:;\''.includes(character)) return 0.28;
  if (character === '-') return 0.34;
  if (character === '_') return 0.5;
  if (character === '(' || character === ')') return 0.34;
  if (character === '/') return 0.38;
  return 0.5;
}

export function estimateTextWidth(text: string, fontSize: number, bold = false): number {
  let width = 0;
  for (const character of text) width += charWidthEm(character);
  return width * fontSize * (bold ? 1.02 : 1);
}

export function fitFontSize(
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  bold = true,
): number {
  for (let size = Math.floor(maxSize); size >= minSize; size -= 1) {
    if (estimateTextWidth(text, size, bold) <= maxWidth) return size;
  }
  return minSize;
}
