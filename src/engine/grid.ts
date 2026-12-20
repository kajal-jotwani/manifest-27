import { clamp, sum } from './math';
import { UNIT, type Place } from './types';

/**
 * The tight grid.
 *
 * Photos are split into columns. Inside a column every photo keeps its own shape relative to its
 * neighbours and the column is exactly as tall as the board, which fixes how wide it wants to be.
 * Scaling all the columns by one shared factor `k` then makes them exactly as wide as the board.
 * The board is always filled to the edge, and `k` is the only distortion: each photo is cropped by
 * that one small factor. Choosing the columns is a search for the split where `k` is closest to 1.
 */
export interface Tile {
  id: string;
  /** Natural height divided by width. */
  a: number;
}

export interface Packed {
  columns: string[][];
  places: Record<string, Place>;
}

export interface Area {
  /** Board height in board units. */
  height: number;
  gap: number;
}

export const GAP = 14;
const MAX_COLUMNS = 10;
/** How much worse than the best split an arrangement may be before it is dealt again. */
const TOLERANCE = 0.5;

type Shape = (id: string) => number;

/**
 * Photos with words written on them. They show a wish, so each should cover more of the board than an
 * average photo does: `aim` times the average, less when most photos have words on them.
 */
interface Big {
  ids: ReadonlySet<string>;
  aim: number;
}
const NONE: Big = { ids: new Set(), aim: 0 };
/** How much a captioned photo that is half the size it should be counts against a split, next to the crop. */
const WEIGHT = 1;
export const bigOnes = (ids: ReadonlySet<string>, photos: number): Big => ({ ids, aim: Math.min(1.4, (0.85 * photos) / Math.max(1, ids.size)) });
/** Per column, how many photos have words on them and their summed shape. */
const bigsIn = (columns: string[][], big: Big, shape: Shape): { n: number[]; a: number[] } =>
  ({ n: columns.map((c) => c.filter((id) => big.ids.has(id)).length), a: columns.map((c) => sum(c.filter((id) => big.ids.has(id)).map(shape))) });

function widths(columns: string[][], shape: Shape, { height, gap }: Area): { w: number[]; k: number } {
  const w = columns.map((c) => Math.max(1, height - gap * (c.length + 1)) / sum(c.map(shape)));
  return { w, k: (UNIT - gap * (columns.length + 1)) / sum(w) };
}

/**
 * Lower is better: crop first, then lopsided columns, then slivers nobody can make out.
 * A column only matters through its summed shape and its number of photos, so the search below can
 * try thousands of splits by adjusting two totals.
 */
function score(shapeSum: number[], count: number[], { height, gap }: Area, bigs?: { n: number[]; a: number[] }, aim = 0): number {
  const n = shapeSum.length;
  let total = 0, widest = 0, thinnest = Infinity;
  for (let i = 0; i < n; i++) {
    const w = Math.max(1, height - gap * (count[i]! + 1)) / shapeSum[i]!;
    total += w;
    if (w > widest) widest = w;
    if (w < thinnest) thinnest = w;
  }
  const k = (UNIT - gap * (n + 1)) / total, lopsided = widest / thinnest, sliver = Math.max(0, 0.6 - (thinnest * n * k) / UNIT);
  let small = 0;
  if (bigs) {
    // A photo is its shape times the column width, tall, and the column width times k, wide.
    let photos = 0;
    for (let i = 0; i < n; i++) photos += count[i]!;
    const want = (aim * UNIT * height) / photos;
    for (let i = 0; i < n; i++) if (bigs.n[i]) {
      const w = Math.max(1, height - gap * (count[i]! + 1)) / shapeSum[i]!, area = (bigs.a[i]! / bigs.n[i]!) * w * w * k;
      if (area < want) small += WEIGHT * bigs.n[i]! * Math.log(want / area);
    }
  }
  return 3 * Math.abs(Math.log(k)) + 0.1 * (lopsided - 1) + 0.4 * Math.max(0, lopsided - 2.2) + 1.5 * sliver + small;
}

export function cost(columns: string[][], shape: Shape, area: Area, big: Big = NONE): number {
  return columns.length ? score(columns.map((c) => sum(c.map(shape))), columns.map((c) => c.length), area, big.ids.size ? bigsIn(columns, big, shape) : undefined, big.aim) : 0;
}

