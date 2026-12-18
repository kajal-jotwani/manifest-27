import { describe, expect, it } from 'vitest';
import { FORMAT_IDS, heightOf, SHEET_IDS } from '../src/engine/formats';
import { innerAspect } from '../src/engine/frame';
import { GAP, pack } from '../src/engine/grid';
import { rng } from '../src/engine/math';
import { addPhoto, addTop, compose, dropPhoto, duplicate, patch, remove, replacePhoto, resize, restack, setEdge, setGaps, setSnap, stepPhoto, type Recipe } from '../src/engine/ops';
import { bounds } from '../src/engine/settle';
import { isPhoto, isTop, type Board, type FormatId, type LayoutId, type SheetId } from '../src/engine/types';

const recipe = (count: number, layout: LayoutId = 'grid', seed = 3): Recipe => {
  const random = rng(seed * 101 + count), shapes = [0.6, 0.67, 0.75, 1, 1.33, 1.5, 1.6];
  return {
    name: 'Test', layout, paper: '#f4efe9', seed,
    photos: Array.from({ length: count }, (_, i) => ({ src: `photo-${i}`, a: shapes[Math.floor(random() * shapes.length)]! })),
    tops: [[300, 290, 170, 170], [620, 190, 140, 140], [670, 590, 270, 60], [880, 420, 130, 170], [130, 600, 200, 150]].map(([x, y, w, h], i) => ({ kind: 'card', id: `card-${i}`, card: 'yes', x: x!, y: y!, w: w!, h: h!, r: 0 })),
  };
};
const SIZES: { format: FormatId; sheet: SheetId }[] = [...FORMAT_IDS.filter((f) => f !== 'paper').map((format) => ({ format, sheet: 'a4' as const })), ...SHEET_IDS.map((sheet) => ({ format: 'paper' as const, sheet }))];
const photos = (b: Board) => b.pieces.filter(isPhoto);
const spots = (b: Board) => b.pieces.map(({ id, x, y, w, h, r }) => [id, ...[x, y, w, h, r].map((n) => Math.round(n * 100) / 100)]).sort();

/** The photos cover the board exactly once: their areas add up, and no two of them overlap. */
function expectFilled(b: Board) {
  const gap = b.gaps ? GAP : 0, H = heightOf(b), list = photos(b);
  let area = 0;
  for (const p of list) {
    area += (p.w + gap) * (p.h + gap);
    expect(p.x - p.w / 2).toBeGreaterThanOrEqual(gap - 0.01);
    expect(p.x + p.w / 2).toBeLessThanOrEqual(1000 - gap + 0.01);
    expect(p.y - p.h / 2).toBeGreaterThanOrEqual(gap - 0.01);
    expect(p.y + p.h / 2).toBeLessThanOrEqual(H - gap + 0.01);
  }
  expect(area).toBeCloseTo((1000 - gap) * (H - gap), 0);
  list.forEach((p, i) => list.slice(i + 1).forEach((q) => {
    const apart = Math.abs(p.x - q.x) >= (p.w + q.w) / 2 - 0.01 || Math.abs(p.y - q.y) >= (p.h + q.h) / 2 - 0.01;
    expect(apart).toBe(true);
  }));
}

