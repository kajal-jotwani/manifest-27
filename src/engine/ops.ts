import { heightOf, sizeKey } from './formats';
import { withEdge } from './frame';
import { dropInto, GAP, holds, pack, place, type Area, type PackOptions } from './grid';
import { clamp, newId } from './math';
import { scatter } from './scatter';
import { bounds, keepInside, settle } from './settle';
import { isPhoto, isTop, UNIT, type Arrangement, type Board, type Edge, type FormatId, type LayoutId, type PhotoPiece, type Piece, type Place, type SheetId, type TopPiece } from './types';

/** Every function here takes a board and returns a new one. Nothing is ever changed in place. */

const areaOf = (b: Board): Area => ({ height: heightOf(b), gap: b.gaps ? GAP : 0 });
const tiles = (b: Board) => b.pieces.filter(isPhoto);
/** In the grid, words, cards and tape sit on top of the pictures. On a free board, whatever order was chosen stands. */
const ordered = (pieces: Piece[], snap = true): Piece[] => (snap ? [...pieces.filter(isPhoto), ...pieces.filter(isTop)] : pieces);

/** Put a new piece into the stack: a picture just above the other pictures, anything else on top of everything. */
function stacked(b: Board, piece: Piece, above?: string): Piece[] {
  if (b.snap) return ordered([...b.pieces, piece]);
  const at = above ? b.pieces.findIndex((p) => p.id === above) : isPhoto(piece) ? b.pieces.findLastIndex(isPhoto) : b.pieces.length - 1;
  return [...b.pieces.slice(0, at + 1), piece, ...b.pieces.slice(at + 1)];
}

function packed(b: Board, how: PackOptions = {}): Board {
  if (!b.snap) return b;
  const { columns, places } = pack(tiles(b), areaOf(b), b.columns, { tidy: b.auto, ...how });
  return { ...b, columns, pieces: ordered(b.pieces.map((p) => (isPhoto(p) ? { ...p, ...places[p.id]!, edge: 'none' } : p))) };
}

/** Template cards are placed on a board this tall, then carried to whatever size is open. */
export const DRAFT_HEIGHT = 720;

/** Carry words and cards to a board of another shape, keeping their share of the space. */
function carryTops(tops: TopPiece[], from: number, to: number, before?: TopPiece[]): TopPiece[] {
  const grow = Math.sqrt(to / from);
  return settle(
    tops.map((p) => {
      // Growing stops at two thirds of the board. Something already wider was made that way.
      const f = Math.min(grow, Math.max(1, (UNIT * 0.66) / p.w));
      return { ...p, y: (p.y * to) / from, w: p.w * f, h: p.h * f };
    }),
    to,
    before,
  );
}

export interface Recipe {
  name: string;
  layout: LayoutId;
  paper: string;
  seed: number;
  photos: Omit<PhotoPiece, keyof Place | 'id' | 'edge' | 'kind'>[];
  /** Placed on a draft board 1000 × 720. */
  tops: TopPiece[];
}

export function compose(recipe: Recipe, size: Pick<Board, 'format' | 'sheet'>): Board {
  const snap = recipe.layout === 'grid' || recipe.layout === 'journal', height = heightOf(size);
  const photos: PhotoPiece[] = recipe.photos.map((p, i) => ({ ...p, kind: 'photo', id: `${recipe.seed}-${i}`, edge: 'none', x: 500, y: height / 2, w: 200, h: 200 * p.a, r: 0 }));
  const board: Board = {
    id: newId(), name: recipe.name, format: size.format, sheet: size.sheet, layout: recipe.layout, paper: recipe.paper, pattern: 'plain',
    snap, gaps: recipe.layout === 'journal', auto: true, seed: recipe.seed, columns: [], memory: {},
    pieces: [...(snap ? photos : scatter(photos, height, recipe.layout as 'collage' | 'polaroid', recipe.seed)), ...carryTops(recipe.tops, DRAFT_HEIGHT, height)],
  };
  return packed(board);
}

export function blank(size: Pick<Board, 'format' | 'sheet'>, name = 'My 2027'): Board {
  return compose({ name, layout: 'grid', paper: '#f4efe9', seed: 1, photos: [], tops: [] }, size);
}

