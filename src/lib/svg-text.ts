/** Options for drawing a single line of text into an SVG. */
export interface SvgTextRenderOptions {
  text: string;
  fontSize: number;
  /** Baseline origin. */
  x: number;
  baseline: number;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  /** Compress horizontally when the natural width is wider than this. */
  maxWidth?: number;
}

/**
 * Draw text as SVG glyph outlines. Returning null lets the caller fall back to
 * a normal `<text>` element when no bundled font is available.
 */
export type SvgTextRenderer = (options: SvgTextRenderOptions) => string | null;
