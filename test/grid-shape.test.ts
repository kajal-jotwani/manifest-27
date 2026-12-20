import { afterAll, describe, expect, it, vi } from 'vitest';

// The editor store keeps boards in IndexedDB. Here they only need to exist in memory.
// Lettering is measured on a canvas in the browser. Here a rough width per letter does.
vi.mock('../src/paint/lettering', async (real) => ({ ...(await real<typeof import('../src/paint/lettering')>()), measure: (text: string) => ({ w: Math.min(text.length, 20) * 0.6 + 1, h: Math.ceil(text.length / 20) * 1.3 + 0.6 }) }));
vi.mock('idb-keyval', () => ({ createStore: () => ({}), set: async () => {}, get: async () => undefined, del: async () => {}, delMany: async () => {}, entries: async () => [], keys: async () => [] }));
const g = globalThis as Record<string, unknown>;
g.window ??= globalThis;
g.addEventListener ??= () => {};
g.dispatchEvent ??= () => true;
vi.useFakeTimers();
afterAll(() => vi.useRealTimers());

const { useEditor, undo } = await import('../src/store/editor');
const { fromTemplate, TEMPLATES } = await import('../src/data/templates');
const { freed, layered, pieceKey, retype } = await import('../src/screens/editor/pieces');
const await_ops = await import('../src/engine/ops');
const { isPhoto } = await import('../src/engine/types');

const press = (key: string) => ({ key, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, preventDefault() {}, stopPropagation() {} }) as unknown as React.KeyboardEvent;
const gridBoard = () => fromTemplate(TEMPLATES.find((t) => t.layout === 'grid')!, { format: 'pin', sheet: 'a4' });

describe('pictures in the grid', () => {
  it('let the grid go without moving anything', () => {
    const b = gridBoard(), photo = b.pieces.find(isPhoto)!;
    expect(b.snap).toBe(true);
    const free = freed(b, photo);
    expect(free.snap).toBe(false);
    const place = (q: { pieces: { id: string; x: number; y: number; w: number; h: number; r: number }[] }) => Object.fromEntries(q.pieces.map(({ id, x, y, w, h, r }) => [id, [x, y, w, h, r]]));
    expect(place(free)).toEqual(place(b));
    // It comes in front of the other pictures, so growing it shows, and stays under the words.
    expect(free.pieces.findLastIndex(isPhoto)).toBe(free.pieces.findIndex((q) => q.id === photo.id));
    expect(free.pieces.findIndex((q) => !isPhoto(q))).toBeGreaterThan(free.pieces.findIndex((q) => q.id === photo.id));
    expect(freed(free, photo)).toBe(free);
  });
  it('resize and turn from the keyboard, and one Undo brings the grid back', () => {
    const b = gridBoard(), photo = b.pieces.find(isPhoto)!;
    useEditor.setState({ board: b, past: [], future: [], selected: photo.id, draft: null });
    pieceKey(press('+'), photo);
    let now = useEditor.getState().board!, grown = now.pieces.find((p) => p.id === photo.id)!;
    expect(now.snap).toBe(false);
    expect(grown.w).toBeGreaterThan(photo.w);
    expect(useEditor.getState().notice?.text).toMatch(/Snap to grid/);
    pieceKey(press('r'), grown);
    now = useEditor.getState().board!;
    expect(now.pieces.find((p) => p.id === photo.id)!.r).not.toBe(0);
    undo();
    undo();
    expect(useEditor.getState().board!.snap).toBe(true);
    expect(useEditor.getState().board!.pieces.find((p) => p.id === photo.id)).toMatchObject({ w: photo.w, r: 0 });
  });
});

