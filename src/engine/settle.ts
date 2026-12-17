import { clamp } from './math';
import { UNIT, type Place, type TopPiece } from './types';

const MARGIN = 26;

/** The upright box a rotated piece covers. */
export function bounds({ w, h, r }: Place): { w: number; h: number } {
  const t = (r * Math.PI) / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t));
  return { w: w * c + h * s, h: w * s + h * c };
}

export function keepInside<T extends Place>(piece: T, height: number, margin = MARGIN): T {
  const box = bounds(piece), hold = (v: number, half: number, size: number) =>
    half * 2 + margin * 2 >= size ? size / 2 : clamp(v, half + margin, size - half - margin);
  return { ...piece, x: hold(piece.x, box.w / 2, UNIT), y: hold(piece.y, box.h / 2, height) };
}

export function overlap(p: Place, q: Place): boolean {
  const a = bounds(p), b = bounds(q);
  return Math.abs(p.x - q.x) < (a.w + b.w) / 2 && Math.abs(p.y - q.y) < (a.h + b.h) / 2;
}

/**
 * Nudge words and cards apart until none covers another, keeping them all on the board.
 * `before` is how they were: pieces that already overlapped were put together on purpose.
 */
export function settle<T extends TopPiece>(pieces: T[], height: number, before?: T[]): T[] {
  const out = pieces.map((p) => (p.kind === 'tape' ? p : keepInside(p, height)));
  for (let pass = 0; pass < 60; pass++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i]!, b = out[j]!;
        if (a.kind === 'tape' || b.kind === 'tape' || (before && overlap(before[i]!, before[j]!))) continue;
        const p = bounds(a), q = bounds(b), gap = 18;
        const ox = (p.w + q.w) / 2 + gap - Math.abs(a.x - b.x), oy = (p.h + q.h) / 2 + gap - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        // Slide along whichever axis needs the shorter trip, but never one that has no room left.
        const roomX = UNIT - MARGIN * 2 >= p.w + q.w + gap, roomY = height - MARGIN * 2 >= p.h + q.h + gap;
        const alongX = roomX && (ox < oy || !roomY);
        const dx = alongX ? ((a.x <= b.x ? -1 : 1) * ox) / 2 : 0, dy = alongX ? 0 : ((a.y <= b.y ? -1 : 1) * oy) / 2;
        out[i] = keepInside({ ...a, x: a.x + dx, y: a.y + dy }, height);
        out[j] = keepInside({ ...b, x: b.x - dx, y: b.y - dy }, height);
      }
    }
    if (!moved) break;
  }
  return out;
}