/** Hill-climb over single moves and swaps. The photo in `pinned` stays in the column it is in. */
function improve(start: string[][], shape: Shape, area: Area, pinned?: string, big: Big = NONE): string[][] {
  const columns = start.map((c) => [...c]), sums = columns.map((c) => sum(c.map(shape))), counts = columns.map((c) => c.length);
  const bigs = big.ids.size ? bigsIn(columns, big, shape) : undefined, isBig = (id: string) => (big.ids.has(id) ? 1 : 0);
  const rate = () => score(sums, counts, area, bigs, big.aim);
  let best = rate();
  for (let step = 0; step < 60; step++) {
    let found = best - 1e-4, pick: [from: number, i: number, to: number, j: number] | null = null;
    for (let from = 0; from < columns.length; from++) for (let i = 0; i < columns[from]!.length; i++) {
      const id = columns[from]![i]!, a = shape(id), heavy = isBig(id);
      if (id === pinned) continue;
      for (let to = 0; to < columns.length; to++) {
        if (to === from) continue;
        const fromSum = sums[from]!, toSum = sums[to]!;
        if (counts[from]! > 1) {
          sums[from] = fromSum - a; sums[to] = toSum + a; counts[from]!--; counts[to]!++;
          if (bigs && heavy) { bigs.n[from]!--; bigs.n[to]!++; bigs.a[from]! -= a; bigs.a[to]! += a; }
          const c = rate();
          if (c < found) { found = c; pick = [from, i, to, -1]; }
          counts[from]!++; counts[to]!--;
          if (bigs && heavy) { bigs.n[from]!++; bigs.n[to]!--; bigs.a[from]! += a; bigs.a[to]! -= a; }
        }
        if (to > from) for (let j = 0; j < columns[to]!.length; j++) {
          const other = columns[to]![j]!, b = shape(other), change = isBig(other) - heavy;
          // Two photos of the same shape only swap places when one has words on it and the other has not.
          if (other === pinned || (a === b && !change)) continue;
          sums[from] = fromSum - a + b; sums[to] = toSum - b + a;
          // What has words on it, by count and by shape, that moves from `to` into `from`.
          const inA = isBig(other) * b - heavy * a;
          if (bigs && (heavy || isBig(other))) { bigs.n[from]! += change; bigs.n[to]! -= change; bigs.a[from]! += inA; bigs.a[to]! -= inA; }
          const c = rate();
          if (c < found) { found = c; pick = [from, i, to, j]; }
          if (bigs && (heavy || isBig(other))) { bigs.n[from]! -= change; bigs.n[to]! += change; bigs.a[from]! -= inA; bigs.a[to]! += inA; }
        }
        sums[from] = fromSum; sums[to] = toSum;
      }
    }
    if (!pick) break;
    const [from, i, to, j] = pick, id = columns[from]![i]!;
    if (j < 0) { columns[from]!.splice(i, 1); columns[to]!.splice(Math.min(i, columns[to]!.length), 0, id); }
    else { columns[from]![i] = columns[to]![j]!; columns[to]![j] = id; }
    for (const n of [from, to]) {
      sums[n] = sum(columns[n]!.map(shape)); counts[n] = columns[n]!.length;
      if (bigs) { const mine = columns[n]!.filter((o) => big.ids.has(o)); bigs.n[n] = mine.length; bigs.a[n] = sum(mine.map(shape)); }
    }
    best = found;
  }
  return columns;
}

/** Deal the photos into columns from nothing: every sensible number of columns, from a few different starts. */
export function deal(tiles: Tile[], area: Area, big: Big = NONE): string[][] {
  if (!tiles.length) return [];
  const shape = shapes(tiles), bySize = [...tiles].sort((p, q) => q.a - p.a), starts = [tiles, bySize, [...bySize].reverse(), tiles.filter((_, i) => i % 2).concat(tiles.filter((_, i) => i % 2 === 0))];
  let best: string[][] = [], bestCost = Infinity;
  for (let count = 1; count <= Math.min(MAX_COLUMNS, tiles.length); count++) for (const order of starts) {
    const columns: string[][] = Array.from({ length: count }, () => []), filled = Array<number>(count).fill(0);
    for (const tile of order) {
      const shortest = filled.indexOf(Math.min(...filled));
      columns[shortest]!.push(tile.id);
      filled[shortest]! += shape(tile.id);
    }
    const tuned = improve(columns, shape, area, undefined, big), c = cost(tuned, shape, area, big);
    if (c < bestCost - 1e-6) { bestCost = c; best = tuned; }
  }
  return mixed(best, tiles);
}

/** Within a column the order is free, so put the photos back in the order they were given. */
function mixed(columns: string[][], tiles: Tile[]): string[][] {
  const rank = new Map(tiles.map((t, i) => [t.id, i]));
  return columns.map((c, n) => { const sorted = [...c].sort((p, q) => rank.get(p)! - rank.get(q)!); return n % 2 ? sorted.reverse() : sorted; });
}

function shapes(tiles: Tile[]): Shape {
  const map = new Map(tiles.map((t) => [t.id, clamp(t.a, 0.45, 2.2)]));
  return (id) => map.get(id) ?? 1;
}

/** Drop ids that are gone, add ids that are new, and lose empty columns. */
function reconcile(columns: string[][], tiles: Tile[], area: Area, big: Big): string[][] {
  const known = new Set(tiles.map((t) => t.id)), seen = new Set<string>(), shape = shapes(tiles);
  let kept = columns.map((c) => c.filter((id) => known.has(id) && !seen.has(id) && seen.add(id))).filter((c) => c.length);
  for (const tile of tiles) {
    if (seen.has(tile.id)) continue;
    const options = kept.map((_, n) => kept.map((c, i) => (i === n ? [...c, tile.id] : c)));
    if (kept.length < MAX_COLUMNS) options.push([...kept, [tile.id]]);
    kept = options.reduce((a, b) => (cost(b, shape, area, big) < cost(a, shape, area, big) ? b : a));
  }
  return kept;
}