describe('the tight grid', () => {
  it.each([1, 2, 3, 7, 16, 24, 40])('fills every size to the edges with %i photos', (count) => {
    for (const size of SIZES) for (const layout of ['grid', 'journal'] as const) expectFilled(compose(recipe(count, layout), size));
  });
  it('barely crops the photos once there are enough to choose from', () => {
    const crops: number[] = [];
    for (const size of SIZES) for (let seed = 1; seed < 12; seed++) for (const count of [14, 17, 24]) {
      const b = compose(recipe(count, 'grid', seed), size), [p] = photos(b), widths = b.columns.map((c) => photos(b).find((q) => q.id === c[0])!.w);
      crops.push(Math.abs(Math.log(p!.h / p!.w / p!.a)));
      expect(Math.max(...widths) / Math.min(...widths)).toBeLessThan(3.6);
    }
    crops.sort((a, b) => a - b);
    expect(crops[Math.floor(crops.length / 2)]).toBeLessThan(0.06);
    expect(crops[Math.floor(crops.length * 0.95)]).toBeLessThan(0.25);
    expect(crops.at(-1)).toBeLessThan(0.36);
  });
  it('gives the same answer every time', () => {
    const a = compose(recipe(17), SIZES[0]!), b = compose(recipe(17), SIZES[0]!);
    expect(spots(a)).toEqual(spots(b));
  });
  it('copes with no photos at all', () => {
    expect(pack([], { height: 700, gap: 0 })).toEqual({ columns: [], places: {} });
  });
  it('stays quick enough to re-pack while dragging', () => {
    const b = compose(recipe(40), SIZES[1]!), [first] = photos(b), start = performance.now();
    dropPhoto(b, first!.id, 500, 500);
    for (let i = 0; i < 60; i++) dropPhoto(b, first!.id, (i * 97) % 1000, (i * 131) % heightOf(b));
    expect((performance.now() - start) / 60).toBeLessThan(16);
  });
});

describe('moving photos in the grid', () => {
  it('keeps every photo and stays full wherever one is dropped', () => {
    const b = compose(recipe(17), { format: 'pin', sheet: 'a4' }), random = rng(9);
    for (let i = 0; i < 80; i++) {
      const p = photos(b)[Math.floor(random() * 17)]!, next = dropPhoto(b, p.id, random() * 1000, random() * heightOf(b));
      expect(next.columns.flat().sort()).toEqual(b.columns.flat().sort());
      expectFilled(next);
    }
  });
  it('swaps with the photo under the middle of the drop', () => {
    const b = compose(recipe(17), { format: 'pin', sheet: 'a4' }), [p, q] = [photos(b)[0]!, photos(b)[9]!], next = dropPhoto(b, p.id, q.x, q.y);
    const where = (c: string[][], id: string) => c.findIndex((col) => col.includes(id));
    expect(where(next.columns, p.id)).toBe(where(b.columns, q.id));
  });
  it('leaves things alone when a photo is put back where it was', () => {
    const b = compose(recipe(17), { format: 'pin', sheet: 'a4' }), p = photos(b)[4]!;
    expect(dropPhoto(b, p.id, p.x, p.y)).toBe(b);
  });
  it('can be added, copied, replaced, stepped and removed', () => {
    let b = compose(recipe(8), { format: 'laptop', sheet: 'a4' });
    const added = addPhoto(b, { src: 'new', a: 1.5 }, { x: 700, y: 200 });
    b = added.board;
    expect(photos(b)).toHaveLength(9);
    expectFilled(b);
    b = duplicate(b, added.id).board;
    b = replacePhoto(b, added.id, { src: 'newer', a: 0.5 });
    expectFilled(b);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { b = stepPhoto(b, added.id, dx, dy); expectFilled(b); }
    for (const p of photos(b)) b = remove(b, p.id);
    expect(photos(b)).toHaveLength(0);
  });
});

