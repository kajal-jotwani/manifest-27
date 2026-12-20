import { PAPERS } from '../data/papers';
import { photoById } from '../data/photos';
import { FORMAT_IDS, heightOf, SHEET_IDS } from '../engine/formats';
import { clamp, newId } from '../engine/math';
import { asArranged, repack } from '../engine/ops';
import { isPhoto, type Board, type Edge, type LayoutId, type Lettering, type PatternId, type Piece } from '../engine/types';
import { hasCard } from '../paint/cards';
import { STYLES } from '../paint/lettering';
import { isUpload } from '../paint/images';
import { TAPES } from '../paint/tapes';

/**
 * A whole board inside a link. It is written small, squeezed, and put after the #, which browsers
 * never send to a server. Pictures from someone's own device are too big for that and stay home.
 */
type Row = [kind: 0 | 1 | 2 | 3, what: string, x: number, y: number, w: number, h: number, r: number, flip: 0 | 1, extra?: string, on?: number];
interface Packed {
  v: 1;
  n: string;
  f: string;
  s: string;
  l: string;
  p: string;
  t: string;
  g: number;
  d: number;
  c: number[][];
  i: Row[];
}

const EDGES: Edge[] = ['none', 'print', 'polaroid', 'torn'], LAYOUTS: LayoutId[] = ['grid', 'journal', 'collage', 'polaroid'], PATTERNS: PatternId[] = ['plain', 'grid', 'dots'];
const round = (n: number) => Math.round(n * 10) / 10;

async function squeeze(bytes: Uint8Array, how: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(how as unknown as ReadableWritablePair<Uint8Array, Uint8Array>).getReader(), parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); throw new Error('too big'); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

const toText = (bytes: Uint8Array) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const toBytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const leftBehind = (board: Board): number => board.pieces.filter((p) => isPhoto(p) && isUpload(p.src)).length;

export async function encode(board: Board): Promise<string> {
  const pieces = board.pieces.filter((p) => !(isPhoto(p) && isUpload(p.src))), index = new Map(pieces.map((p, i) => [p.id, i]));
  const rows = pieces.map((p): Row => {
    const place = [round(p.x), round(p.y), round(p.w), round(p.h), round(p.r), p.flip ? 1 : 0] as const;
    // Words written on a photo name it by its row. A photo that stays home takes nothing with it: its words go loose.
    const on = p.kind === 'text' && p.on ? index.get(p.on) : undefined;
    return isPhoto(p) ? [0, p.src, ...place, p.edge] : p.kind === 'card' ? [1, p.card, ...place] : p.kind === 'text' ? (on === undefined ? [2, p.text, ...place, p.style] : [2, p.text, ...place, p.style, on]) : [3, p.tape, ...place];
  });
  const packed: Packed = {
    v: 1, n: board.name, f: board.format, s: board.sheet, l: board.layout, p: board.paper, t: board.pattern, d: board.seed,
    g: (board.snap ? 1 : 0) + (board.gaps ? 2 : 0) + (board.auto ? 4 : 0),
    c: board.columns.map((c) => c.flatMap((id) => index.get(id) ?? [])).filter((c) => c.length), i: rows,
  };
  return toText(await squeeze(new TextEncoder().encode(JSON.stringify(packed)), new CompressionStream('deflate-raw')));
}

const pick = <T extends string>(v: unknown, from: readonly T[], otherwise: T): T => (from.includes(v as T) ? (v as T) : otherwise);

/** A link can come from anyone, so everything in it is checked as if it were wrong. */
export async function decode(text: string): Promise<Board | null> {
  try {
    if (text.length > 60_000) return null;
    const raw = JSON.parse(new TextDecoder().decode(await squeeze(toBytes(text), new DecompressionStream('deflate-raw'), 400_000))) as Packed;
    if (raw.v !== 1 || !Array.isArray(raw.i)) return null;
    const size = { format: pick(raw.f, FORMAT_IDS, 'laptop'), sheet: pick(raw.s, SHEET_IDS, 'a4') }, H = heightOf(size);
    const num = (v: unknown, lo: number, hi: number, otherwise: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : otherwise);
    const ids: (string | null)[] = [], pieces: Piece[] = [], written: [piece: number, row: unknown][] = [];
    for (const row of raw.i.slice(0, 120)) {
      ids.push(null);
      if (!Array.isArray(row) || typeof row[1] !== 'string') continue;
      const [kind, what, x, y, w, h, r, flip, extra, on] = row, id = newId();
      const place = { id, x: num(x, -300, 1300, 500), y: num(y, -300, H + 300, H / 2), w: num(w, 8, 2600, 200), h: num(h, 4, 4000, 200), r: num(r, -360, 360, 0), flip: flip === 1 };
      const photo = kind === 0 ? photoById(what) : undefined;
      if (photo) pieces.push({ ...place, kind: 'photo', src: what, a: photo.a, edge: pick(extra, EDGES, 'none') });
      else if (kind === 1 && hasCard(what)) pieces.push({ ...place, kind: 'card', card: what });
      else if (kind === 2 && what.trim()) { if (on !== undefined) written.push([pieces.length, on]); pieces.push({ ...place, kind: 'text', text: what.slice(0, 120), style: pick(extra, Object.keys(STYLES) as Lettering[], 'serif') }); }
      else if (kind === 3 && TAPES.some((t) => t.id === what)) pieces.push({ ...place, kind: 'tape', tape: what });
      else continue;
      ids[ids.length - 1] = id;
    }
    // Words only go back on a photo that made it into this board.
    const photoIds = new Set(pieces.filter(isPhoto).map((p) => p.id));
    for (const [n, row] of written) {
      const target = Number.isInteger(row) ? ids[row as number] : null;
      if (target && photoIds.has(target)) pieces[n] = { ...(pieces[n] as Extract<Piece, { kind: 'text' }>), on: target };
    }
    const flags = num(raw.g, 0, 7, 1), snap = !!(flags & 1), paper = typeof raw.p === 'string' && /^#[0-9a-f]{6}$/i.test(raw.p) ? raw.p : PAPERS[0]![0];
    const board: Board = {
      id: newId(), name: typeof raw.n === 'string' ? raw.n.slice(0, 60) : 'My 2027', ...size, layout: pick(raw.l, LAYOUTS, 'grid'), paper, pattern: pick(raw.t, PATTERNS, 'plain'),
      snap, gaps: !!(flags & 2), auto: !!(flags & 4), seed: Math.round(num(raw.d, 0, 1e9, 1)), memory: {}, pieces: snap ? [...pieces.filter(isPhoto), ...pieces.filter((p) => !isPhoto(p))] : pieces,
      columns: (Array.isArray(raw.c) ? raw.c : []).slice(0, 12).map((c) => (Array.isArray(c) ? c : []).flatMap((i) => (Number.isInteger(i) ? ids[i] ?? [] : []))),
    };
    if (!snap) return board;
    // The sender's grid is used as it is when it adds up. If pictures were left behind, it is packed again.
    const same = asArranged(board), at = new Map(board.pieces.map((p) => [p.id, p]));
    const intact = same.pieces.every((p) => { const q = at.get(p.id)!; return !isPhoto(p) || Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.w - q.w), Math.abs(p.h - q.h)) < 3; });
    return intact ? same : repack(board);
  } catch {
    return null;
  }
}