describe('what sits on top', () => {
  const { restack, addPhoto, setSnap } = await_ops;
  const collage = () => setSnap(gridBoard(), false);
  const ids = (b: { pieces: { id: string }[] }) => b.pieces.map((p) => p.id);
  it('a picture from underneath can go over the one just added', () => {
    let b = collage();
    const old = b.pieces.find(isPhoto)!;
    const added = addPhoto(b, { src: 'surf', a: 1 }, { x: old.x, y: old.y });
    b = added.board;
    expect(ids(b).indexOf(old.id)).toBeLessThan(ids(b).indexOf(added.id));
    const up = layered(b, old, 'front')!;
    expect(ids(up).at(-1)).toBe(old.id);
    const step = layered(b, old, 'up')!;
    expect(ids(step).indexOf(old.id)).toBeGreaterThan(ids(step).indexOf(added.id));
  });
  it('on a free board pictures can go over words, and the order survives a new size', () => {
    const b = collage(), word = b.pieces.find((p) => !isPhoto(p))!, photo = b.pieces.find(isPhoto)!;
    const top = restack(b, photo.id, 'front');
    expect(ids(top).at(-1)).toBe(photo.id);
    expect(ids(top).indexOf(word.id)).toBeLessThan(ids(top).length - 1);
    const { resize } = await_ops;
    expect(ids(resize(top, { format: 'phone' })).at(-1)).toBe(photo.id);
  });
  it('a step only counts when it passes a piece that covers this one', () => {
    const b = collage(), last = b.pieces.at(-1)!;
    expect(layered(b, last, 'front')).toBeNull();
    expect(layered(b, last, 'up')).toBeNull();
  });
  it('in the grid, words stay above the pictures', () => {
    const b = gridBoard(), photo = b.pieces.find(isPhoto)!;
    const front = restack(b, photo.id, 'front');
    expect(front.pieces.findLastIndex(isPhoto)).toBeLessThan(front.pieces.findIndex((p) => !isPhoto(p)));
  });
  it('keys move a picture up and down the stack, and Undo puts it back', () => {
    const b = collage(), photo = b.pieces.find(isPhoto)!;
    useEditor.setState({ board: b, past: [], future: [], selected: photo.id, draft: null });
    pieceKey(press('}'), photo);
    expect(ids(useEditor.getState().board!).at(-1)).toBe(photo.id);
    undo();
    expect(ids(useEditor.getState().board!)).toEqual(ids(b));
  });
});

describe('layering, as the review found it', () => {
  const { restack } = await_ops;
  it('in the grid, a word stepping back past words that do not cover it stops at the pictures, changing nothing', () => {
    const b = gridBoard(), words = b.pieces.filter((p) => !isPhoto(p));
    expect(b.auto).toBe(true);
    for (const w of words) for (const where of ['up', 'down'] as const) {
      const next = restack(b, w.id, where);
      // Either it really passes a word it overlaps, or nothing changes at all and auto-tidy stays on.
      if (next !== b) expect(next.pieces.findLastIndex(isPhoto)).toBeLessThan(next.pieces.findIndex((p) => !isPhoto(p)));
      else expect(next.auto).toBe(true);
    }
    const lonely = { ...b, pieces: [...b.pieces.filter(isPhoto), { ...words[0]!, x: 100, y: 100, w: 60, h: 20, r: 0 }, { ...words[1]!, x: 800, y: 1200, w: 60, h: 20, r: 0 }] };
    expect(restack(lonely, words[1]!.id, 'down')).toBe(lonely);
    expect(layered(lonely, lonely.pieces.at(-1)!, 'down')).toBeNull();
  });
  it('the bracket keys work when the keyboard needs Option or AltGr to type them', () => {
    const b = setSnapFree(), photo = b.pieces.find(isPhoto)!;
    const key = (k: string, mods: Partial<Record<'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey', boolean>>) => ({ ...press(k), ...mods }) as unknown as React.KeyboardEvent;
    useEditor.setState({ board: b, past: [], future: [], selected: photo.id, draft: null });
    pieceKey(key('}', { altKey: true }), photo);
    expect(useEditor.getState().board!.pieces.at(-1)!.id).toBe(photo.id);
    useEditor.setState({ board: b, past: [], future: [], selected: photo.id, draft: null });
    pieceKey(key('}', { altKey: true, ctrlKey: true }), photo);
    expect(useEditor.getState().board!.pieces.at(-1)!.id).toBe(photo.id);
    useEditor.setState({ board: b, past: [], future: [], selected: photo.id, draft: null });
    pieceKey(key('}', { ctrlKey: true }), photo);
    pieceKey(key('}', { metaKey: true }), photo);
    expect(useEditor.getState().board).toBe(b);
  });
});
const setSnapFree = () => await_ops.setSnap(gridBoard(), false);

describe('words written on a photo', () => {
  it('are fitted to it again when they are retyped', () => {
    const b = gridBoard(), photo = b.pieces.find(isPhoto)!;
    const on = { ...b, pieces: [...b.pieces, { kind: 'text' as const, id: 'cap', text: 'visit Fuji', style: 'serif' as const, on: photo.id, x: photo.x, y: photo.y, w: photo.w * 0.6, h: 40, r: 0 }] };
    const after = retype(on, 'cap', 'visit Mount Fuji with my sister next spring, finally', 'typed'), cap = after.pieces.find((p) => p.id === 'cap')!;
    expect(cap.w).toBeLessThanOrEqual(photo.w * 0.85);
    expect(Math.abs(cap.x - photo.x) + cap.w / 2).toBeLessThanOrEqual(photo.w / 2);
    expect(cap.y + cap.h / 2).toBeLessThanOrEqual(photo.y + photo.h / 2);
  });
});