describe('one board, every size', () => {
  it('treats the size it already is as no change', () => {
    const b = compose(recipe(12), SIZES[0]!);
    expect(resize(b, { format: b.format })).toBe(b);
    expect(resize(b, { format: b.format, sheet: b.sheet })).toBe(b);
    expect(resize(b, { sheet: b.sheet === 'a4' ? 'a3' : 'a4' })).not.toBe(b);
  });
  it('keeps every piece, and keeps words whole and on the board', () => {
    for (const layout of ['grid', 'journal', 'collage', 'polaroid'] as const) {
      let b = compose(recipe(16, layout), SIZES[0]!);
      for (const size of SIZES) {
        b = resize(b, size);
        expect(b.pieces).toHaveLength(21);
        for (const p of b.pieces.filter(isTop)) {
          const box = bounds(p);
          expect(p.x - box.w / 2).toBeGreaterThanOrEqual(-0.5);
          expect(p.x + box.w / 2).toBeLessThanOrEqual(1000.5);
          expect(p.y - box.h / 2).toBeGreaterThanOrEqual(-0.5);
          expect(p.y + box.h / 2).toBeLessThanOrEqual(heightOf(b) + 0.5);
          expect(p.h / p.w).toBeCloseTo(recipe(1).tops.find((t) => t.id === p.id)!.h / recipe(1).tops.find((t) => t.id === p.id)!.w, 3);
        }
      }
    }
  });
  it('does not let cards cover each other', () => {
    for (const size of SIZES) {
      const tops = compose(recipe(16), size).pieces.filter(isTop);
      tops.forEach((p, i) => tops.slice(i + 1).forEach((q) => expect(Math.abs(p.x - q.x) >= (p.w + q.w) / 2 - 1 || Math.abs(p.y - q.y) >= (p.h + q.h) / 2 - 1).toBe(true)));
    }
  });
  it('remembers how a size was arranged', () => {
    const b = compose(recipe(17), { format: 'pin', sheet: 'a4' }), moved = dropPhoto(b, photos(b)[2]!.id, 900, 1200);
    expect(spots(resize(resize(resize(moved, { format: 'phone' }), { format: 'laptop' }), { format: 'pin' }))).toEqual(spots(moved));
  });
});

describe('free boards', () => {
  it('turns snap off without moving anything, and on again into a full grid', () => {
    const b = compose(recipe(12), { format: 'pin', sheet: 'a4' }), loose = setSnap(b, false);
    expect(spots(loose)).toEqual(spots(b));
    expectFilled(setSnap(loose, true));
    expectFilled(setGaps(b, true));
  });
  it('changes the edge of a photo without changing what it shows', () => {
    const b = compose(recipe(10, 'collage'), { format: 'laptop', sheet: 'a4' }), p = photos(b)[0]!;
    const before = innerAspect(p, p.edge);
    for (const edge of ['polaroid', 'torn', 'print', 'none'] as const) {
      const q = photos(setEdge(b, p.id, edge)).find((x) => x.id === p.id)!;
      expect(innerAspect(q, edge)).toBeCloseTo(before, 5);
    }
  });
});