export function place(columns: string[][], tiles: Tile[], area: Area): Record<string, Place> {
  const shape = shapes(tiles), { w, k } = widths(columns, shape, area), { gap } = area;
  const places: Record<string, Place> = {};
  let x = gap;
  columns.forEach((column, n) => {
    const cell = w[n]! * k;
    let y = gap;
    for (const id of column) {
      const h = shape(id) * w[n]!;
      places[id] = { x: x + cell / 2, y: y + h / 2, w: cell, h, r: 0 };
      y += h + gap;
    }
    x += cell + gap;
  });
  return places;
}

/** The same photos are packed again on every movement of a drag, so the last answer is kept. */
let remembered = { key: '', cost: 0 };
const keyOf = (tiles: Tile[], area: Area, big: Big) => `${area.height}/${area.gap}/${tiles.map((t) => `${t.id}:${t.a}${big.ids.has(t.id) ? '*' : ''}`).join()}`;
function idealCost(tiles: Tile[], area: Area, big: Big): number {
  const key = keyOf(tiles, area, big);
  if (remembered.key !== key) remembered = { key, cost: cost(deal(tiles, area, big), shapes(tiles), area, big) };
  return remembered.cost;
}

export interface PackOptions {
  /** A photo someone has just put down: wherever it was dropped, it stays in that column. */
  pinned?: string;
  /** Use the columns exactly as they are. For arrangements that were already accepted once. */
  keep?: boolean;
  /** Nobody has arranged this board by hand yet, so it may be tidied for a smaller gain. */
  tidy?: boolean;
  /** Photos with words on them, which are given more room. */
  big?: ReadonlySet<string>;
}

/** Pack the photos, keeping as much of the existing arrangement as still works. */
export function pack(tiles: Tile[], area: Area, columns: string[][] = [], { pinned, keep, tidy, big: ids }: PackOptions = {}): Packed {
  if (!tiles.length) return { columns: [], places: {} };
  const shape = shapes(tiles), here = new Set(tiles.map((t) => t.id)), big = ids?.size ? bigOnes(new Set([...ids].filter((id) => here.has(id))), tiles.length) : NONE;
  let next = columns.length ? reconcile(columns, tiles, area, big) : deal(tiles, area, big);
  // A fresh deal is the best split there is, so the first drag on this board need not work it out again.
  if (!columns.length) remembered = { key: keyOf(tiles, area, big), cost: cost(next, shape, area, big) };
  if (columns.length && !keep) {
    const ideal = idealCost(tiles, area, big);
    if (cost(next, shape, area, big) > ideal + (tidy && !pinned ? TOLERANCE / 3 : TOLERANCE)) next = improve(next, shape, area, pinned, big);
    if (!pinned && cost(next, shape, area, big) > ideal + TOLERANCE) next = deal(tiles, area, big);
  }
  return { columns: next, places: place(next, tiles, area) };
}

/** Whether the columns hold exactly these photos, each of them once. */
export function holds(columns: string[][], tiles: Tile[]): boolean {
  const ids = columns.flat();
  return ids.length === tiles.length && new Set(ids).size === ids.length && tiles.every((t) => ids.includes(t.id));
}

/**
 * Where a photo lands when it is dropped at (x, y). Over the middle of another photo the two trade
 * places; near its top or bottom edge, the photo slips in between.
 */
export function dropInto(columns: string[][], places: Record<string, Place>, id: string, x: number, y: number): string[][] {
  let target = -1, nearest = Infinity;
  columns.forEach((column, n) => {
    const first = places[column[0] ?? ''];
    if (!first) return;
    const away = Math.max(0, Math.abs(x - first.x) - first.w / 2);
    if (away < nearest) { nearest = away; target = n; }
  });
  if (target < 0) return [[id]];
  const column = columns[target]!;
  const miss = (other: string) => Math.max(0, Math.abs(y - places[other]!.y) - places[other]!.h / 2);
  const over = column.reduce((a, b) => (miss(b) < miss(a) ? b : a));
  if (over === id) return columns;
  const exists = columns.some((c) => c.includes(id)), at = places[over]!, from = (y - at.y) / at.h;
  if (exists && Math.abs(from) < 0.3) return columns.map((c) => c.map((o) => (o === over ? id : o === id ? over : o)));
  return columns
    .map((c, n) => {
      const rest = c.filter((o) => o !== id);
      if (n !== target) return rest;
      const i = rest.indexOf(over) + (from > 0 ? 1 : 0);
      return [...rest.slice(0, i), id, ...rest.slice(i)];
    })
    .filter((c) => c.length);
}
