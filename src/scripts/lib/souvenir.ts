export interface SouvenirStrings {
  title: string;
  text: string;
  siteName: string;
}

export interface SouvenirImage {
  blob: Blob;
  url: string;
  canvas: HTMLCanvasElement;
}

const FONT_SANS =
  '"Noto Sans JP", "Noto Sans CJK JP", "Hiragino Sans", "Yu Gothic", "Meiryo", system-ui, sans-serif';
const FONT_MONO = '"Noto Sans Mono CJK JP", "MS Gothic", ui-monospace, monospace';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function wrapLines(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (context.measureText(candidate).width <= maxWidth) {
        line = candidate;
      } else {
        if (line) lines.push(line);
        if (context.measureText(word).width <= maxWidth) {
          line = word;
        } else {
          // Very long word: break by characters.
          let piece = '';
          for (const character of word) {
            if (context.measureText(piece + character).width > maxWidth && piece) {
              lines.push(piece);
              piece = character;
            } else {
              piece += character;
            }
          }
          line = piece;
        }
      }
    }
    if (line) lines.push(line);
    return lines;
  }
  const lines: string[] = [];
  let line = '';
  for (const character of text) {
    if (context.measureText(line + character).width > maxWidth && line) {
      lines.push(line);
      line = character;
    } else {
      line += character;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawFittedBlock(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  maxLines: number,
  startSize: number,
  minSize: number,
  weight: number,
  color: string,
  family: string,
) {
  let size = startSize;
  let lines: string[] = [];
  for (; size >= minSize; size -= 2) {
    context.font = `${weight} ${size}px ${family}`;
    lines = wrapLines(context, text, maxWidth);
    if (lines.length <= maxLines) break;
  }
  context.font = `${weight} ${size}px ${family}`;
  context.fillStyle = color;
  context.textBaseline = 'top';
  const lineHeight = Math.round(size * 1.28);
  lines.slice(0, maxLines).forEach((line, index) => {
    let output = line;
    if (index === maxLines - 1 && lines.length > maxLines) output = `${line}…`;
    context.fillText(output, x, y + index * lineHeight);
  });
  return { size, lineHeight, lines: lines.slice(0, maxLines) };
}

export async function renderSouvenir(
  number: number,
  paddedNumber: string,
  strings: SouvenirStrings,
  catUrl = '/assets/cat/role-tea.svg',
): Promise<SouvenirImage> {
  if (document.fonts?.ready) await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is unavailable');

  const background = context.createLinearGradient(0, 0, 1200, 630);
  background.addColorStop(0, '#05052e');
  background.addColorStop(0.55, '#16165a');
  background.addColorStop(1, '#000028');
  context.fillStyle = background;
  context.fillRect(0, 0, 1200, 630);

  const random = seededRandom(2027 + number);
  for (let index = 0; index < 170; index += 1) {
    const x = random() * 1200;
    const y = random() * 630;
    const radius = random() * 1.9 + 0.4;
    context.globalAlpha = 0.35 + random() * 0.55;
    context.fillStyle = ['#ffffff', '#ffffb0', '#99ddff', '#ffc8ff'][index % 4];
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  const glow = context.createRadialGradient(300, 320, 20, 300, 320, 280);
  glow.addColorStop(0, 'rgba(120, 140, 255, 0.35)');
  glow.addColorStop(1, 'rgba(120, 140, 255, 0)');
  context.fillStyle = glow;
  context.beginPath();
  context.arc(300, 320, 280, 0, Math.PI * 2);
  context.fill();

  const cat = await loadImage(catUrl);
  if (cat) context.drawImage(cat, 45, 75, 520, 520);

  context.strokeStyle = '#ffd23f';
  context.lineWidth = 10;
  context.strokeRect(18, 18, 1164, 594);
  context.strokeStyle = 'rgba(255,255,255,0.35)';
  context.lineWidth = 2;
  context.strokeRect(34, 34, 1132, 562);

  const right = 610;
  const width = 540;
  let cursor = 96;
  const title = drawFittedBlock(context, strings.title, right, cursor, width, 2, 54, 28, 900, '#ffd23f', FONT_SANS);
  cursor += Math.max(1, title.lines.length) * title.lineHeight + 20;

  let numberSize = 150;
  for (; numberSize > 60; numberSize -= 6) {
    context.font = `900 ${numberSize}px ${FONT_MONO}`;
    if (context.measureText(paddedNumber).width <= width) break;
  }
  context.font = `900 ${numberSize}px ${FONT_MONO}`;
  context.fillStyle = '#b6ff3c';
  context.textBaseline = 'top';
  context.shadowColor = 'rgba(182, 255, 60, 0.55)';
  context.shadowBlur = 18;
  context.fillText(paddedNumber, right, cursor);
  context.shadowBlur = 0;
  cursor += numberSize * 1.22;

  cursor += 8;
  const body = drawFittedBlock(context, strings.text, right, cursor, width, 2, 32, 20, 600, '#ffffff', FONT_SANS);
  cursor += Math.max(1, body.lines.length) * body.lineHeight + 26;

  context.font = `700 24px ${FONT_SANS}`;
  context.fillStyle = '#d8d8ff';
  context.textBaseline = 'alphabetic';
  context.fillText(strings.siteName, right, 536);
  context.font = `20px ${FONT_SANS}`;
  context.fillStyle = '#a9a9e0';
  context.fillText(new Date().toLocaleDateString(), right, 572);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => (value ? resolve(value) : reject(new Error('PNG encoding failed'))), 'image/png');
  });
  return { blob, url: URL.createObjectURL(blob), canvas };
}