const look = (p: Piece): string =>
  p.kind === 'photo' ? `${p.src} ${p.edge}` : p.kind === 'text' ? `${p.style} ${p.text}` : p.kind === 'card' ? p.card : p.tape;

const arrangement = (b: Board): Arrangement => ({
  places: Object.fromEntries(b.pieces.map((p) => [p.id, { x: p.x, y: p.y, w: p.w, h: p.h, r: p.r, look: look(p) }])),
  columns: b.columns, snap: b.snap,
});

/** Put a piece back where it was at this size. If it shows something else by now, only the spot is kept. */
function restored<T extends Piece>(p: T, then: Arrangement['places'][string], now: T, height: number): T {
  const { look: was, ...spot } = then;
  if (was === look(p)) return { ...p, ...spot };
  if (isPhoto(p)) return { ...p, ...spot, h: (spot.w * p.h) / p.w };
  return keepInside({ ...now, x: spot.x, y: spot.y, r: spot.r }, height);
}

/** Where the photos of a loose board would sit if nobody had touched them: its grid, or its deal. */
function untouched(b: Board, size: Board): [before: Record<string, Place>, after: Record<string, Place>, columns: string[][]] {
  const photos = tiles(b), byId = (list: PhotoPiece[]) => Object.fromEntries(list.map((p) => [p.id, p]));
  const here = new Set(photos.map((p) => p.id)), columns = b.columns.map((c) => c.filter((id) => here.has(id))).filter((c) => c.length);
  if (columns.length) {
    const inGrid = new Set(columns.flat()), own = photos.filter((p) => inGrid.has(p.id)), next = pack(own, areaOf(size));
    return [place(columns, own, areaOf(b)), next.places, next.columns];
  }
  if (b.layout !== 'collage' && b.layout !== 'polaroid') return [{}, {}, []];
  const own = photos.filter((p) => b.auto || p.id.startsWith(`${b.seed}-`)).sort((p, q) => p.id.localeCompare(q.id, 'en', { numeric: true }));
  const deal = (height: number) => byId(scatter(own, height, b.layout as 'collage' | 'polaroid', b.seed, true));
  return [deal(heightOf(b)), deal(heightOf(size)), []];
}

const isHome = (p: Place, cell?: Place) => !!cell && Math.abs(p.x - cell.x) < cell.w / 2 && Math.abs(p.y - cell.y) < cell.h / 2;

/** Carry loose photos to another size: the ones still near their place go to their new place, nudges and all. */
function carryPhotos(b: Board, size: Board): { photos: PhotoPiece[]; columns: string[][] } {
  const photos = tiles(b), from = heightOf(b), to = heightOf(size), grow = Math.sqrt(to / from);
  const [before, after, columns] = untouched(b, size);
  const near = b.auto || photos.filter((p) => isHome(p, before[p.id])).length >= photos.length * 0.6;
  return {
    columns: near ? columns : [],
    photos: photos.map((p) => {
      const was = before[p.id], now = after[p.id], box = bounds(p);
      const whole = p.x >= box.w / 2 && p.x <= UNIT - box.w / 2 && p.y >= box.h / 2 && p.y <= from - box.h / 2;
      if (b.auto && now) return { ...p, x: now.x, y: now.y, w: now.w, h: now.h, r: now.r };
      if (near && was && now && isHome(p, was)) {
        const fx = now.w / was.w, fy = now.h / was.h;
        return { ...p, x: now.x + (p.x - was.x) * fx, y: now.y + (p.y - was.y) * fy, w: p.w * fx, h: p.h * fy, r: p.r - was.r + now.r };
      }
      const f = Math.min(grow, Math.max(1, (UNIT * 1.1) / p.w)), moved = { ...p, y: (p.y * to) / from, w: p.w * f, h: p.h * f };
      return whole ? keepInside(moved, to, 0) : moved;
    }),
  };
}

/**
 * Move the board to another size. Whatever was arranged at that size before comes back; the rest is
 * carried over to fit.
 */