describe('what someone arranged stays arranged', () => {
  const at = (b: Board) => Object.fromEntries(b.pieces.map((p) => [p.id, [p.x, p.y, p.w, p.h, p.r].map((v) => Math.round(v))]));
  const recipe = (layout: 'grid' | 'collage', n = 16): Recipe => ({
    name: 'Test', layout, paper: '#ffffff', seed: 42,
    photos: Array.from({ length: n }, (_, i) => ({ src: `p${i}`, a: [1.4, 0.7, 1, 1.5, 0.66][i % 5]! })),
    tops: [{ kind: 'text', id: 't', text: 'a short line', style: 'label', x: 300, y: 300, w: 200, h: 60, r: 0 }, { kind: 'card', id: 'c', card: 'yes', x: 700, y: 500, w: 180, h: 180, r: 3 }],
  });
  const make = (layout: 'grid' | 'collage', format: 'pin' | 'laptop' | 'phone' | 'paper') => compose(recipe(layout), { format, sheet: 'a4' });
  const dragged = (b: Board) => { let next = b; for (const [i, x, y] of [[0, 820, 200], [3, 150, 600], [7, 500, 900]] as const) next = dropPhoto(next, next.pieces[i]!.id, x, y); return next; };

  it('keeps a grid when A4 becomes A3 or A5', () => {
    const b = dragged(make('grid', 'paper'));
    for (const sheet of ['a3', 'a5'] as const) expect(resize(b, { sheet }).columns).toEqual(b.columns);
  });
  it('keeps a grid when snap or gaps are switched off and on', () => {
    const b = dragged(make('grid', 'pin'));
    expect(at(setSnap(setSnap(b, false), true))).toEqual(at(b));
    expect(at(setGaps(setGaps(b, true), false))).toEqual(at(b));
  });
  it('only moves the strays when snap comes back on', () => {
    const b = dragged(make('grid', 'pin')), loose = setSnap(b, false), id = b.columns[0]![0]!, last = b.columns.at(-1)![0]!, spot = b.pieces.find((p) => p.id === last)!;
    const back = setSnap(patch(loose, id, { x: spot.x, y: spot.y + spot.h * 0.45 }), true);
    expect(back.columns.at(-1)).toContain(id);
    expectFilled(back);
  });
  it('comes back to a size after pieces were added, removed or reworded elsewhere', () => {
    const pin = dragged(make('grid', 'pin')), gone = pin.pieces[5]!.id;
    const phone = addTop(resize(pin, { format: 'phone' }), { kind: 'tape', id: 'tape', tape: 'cream', x: 500, y: 500, w: 200, h: 40, r: 4 });
    expect(resize(phone, { format: 'pin' }).columns).toEqual(pin.columns);
    const less = resize(remove(phone, gone), { format: 'pin' });
    expectFilled(less);
    expect(less.columns.flat()).not.toContain(gone);
    const longer = { ...phone, pieces: phone.pieces.map((p) => (p.id === 't' && p.kind === 'text' ? { ...p, text: 'a much longer line than before', h: p.w * 1.2 } : p)) };
    const t = resize(longer, { format: 'pin' }).pieces.find((p) => p.id === 't')!;
    expect(t.h / t.w).toBeCloseTo(1.2, 3);
  });
  it('keeps chosen edges and stacking on a collage', () => {
    const b = make('collage', 'laptop'), id = b.pieces[9]!.id, mine = restack(setEdge(b, id, 'polaroid'), id, 'back');
    for (const format of ['phone', 'story', 'pin'] as const) {
      const there = resize(mine, { format }), home = resize(there, { format: 'laptop' });
      expect(there.pieces[0]).toMatchObject({ id, edge: 'polaroid' });
      expect(there.pieces.map((p) => 'edge' in p && p.edge)).toEqual(mine.pieces.map((p) => 'edge' in p && p.edge));
      expect(at(home)).toEqual(at(mine));
    }
  });
  it('still covers the board after a nudge with snap off', () => {
    const covered = (b: Board) => { const H = heightOf(b); let hit = 0; for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const x = (i + 0.5) * 25, y = ((j + 0.5) / 40) * H; if (b.pieces.some((p) => p.kind === 'photo' && Math.abs(p.x - x) <= p.w / 2 && Math.abs(p.y - y) <= p.h / 2)) hit++; } return hit / 1600; };
    for (const [from, to] of [['laptop', 'phone'], ['pin', 'laptop'], ['phone', 'laptop'], ['pin', 'story']] as const) {
      const b = setSnap(compose(recipe('grid'), { format: from, sheet: 'a4' }), false), id = b.pieces[2]!.id;
      expect(covered(resize(patch(b, id, { r: 6 }), { format: to as 'phone' })), `${from} to ${to}`).toBeGreaterThan(0.97);
    }
  });
  it('leaves a wide headline wide, and a word on the card it was put on', () => {
    const b = { ...make('grid', 'pin') }, wide = { ...b, pieces: b.pieces.map((p) => (p.id === 't' ? { ...p, w: 900, h: 120, x: 500, y: 320 } : p.id === 'c' ? { ...p, x: 500, y: 340 } : p)) };
    const there = resize(wide, { format: 'story' }), t = there.pieces.find((p) => p.id === 't')!, c = there.pieces.find((p) => p.id === 'c')!;
    expect(t.w).toBeGreaterThanOrEqual(899);
    expect(Math.abs(t.y - c.y)).toBeLessThan(80);
  });
});
