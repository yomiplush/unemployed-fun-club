import { AA_POSES, isWideCodePoint, type AaPose } from '../data/aa';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/** Render the same ASCII art on a fixed character grid so widths cannot break. */
export function buildAaSvg(pose: AaPose): string {
  const lines = AA_POSES[pose].split('\n');
  const cell = 10;
  const fontSize = 18;
  const lineHeight = 25;
  const padding = 12;
  const maxColumns = Math.max(
    ...lines.map((line) =>
      [...line].reduce((total, character) => {
        const codePoint = character.codePointAt(0) ?? 0;
        return total + (isWideCodePoint(codePoint) ? 2 : 1);
      }, 0),
    ),
  );
  const width = padding * 2 + maxColumns * cell;
  const height = padding * 2 + lines.length * lineHeight;

  const parts: string[] = [];
  lines.forEach((line, row) => {
    let column = 0;
    for (const character of line) {
      const codePoint = character.codePointAt(0) ?? 0;
      const columns = isWideCodePoint(codePoint) ? 2 : 1;
      if (character === ' ' || character === '\u3000') {
        column += columns;
        continue;
      }
      const x = padding + column * cell;
      const y = padding + row * lineHeight + fontSize;
      parts.push(
        `<text x="${x}" y="${y}" font-size="${fontSize}" textLength="${columns * cell}" lengthAdjust="spacingAndGlyphs">${escapeXml(character)}</text>`,
      );
      column += columns;
    }
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="ASCII art of Unemployed-kun">
  <rect width="${width}" height="${height}" rx="0" fill="#000033"/>
  <rect x="1.5" y="1.5" width="${width - 3}" height="${height - 3}" fill="none" stroke="#6a6acc" stroke-width="2"/>
  <g font-family="'Noto Sans Mono CJK JP','MS Gothic',monospace" fill="#ffffff" xml:space="preserve">${parts.join('')}</g>
</svg>`;
}
