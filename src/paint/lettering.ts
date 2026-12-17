import { hash, rng } from '../engine/math';
import type { Lettering } from '../engine/types';
import { FONT, grain, letters, say, trace, widthOf, type Ctx } from './ink';

interface Style {
  name: string;
  sample: string;
  font: string;
  color: string;
  paper: string | null;
  track?: number;
  upper?: boolean;
  /** Characters per line before it wraps. */
  wrap: number;
  line: number;
  pad: [number, number];
}

export const STYLES: Record<Lettering, Style> = {
  serif: { name: 'Serif', sample: 'Aa', font: `800 $ ${FONT.serif}`, color: '#151312', paper: '#fffdfa', wrap: 14, line: 1.12, pad: [0.75, 0.6] },
  italic: { name: 'Italic', sample: 'Aa', font: `italic 500 $ ${FONT.serif}`, color: '#151312', paper: '#fffdfa', wrap: 20, line: 1.15, pad: [0.7, 0.42] },
  label: { name: 'Label', sample: 'AA', font: `800 $ ${FONT.sans}`, color: '#ffffff', paper: '#1c1a19', track: 0.14, upper: true, wrap: 18, line: 1.35, pad: [0.8, 0.55] },
  typed: { name: 'Typed', sample: 'Aa', font: `400 $ ${FONT.typed}`, color: '#2a2622', paper: '#f5ecd9', wrap: 18, line: 1.3, pad: [0.8, 0.7] },
  hand: { name: 'Handwritten', sample: 'Aa', font: `600 $ ${FONT.hand}`, color: '#1d3f9e', paper: null, wrap: 18, line: 0.95, pad: [0.25, 0.2] },
  cutout: { name: 'Cut-out', sample: 'Aa', font: `400 $ ${FONT.block}`, color: '#14201c', paper: null, wrap: 11, line: 1.42, pad: [0.12, 0.1] },
};