export function resize(b: Board, next: { format?: FormatId; sheet?: SheetId }): Board {
  const size = { ...b, format: next.format ?? b.format, sheet: next.sheet ?? b.sheet };
  // The size it already is: the same board, so pressing the chosen size again is not a change to undo.
  if (size.format === b.format && size.sheet === b.sheet) return b;
  if (sizeKey(size) === sizeKey(b)) return size;
  const from = heightOf(b), to = heightOf(size), memory = { ...b.memory, [sizeKey(b)]: arrangement(b) }, kept = memory[sizeKey(size)];
  const same = Math.abs(Math.log(to / from)) < 0.02, tops = b.pieces.filter(isTop);
  // A5, A4 and A3 are the same shape, give or take a hair, so nothing needs to move.
  const carried = same ? tops.map((p) => ({ ...p, y: (p.y * to) / from })) : carryTops(tops, from, to, tops);
  const put = <T extends Piece>(p: T, now: T): T => { const then = kept?.places[p.id]; return then ? restored(p, then, now, to) : now; };
  const onTop = tops.map((p, i) => put(p, carried[i]!));

  if (b.snap) {
    const columns = kept?.snap ? kept.columns : same ? b.columns : [];
    return packed({ ...size, memory, columns, pieces: [...tiles(b), ...onTop] }, { keep: holds(columns, tiles(b)) });
  }
  const loose = same ? { photos: tiles(b).map((p) => ({ ...p, y: (p.y * to) / from })), columns: b.columns } : carryPhotos(b, size), back = kept && !kept.snap;
  const moved = new Map<string, Piece>([...tiles(b).map((p, i) => [p.id, back ? put(p, loose.photos[i]!) : loose.photos[i]!] as const), ...onTop.map((p) => [p.id, p] as const)]);
  // The stack keeps its order at every size.
  return { ...size, memory, columns: back ? kept.columns : loose.columns, pieces: b.pieces.map((p) => moved.get(p.id)!) };
}

export function setSnap(b: Board, snap: boolean): Board {
  if (!snap) return { ...b, snap, auto: false };
  const photos = tiles(b), here = new Set(photos.map((p) => p.id));
  let columns = b.columns.map((c) => c.filter((id) => here.has(id))).filter((c) => c.length);
  const cells = columns.length ? { ...placesOf(b), ...place(columns, photos, areaOf(b)) } : {}, listed = new Set(columns.flat()), strays = photos.filter((p) => !listed.has(p.id) || !isHome(p, cells[p.id]));
  // Switching back on keeps the arrangement. Pictures that were carried off are dropped in where they lie.
  if (strays.length > photos.length * 0.4) columns = [];
  else for (const p of strays) columns = dropInto(columns, cells, p.id, p.x, p.y);
  return packed({ ...b, snap, columns, pieces: b.pieces.map((p) => (isPhoto(p) ? { ...p, r: 0 } : p)) }, { keep: !strays.length && holds(columns, photos) });
}

/** Pack a board by the columns it came with and change nothing else about them. */
export const asArranged = (b: Board): Board => packed(b, { keep: holds(b.columns, tiles(b)) });

/** Pack a board again because its pictures are no longer the ones it was arranged for. */
export const repack = (b: Board): Board => packed(b, { tidy: true });

export const setGaps = (b: Board, gaps: boolean): Board => asArranged({ ...b, gaps });

/** Give a new photo a sensible size on a free board. */
export function looseSize(b: Board, a: number): { w: number; h: number } {
  const w = 250 * Math.sqrt(heightOf(b) / DRAFT_HEIGHT) * Math.min(1, Math.sqrt(1.2 / a));
  return { w, h: w * a };
}

export function addPhoto(b: Board, photo: { src: string; a: number }, at?: { x: number; y: number }, id = newId()): { board: Board; id: string } {
  const n = b.pieces.length, height = heightOf(b);
  const a = clamp(photo.a, 0.4, 2.5), spot = at ?? { x: 500 + ((n * 7) % 5 - 2) * 45, y: height / 2 + ((n * 3) % 5 - 2) * 40 };
  const piece: PhotoPiece = { kind: 'photo', id, src: photo.src, a, edge: 'none', ...spot, ...looseSize(b, a), r: 0 };
  let columns = b.columns;
  if (b.snap && at && columns.length) columns = dropInto(columns, placesOf(b), id, at.x, at.y);
  return { id, board: packed({ ...b, columns, auto: b.snap && b.auto && !at, pieces: stacked(b, piece) }, { pinned: at && id }) };
}

export function addTop(b: Board, top: TopPiece): Board {
  return { ...b, pieces: [...b.pieces, top] };
}

const placesOf = (b: Board): Record<string, Place> => Object.fromEntries(b.pieces.map((p) => [p.id, p]));

