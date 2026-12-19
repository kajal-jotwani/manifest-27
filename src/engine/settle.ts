import { clamp } from './math';
import { UNIT, type Place } from './types';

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

/** The closest spot on the board where `p` is clear, looked for on a coarse grid. */
function nearest<T extends Place>(p: T, height: number, clear: (c: T) => boolean): T | undefined {
  let best: T | undefined, far = Infinity;
  for (let y = 0; y <= height; y += 24) for (let x = 0; x <= UNIT; x += 24) {
    const c = keepInside({ ...p, x, y }, height), d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < far && clear(c)) { best = c; far = d; }
  }
  return best;
}

/**
 * Nudge words and cards apart until none covers another, keeping them all on the board.
 * `before` is how they were: pieces that already overlapped were put together on purpose, unless one of
 * them is `fixed`. Fixed pieces stay where they are, and the others make way for them.
 */
export function settle<T extends Place & { kind: string }>(pieces: T[], height: number, before?: T[], fixed: (p: T) => boolean = () => false, gap = 18): T[] {
  const out = pieces.map((p) => (p.kind === 'tape' || fixed(p) ? p : keepInside(p, height)));
  const anchors = out.filter((p) => p.kind !== 'tape' && fixed(p));
  for (let pass = 0; pass < 60; pass++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i]!, b = out[j]!;
        const stayA = fixed(a), stayB = fixed(b);
        if (a.kind === 'tape' || b.kind === 'tape' || (stayA && stayB) || (!stayA && !stayB && before && overlap(before[i]!, before[j]!))) continue;
        const p = bounds(a), q = bounds(b);
        const ox = (p.w + q.w) / 2 + gap - Math.abs(a.x - b.x), oy = (p.h + q.h) / 2 + gap - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        if (stayA || stayB) {
          // One stays put, so the other goes the whole way: the shortest trip that clears it, against the margin or not.
          const [still, go, k] = stayA ? [a, b, j] : [b, a, i], s = bounds(still), m = bounds(go);
          const reach = (dx: number, dy: number) => keepInside({ ...go, x: go.x + dx, y: go.y + dy }, height);
          const apart = (c: T, f: T) => { const o = bounds(f); return Math.abs(c.x - f.x) >= (o.w + m.w) / 2 + gap - 0.5 || Math.abs(c.y - f.y) >= (o.h + m.h) / 2 + gap - 0.5; };
          const clear = (c: T) => anchors.every((f) => apart(c, f));
          const towards = (v: number, w: number) => (v < w ? -1 : 1);
          const fx = (s.w + m.w) / 2 + gap, fy = (s.h + m.h) / 2 + gap, sx = towards(go.x, still.x), sy = towards(go.y, still.y);
          const tries = [
            [sx * (fx - Math.abs(go.x - still.x)), 0], [0, sy * (fy - Math.abs(go.y - still.y))],
            [-sx * (fx + Math.abs(go.x - still.x)), 0], [0, -sy * (fy + Math.abs(go.y - still.y))],
          ].sort((u, v) => Math.hypot(u[0]!, u[1]!) - Math.hypot(v[0]!, v[1]!));
          out[k] = tries.map(([dx, dy]) => reach(dx!, dy!)).find(clear) ?? nearest(go, height, clear) ?? reach(tries[0]![0]!, tries[0]![1]!);
          continue;
        }
        // Slide along whichever axis needs the shorter trip, but never one that has no room left. Each moves half the way.
        const roomX = UNIT - MARGIN * 2 >= p.w + q.w + gap, roomY = height - MARGIN * 2 >= p.h + q.h + gap;
        const alongX = roomX && (ox < oy || !roomY);
        const dx = alongX ? (a.x <= b.x ? -1 : 1) * ox * 0.5 : 0, dy = alongX ? 0 : (a.y <= b.y ? -1 : 1) * oy * 0.5;
        out[i] = keepInside({ ...a, x: a.x + dx, y: a.y + dy }, height);
        out[j] = keepInside({ ...b, x: b.x - dx, y: b.y - dy }, height);
      }
    }
    if (!moved) break;
  }
  return out;
}
