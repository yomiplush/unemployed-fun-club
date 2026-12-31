import { estimateTextWidth } from './text-width';
import { escapeHtml } from './html';
import type { SvgTextRenderer } from './svg-text';

export function buildOgSvg(options: {
  siteName: string;
  siteNameEn: string;
  measure?: (text: string, fontSize: number) => number | null;
  renderText?: SvgTextRenderer;
}): string {
  const { siteName, siteNameEn, renderText } = options;
  const fit = (text: string, maxWidth: number, maxSize: number, minSize: number, bold: boolean) => {
    for (let size = maxSize; size >= minSize; size -= 1) {
      const width = options.measure?.(text, size) ?? estimateTextWidth(text, size, bold);
      if (width <= maxWidth) return size;
    }
    return minSize;
  };
  const showEnglish = siteNameEn && siteNameEn !== siteName;
  const largeSize = fit(siteName, 520, 92, 44, true);
  const smallSize = showEnglish ? fit(siteNameEn, 520, 38, 20, false) : 0;
  const left = 600;
  const largeY = showEnglish ? 236 : 280;
  const smallY = largeY + Math.round(largeSize * 1.25) + 12;
  const largeBaseline = largeY + largeSize;
  const smallBaseline = smallY + smallSize;
  const largeText =
    renderText?.({
      text: siteName,
      fontSize: largeSize,
      x: left,
      baseline: largeBaseline,
      fill: '#ffd23f',
      stroke: '#000020',
      strokeWidth: 2,
      maxWidth: 520,
    }) ??
    `<text x="${left}" y="${largeBaseline}" font-family="'Noto Sans CJK JP','Noto Sans JP','Noto Sans',sans-serif" font-size="${largeSize}" font-weight="900" fill="#ffd23f" stroke="#000020" stroke-width="2" paint-order="stroke">${escapeHtml(siteName)}</text>`;
  const smallText = showEnglish
    ? (renderText?.({
        text: siteNameEn,
        fontSize: smallSize,
        x: left,
        baseline: smallBaseline,
        fill: '#d4d4ff',
        maxWidth: 520,
      }) ??
      `<text x="${left}" y="${smallBaseline}" font-family="'Noto Sans CJK JP','Noto Sans JP','Noto Sans',sans-serif" font-size="${smallSize}" font-weight="600" fill="#d4d4ff">${escapeHtml(siteNameEn)}</text>`)
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="og-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#05052e"/>
      <stop offset="0.55" stop-color="#16165a"/>
      <stop offset="1" stop-color="#000028"/>
    </linearGradient>
    <radialGradient id="og-glow" cx="0.26" cy="0.5" r="0.34">
      <stop offset="0" stop-color="#7a8cff" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#7a8cff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#og-bg)"/>
  <rect width="1200" height="630" fill="url(#og-glow)"/>
  <g fill="#ffffff">
    ${Array.from({ length: 90 }, (_, index) => {
      const x = (index * 197 + 37) % 1180 + 10;
      const y = (index * 89 + 23) % 610 + 10;
      const size = index % 7 === 0 ? 3 : index % 3 === 0 ? 2 : 1;
      const colors = ['#ffffff', '#ffffb0', '#99ddff', '#ffc8ff'];
      return `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${colors[index % colors.length]}" opacity="${index % 4 === 0 ? 0.55 : 0.85}"/>`;
    }).join('')}
  </g>
  <rect x="18" y="18" width="1164" height="594" fill="none" stroke="#ffd23f" stroke-width="10"/>
  <rect x="34" y="34" width="1132" height="562" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.4"/>
  ${largeText}
  ${smallText}
</svg>`;
}
