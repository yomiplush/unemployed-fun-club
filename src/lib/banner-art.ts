import { estimateTextWidth } from './text-width';
import { escapeHtml } from './html';
import type { SvgTextRenderer } from './svg-text';

export type BannerVariant = 'normal' | 'attic' | 'universal';

export interface BannerOptions {
  width: number;
  height: number;
  variant: BannerVariant;
  text: string | null;
  /** Optional server-side measurement (fontkit). Falls back to estimates. */
  measure?: (text: string, fontSize: number) => number | null;
  /** Optional vector renderer. Falls back to an SVG <text> element. */
  renderText?: SvgTextRenderer;
}

import { PIXEL_CAT, PIXEL_COLORS } from '../data/pixel-cat';

export function pixelCatSvg(x: number, y: number, size: number): string {
  const scale = size / 16;
  const rects: string[] = [];
  PIXEL_CAT.forEach((row, rowIndex) => {
    [...row].forEach((pixel, columnIndex) => {
      const color = PIXEL_COLORS[pixel];
      if (!color) return;
      rects.push(
        `<rect x="${columnIndex}" y="${rowIndex}" width="1" height="1" fill="${color}"/>`,
      );
    });
  });
  return `<g transform="translate(${x} ${y}) scale(${scale})" shape-rendering="crispEdges">${rects.join('')}</g>`;
}

function globeSvg(x: number, y: number, size: number): string {
  const radius = size / 2;
  const centerX = x + radius;
  const centerY = y + radius;
  return `<g>
    <circle cx="${centerX}" cy="${centerY}" r="${radius}" fill="#2c63d9" stroke="#0b1a4d" stroke-width="${Math.max(1, size * 0.06)}"/>
    <path d="M${centerX - radius * 0.62} ${centerY - radius * 0.28} C${centerX - radius * 0.2} ${centerY - radius * 0.75}, ${centerX + radius * 0.35} ${centerY - radius * 0.6}, ${centerX + radius * 0.2} ${centerY - radius * 0.25} C${centerX} ${centerY - radius * 0.1}, ${centerX - radius * 0.25} ${centerY + radius * 0.05}, ${centerX - radius * 0.45} ${centerY + radius * 0.05} Z" fill="#62d26f"/>
    <path d="M${centerX - radius * 0.5} ${centerY + radius * 0.25} C${centerX - radius * 0.1} ${centerY + radius * 0.1}, ${centerX + radius * 0.45} ${centerY + radius * 0.3}, ${centerX + radius * 0.25} ${centerY + radius * 0.62} C${centerX + radius * 0.05} ${centerY + radius * 0.85}, ${centerX - radius * 0.35} ${centerY + radius * 0.7}, ${centerX - radius * 0.5} ${centerY + radius * 0.25} Z" fill="#62d26f"/>
    <ellipse cx="${centerX - radius * 0.35}" cy="${centerY - radius * 0.45}" rx="${radius * 0.26}" ry="${radius * 0.12}" fill="#ffffff" opacity="0.55" transform="rotate(-25 ${centerX - radius * 0.35} ${centerY - radius * 0.45})"/>
  </g>`;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function starField(width: number, height: number, attic: boolean): string {
  const random = seededRandom(width * 1000 + height);
  const count = Math.max(8, Math.round((width * height) / 300));
  const colors = attic
    ? ['#fff7c0', '#ffffff', '#ffd23f']
    : ['#ffffff', '#ffffb0', '#99ddff', '#ffc8ff'];
  const stars: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const x = random() * width;
    const y = random() * height;
    const size = random() < 0.8 ? 1 : 1.6;
    stars.push(
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size}" height="${size}" fill="${colors[index % colors.length]}" opacity="${(0.45 + random() * 0.45).toFixed(2)}"/>`,
    );
  }
  return `<g>${stars.join('')}</g>`;
}

/** 88x31 / 200x40 banners and the text-free universal banner. */
export function buildBannerSvg(options: BannerOptions): string {
  const { width, height, variant, text } = options;
  const attic = variant === 'attic';
  const universal = variant === 'universal';

  const backgroundId = `bg-${variant}-${width}-${height}`;
  const gradient = attic
    ? `<linearGradient id="${backgroundId}" x1="0" y1="0" x2="1" y2="1">
         <stop offset="0" stop-color="#fff0a8"/>
         <stop offset="0.5" stop-color="#f3c84a"/>
         <stop offset="1" stop-color="#c58f00"/>
       </linearGradient>`
    : `<linearGradient id="${backgroundId}" x1="0" y1="0" x2="1" y2="1">
         <stop offset="0" stop-color="#000033"/>
         <stop offset="0.6" stop-color="#10104f"/>
         <stop offset="1" stop-color="#000028"/>
       </linearGradient>`;

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<defs>${gradient}</defs>`,
    `<rect width="${width}" height="${height}" fill="url(#${backgroundId})"/>`,
    starField(width, height, attic),
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="none" stroke="${attic ? '#ffffff' : '#c0c0c0'}" stroke-width="1"/>`,
  ];

  if (universal) {
    const catSize = height <= 31 ? 22 : 30;
    const globeSize = height <= 31 ? 19 : 25;
    const gap = height <= 31 ? 3 : 5;
    const total = catSize + gap + globeSize;
    const startX = Math.round((width - total) / 2);
    const topY = Math.round((height - catSize) / 2);
    parts.push(pixelCatSvg(startX, topY, catSize));
    parts.push(globeSvg(startX + catSize + gap, topY + (catSize - globeSize) / 2, globeSize));
  } else {
    const catSize = height <= 31 ? 23 : 32;
    const catX = height <= 31 ? 3 : 4;
    const catY = Math.round((height - catSize) / 2);
    parts.push(pixelCatSvg(catX, catY, catSize));
  }

  if (!universal && text) {
    const catSize = height <= 31 ? 23 : 32;
    const catX = height <= 31 ? 3 : 4;
    const textX = catX + catSize + (height <= 31 ? 3 : 5);
    const available = width - textX - (height <= 31 ? 4 : 5);
    const maxSize = Math.round(height * (height <= 31 ? 0.56 : 0.6));
    const minSize = height <= 31 ? 8 : 9;
    let fontSize = minSize;
    for (let size = maxSize; size >= minSize; size -= 1) {
      const width = options.measure?.(text, size) ?? estimateTextWidth(text, size, true);
      if (width <= available - 1) {
        fontSize = size;
        break;
      }
    }
    const finalWidth = options.measure?.(text, fontSize) ?? estimateTextWidth(text, fontSize, true);
    const textLengthAttribute =
      finalWidth > available ? ` textLength="${available}" lengthAdjust="spacingAndGlyphs"` : '';
    const y = height / 2 + fontSize * 0.35;
    const fill = attic ? '#3a2400' : '#fffbe0';
    const stroke = attic ? '#fff2a8' : '#000033';
    const strokeWidth = attic ? 1 : 1.4;
    const rendered = options.renderText?.({
      text,
      fontSize,
      x: textX,
      baseline: y,
      fill,
      stroke,
      strokeWidth,
      maxWidth: available,
    });
    parts.push(
      rendered ??
        `<text x="${textX}" y="${y.toFixed(1)}" font-family="'Noto Sans CJK JP','Noto Sans JP','Noto Sans',sans-serif" font-size="${fontSize}" font-weight="700" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" paint-order="stroke"${textLengthAttribute}>${escapeHtml(text)}</text>`,
    );
  }

  parts.push('</svg>');
  return parts.join('');
}
