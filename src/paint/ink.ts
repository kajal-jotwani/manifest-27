import { rng } from '../engine/math';

/** Small drawing helpers shared by the cards, the lettering and the tape. */
export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const FONT = {
  block: "'Bowlby One', 'Arial Black', sans-serif",
  serif: "'Playfair Display Variable', Georgia, serif",
  sans: "'Schibsted Grotesk Variable', 'Helvetica Neue', Arial, sans-serif",
  typed: "'Special Elite', 'Courier New', monospace",
  hand: "'Caveat Variable', 'Bradley Hand', cursive",
} as const;

const FACES = [
  `400 40px ${FONT.block}`, `500 40px ${FONT.serif}`, `800 40px ${FONT.serif}`, `italic 500 40px ${FONT.serif}`, `italic 800 40px ${FONT.serif}`,
  `500 40px ${FONT.sans}`, `800 40px ${FONT.sans}`, `400 40px ${FONT.typed}`, `600 40px ${FONT.hand}`,
];
let fonts: Promise<unknown> | undefined;
/** Canvas never waits for a web font by itself, so nothing may be drawn before this settles. */
export const fontsReady = (): Promise<unknown> => (fonts ??= Promise.allSettled(FACES.map((f) => document.fonts.load(f, 'Manifest 2027 éü'))));

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
export const letters = (text: string): string[] => (segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text));

export interface Say {
  font: string;
  size: number;
  color: string;
  align?: 'left' | 'center' | 'right';
  /** Letter spacing in em. */
  track?: number;
}

export function widthOf(ctx: Ctx, text: string, { font, size, track = 0 }: Pick<Say, 'font' | 'size' | 'track'>): number {
  ctx.font = font.replace('$', `${size}px`);
  return ctx.measureText(text).width + track * size * Math.max(0, letters(text).length - 1);
}

/** One line of text on its baseline. Tracking is drawn by hand because not every browser's canvas has it. */
export function say(ctx: Ctx, text: string, x: number, y: number, style: Say): void {
  const { size, color, align = 'left', track = 0 } = style, total = widthOf(ctx, text, style);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let at = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  if (!track) return void ctx.fillText(text, at, y);
  for (const ch of letters(text)) {
    ctx.fillText(ch, at, y);
    at += ctx.measureText(ch).width + track * size;
  }
}

export function sheet(ctx: Ctx, w: number, h: number, color: string | CanvasGradient): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
}

/** Faint fibres and specks, so flat colour reads as paper. */
export function grain(ctx: Ctx, w: number, h: number, seed = 5, strength = 0.05): void {
  const random = rng(seed);
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = random() > 0.5 ? `rgba(0,0,0,${strength * random()})` : `rgba(255,255,255,${strength * 2 * random()})`;
    const s = 0.2 + random() * 0.7;
    ctx.fillRect(random() * w, random() * h, s * (random() > 0.8 ? 4 : 1), s);
  }
}

export function trace(ctx: Ctx, points: [number, number][], w: number, h: number): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
  ctx.closePath();
}

export const luma = (hex: string): number => {
  const v = hex.replace('#', ''), c = (i: number) => parseInt(v.slice(i, i + 2), 16);
  return c(0) * 0.299 + c(2) * 0.587 + c(4) * 0.114;
};