export function patch(b: Board, id: string, change: Partial<Place> & { flip?: boolean }): Board {
  return { ...b, auto: false, pieces: b.pieces.map((p) => (p.id === id ? { ...p, ...change } : p)) };
}

/** Put a packed photo down at a point and let its neighbours make room. */
export function dropPhoto(b: Board, id: string, x: number, y: number): Board {
  const columns = dropInto(b.columns, placesOf(b), id, x, y);
  return columns === b.columns ? b : packed({ ...b, columns, auto: false }, { pinned: id });
}

/** Move a packed photo one step through the grid with the keyboard. */
export function stepPhoto(b: Board, id: string, dx: number, dy: number): Board {
  const n = b.columns.findIndex((c) => c.includes(id)), column = b.columns[n];
  if (!column) return b;
  const me = placesOf(b)[id]!, i = column.indexOf(id);
  if (dy) {
    const other = column[i + dy];
    return other ? packed({ ...b, auto: false, columns: b.columns.map((c, m) => (m === n ? c.map((o) => (o === id ? other : o === other ? id : o)) : c)) }, { pinned: id }) : b;
  }
  const beside = b.columns[n + dx];
  if (!beside) return b;
  const places = placesOf(b), other = beside.reduce((p, q) => (Math.abs(places[q]!.y - me.y) < Math.abs(places[p]!.y - me.y) ? q : p));
  return packed({ ...b, auto: false, columns: b.columns.map((c) => c.map((o) => (o === id ? other : o === other ? id : o))) }, { pinned: id });
}

export function remove(b: Board, id: string): Board {
  return packed({ ...b, pieces: b.pieces.filter((p) => p.id !== id) });
}

export function duplicate(b: Board, id: string): { board: Board; id: string } {
  const p = b.pieces.find((q) => q.id === id);
  if (!p) return { board: b, id };
  const copy = keepInside({ ...p, id: newId(), x: p.x + 36, y: p.y + 36 }, heightOf(b), -Math.min(p.w, p.h) / 2);
  return { id: copy.id, board: packed({ ...b, pieces: stacked(b, copy, id) }) };
}

/** Swap the picture inside a piece. On a free board the piece keeps its place, size and edge. */
export function replacePhoto(b: Board, id: string, photo: { src: string; a: number }): Board {
  return packed({ ...b, pieces: b.pieces.map((p) => (p.id === id && isPhoto(p) ? { ...p, src: photo.src, a: clamp(photo.a, 0.4, 2.5), flip: false } : p)) });
}

export function setEdge(b: Board, id: string, edge: Edge): Board {
  return { ...b, pieces: b.pieces.map((p) => (p.id === id && isPhoto(p) ? withEdge(p, edge) : p)) };
}

const overlap = (p: Place, q: Place): boolean => {
  const a = bounds(p), c = bounds(q);
  return Math.abs(p.x - q.x) * 2 < a.w + c.w && Math.abs(p.y - q.y) * 2 < a.h + c.h;
};

/**
 * Change what sits in front of what. `front` and `back` go all the way; `up` and `down` go past the next
 * piece that actually covers this one, so every press shows. On a free board any piece can go over any
 * other, pictures over words included. In the grid, pictures stay under words, cards and tape.
 */
export function restack(b: Board, id: string, where: 'front' | 'back' | 'up' | 'down'): Board {
  const i = b.pieces.findIndex((q) => q.id === id), p = b.pieces[i];
  if (!p) return b;
  const rest = b.pieces.filter((q) => q !== p);
  let at = where === 'front' ? rest.length : where === 'back' ? 0 : -1;
  if (at < 0) {
    // In the grid a word can only pass words, and a picture only pictures: reaching the other kind is the end.
    const step = where === 'up' ? 1 : -1, passable = (q: Piece) => !b.snap || isPhoto(q) === isPhoto(p);
    let j = i + step;
    while (b.pieces[j] && passable(b.pieces[j]!) && !overlap(p, b.pieces[j]!)) j += step;
    if (!b.pieces[j] || !passable(b.pieces[j]!)) return b;
    at = j;
  }
  const next = ordered([...rest.slice(0, at), p, ...rest.slice(at)], b.snap);
  return next.every((q, n) => q === b.pieces[n]) ? b : { ...b, auto: false, pieces: next };
}