/** Break at spaces, and only split a word when it could never fit on a line by itself. */
function breakLine(text: string, limit: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let rest = letters(word);
    while (rest.length > limit * 1.6) {
      if (line) { lines.push(line); line = ''; }
      lines.push(rest.slice(0, limit).join(''));
      rest = rest.slice(limit);
    }
    const next = line ? `${line} ${rest.join('')}` : rest.join('');
    if (line && letters(next).length > limit) { lines.push(line); line = rest.join(''); } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Wrap, then narrow the lines for as long as that adds none, so no word is left alone at the end. */
export function wrap(text: string, limit: number): string[] {
  const lines = text.split('\n').flatMap((part) => {
    const longest = Math.max(0, ...part.split(/\s+/).map((word) => letters(word).length));
    let best = breakLine(part, limit);
    if (best.length < 2) return best;
    for (let narrower = limit - 1; narrower >= longest; narrower--) {
      const tried = breakLine(part, narrower);
      if (tried.length > best.length) break;
      best = tried;
    }
    return best;
  });
  return lines.length ? lines : [' '];
}

export interface Lines {
  lines: string[];
  /** Size of the whole piece, measured in font sizes. */
  w: number;
  h: number;
}

const CUT = 0.98;
let ruler: CanvasRenderingContext2D | null = null;

export function measure(text: string, style: Lettering): Lines {
  const s = STYLES[style], lines = wrap(s.upper || style === 'cutout' ? text.toUpperCase() : text, s.wrap);
  ruler ??= document.createElement('canvas').getContext('2d')!;
  const ctx = ruler, widest = Math.max(...lines.map((l) => (style === 'cutout' ? cutWidth(l) : widthOf(ctx, l, { font: s.font, size: 100, track: s.track }) / 100)));
  return { lines, w: widest + s.pad[0] * 2, h: lines.length * s.line + s.pad[1] * 2 };
}

const cutWidth = (line: string) => letters(line).reduce((a, ch) => a + (ch === ' ' ? 0.5 : CUT), 0);

/** Paint lettering into a box w × h. The font size follows from the width. */
export function paintText(ctx: Ctx, text: string, style: Lettering, w: number): void {
  const s = STYLES[style], m = measure(text, style), size = w / m.w, h = m.h * size;
  if (s.paper) {
    ctx.fillStyle = s.paper;
    ctx.fillRect(0, 0, w, h);
    if (style === 'typed') {
      ctx.save();
      ctx.scale(w / 100, w / 100);
      grain(ctx, 100, (h / w) * 100, hash(text));
      ctx.restore();
    }
  }
  m.lines.forEach((line, i) => {
    const mid = (s.pad[1] + (i + 0.5) * s.line) * size;
    if (style === 'cutout') return paintCutLine(ctx, line, (w - cutWidth(line) * size) / 2, mid, size, hash(text) + i);
    say(ctx, line, w / 2, mid + size * 0.34, { font: s.font, size, color: s.color, track: s.track, align: 'center' });
  });
}

function paintCutLine(ctx: Ctx, line: string, x: number, mid: number, size: number, seed: number): void {
  const random = rng(seed);
  let at = x;
  for (const ch of letters(line)) {
    if (ch === ' ') { at += size * 0.5; continue; }
    ctx.save();
    ctx.translate(at + (CUT * size) / 2, mid + (random() - 0.5) * size * 0.12);
    ctx.rotate((random() - 0.5) * 0.24);
    ctx.translate((-CUT * size) / 2, -size * 0.6);
    paintCutLetter(ctx, ch, size * CUT, size * 1.2, Math.floor(random() * 1e6));
    ctx.restore();
    at += CUT * size;
  }
}

const SCRAPS = [
  { paper: '#d5402b', ink: '#fff6ea', print: 'plain' }, { paper: '#14201c', ink: '#ffd02e', print: 'plain' }, { paper: '#1f4fb8', ink: '#ffffff', print: 'dots' },
  { paper: '#f7f0df', ink: '#14201c', print: 'news' }, { paper: '#ffd02e', ink: '#14201c', print: 'plain' }, { paper: '#ffb3d1', ink: '#8d1230', print: 'stripe' },
  { paper: '#0f5c4a', ink: '#f7f0df', print: 'grid' }, { paper: '#ffffff', ink: '#d5402b', print: 'plain' },
] as const;
const FACE = [`400 $ ${FONT.block}`, `800 $ ${FONT.serif}`, `400 $ ${FONT.block}`, `800 $ ${FONT.sans}`, `400 $ ${FONT.typed}`, `italic 800 $ ${FONT.serif}`];

/** One letter cut out of a magazine: its own paper, print, typeface and wonky scissor line. */
export function paintCutLetter(ctx: Ctx, ch: string, w: number, h: number, seed: number, scrapIndex?: number, faceIndex?: number): void {
  const random = rng(seed), scrap = SCRAPS[(scrapIndex ?? Math.floor(random() * SCRAPS.length)) % SCRAPS.length]!;
  const face = FACE[(faceIndex ?? Math.floor(random() * FACE.length)) % FACE.length]!, j = () => random() * 0.09;
  const shape: [number, number][] = [[j(), j()], [0.5 + j(), j() * 0.5], [1 - j(), j()], [1 - j() * 0.4, 0.55 + j()], [1 - j(), 1 - j()], [0.45 + j(), 1 - j() * 0.5], [j(), 1 - j()], [j() * 0.4, 0.45 + j()]];
  ctx.save();
  ctx.shadowColor = 'rgba(10,20,30,.34)';
  ctx.shadowBlur = w * 0.06;
  ctx.shadowOffsetY = w * 0.03;
  trace(ctx, shape, w, h);
  ctx.fillStyle = scrap.paper;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.clip();
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = ctx.fillStyle = scrap.ink;
  ctx.lineWidth = w * 0.02;
  const step = w / 7;
  if (scrap.print === 'dots') for (let x = 0; x < w; x += step) for (let y = 0; y < h; y += step) { ctx.beginPath(); ctx.arc(x + step / 2, y + step / 2, step * 0.2, 0, 7); ctx.fill(); }
  if (scrap.print === 'stripe') for (let x = -h; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + h, 0); ctx.stroke(); }
  if (scrap.print === 'grid') for (let x = 0; x < Math.max(w, h); x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.moveTo(0, x); ctx.lineTo(w, x); ctx.stroke(); }
  if (scrap.print === 'news') for (let y = step * 0.4; y < h; y += step * 0.62) ctx.fillRect(w * 0.06, y, w * (0.5 + random() * 0.4), step * 0.16);
  ctx.globalAlpha = 1;
  const size = h * 0.8, wide = widthOf(ctx, ch, { font: face, size });
  say(ctx, ch, w / 2, h * 0.79, { font: face, size: Math.min(size, (size * w * 0.86) / Math.max(wide, 1)), color: scrap.ink, align: 'center' });
  ctx.restore();
}

/** The four numbers of the wordmark, always cut the same way. */
export const YEAR = [
  { ch: '2', seed: 11, scrap: 0, face: 1, tilt: -6 },
  { ch: '0', seed: 23, scrap: 4, face: 0, tilt: 4 },
  { ch: '2', seed: 37, scrap: 2, face: 3, tilt: -3 },
  { ch: '7', seed: 41, scrap: 5, face: 1, tilt: 6 },
] as const;
