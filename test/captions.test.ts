import { describe, expect, it } from 'vitest';
import { match } from '../src/ask/match';
import { boardFrom, clean, LIMITS } from '../src/ask/plan';
import { PHOTOS, photoById } from '../src/data/photos';
import { heightOf } from '../src/engine/formats';
import { follow, onPhoto } from '../src/engine/label';
import { compose, dropPhoto, duplicate, patch, remove, resize, restack, type Recipe } from '../src/engine/ops';
import { bounds, overlap, settle } from '../src/engine/settle';
import { isPhoto, UNIT, type Board, type FormatId, type LayoutId, type PhotoPiece, type Piece, type TextPiece } from '../src/engine/types';
import { decode, encode } from '../src/output/link';
import { schema } from '../api/_lib/prompt.js';

/** Words written on photos, as the app measures them, roughly. */
const lay = (text: string) => ({ w: Math.min(text.length, 18) * 0.55 + 1.2, h: Math.ceil(text.length / 18) * 1.2 + 0.6 });
const caption = (id: string, text: string, on: string): TextPiece => ({ kind: 'text', id, text, style: 'serif', on, x: 500, y: 300, ...{ w: lay(text).w * 46, h: lay(text).h * 46 }, r: 0 });
const recipe = (layout: LayoutId, n: number, captions: number[], seed = 42): Recipe => ({
  name: 'Test', layout, paper: '#f4efe9', seed,
  photos: PHOTOS.slice(0, n).map((p) => ({ src: p.id, a: p.a })),
  tops: captions.map((i, k) => caption(`cap${k}`, `wish number ${k + 1}`, `${seed}-${i}`)),
});
const captions = (b: Board) => b.pieces.filter((p): p is TextPiece => p.kind === 'text' && !!p.on);
const photoOf = (b: Board, c: TextPiece) => b.pieces.find((p): p is PhotoPiece => p.id === c.on && isPhoto(p))!;
/** The caption lies inside its photo, turned with it, and the whole photo is on the board. */
function writtenOn(b: Board, c: TextPiece) {
  const p = photoOf(b, c), t = (-p.r * Math.PI) / 180, dx = c.x - p.x, dy = c.y - p.y;
  const u = dx * Math.cos(t) - dy * Math.sin(t), v = dx * Math.sin(t) + dy * Math.cos(t);
  expect(Math.abs(u) + c.w / 2, c.text).toBeLessThanOrEqual(p.w / 2 + 0.5);
  expect(Math.abs(v) + c.h / 2, c.text).toBeLessThanOrEqual(p.h / 2 + 0.5);
  expect(c.r).toBe(p.r);
}
const onBoard = (b: Board, p: Piece) => { const box = bounds(p); return p.x - box.w / 2 >= -0.5 && p.x + box.w / 2 <= UNIT + 0.5 && p.y - box.h / 2 >= -0.5 && p.y + box.h / 2 <= heightOf(b) + 0.5; };
const SIZES: { format: FormatId; sheet: 'a4' }[] = (['laptop', 'phone', 'story', 'pin', 'paper'] as const).map((format) => ({ format, sheet: 'a4' }));

describe('words written on a photo', () => {
  it('sit along its bottom edge, readable but never covering much of it, and turn with it', () => {
    const photo: PhotoPiece = { kind: 'photo', id: 'p', src: 'x', a: 1, edge: 'none', x: 400, y: 300, w: 300, h: 300, r: 8 };
    const c = onPhoto(caption('c', 'visit Mount Fuji', 'p'), photo), b = { pieces: [photo, c] } as Board;
    writtenOn(b, c);
    expect(c.h).toBeLessThanOrEqual(photo.h * 0.3);
    expect(c.w).toBeGreaterThan(photo.w * 0.5);
    // Below the middle, so the picture still shows above the words.
    const down = (c.x - photo.x) * -Math.sin((photo.r * Math.PI) / 180) + (c.y - photo.y) * Math.cos((photo.r * Math.PI) / 180);
    expect(down).toBeGreaterThan(photo.h / 4);
  });

  it('follow their photo through drags, sizes and removals, and go loose only when it is gone', () => {
    let b = compose(recipe('grid', 10, [0, 3]), { format: 'laptop', sheet: 'a4' });
    for (const c of captions(b)) writtenOn(b, c);
    b = dropPhoto(b, '42-0', 900, 500);
    for (const c of captions(b)) writtenOn(b, c);
    for (const size of SIZES) { b = resize(b, size); for (const c of captions(b)) writtenOn(b, c); }
    b = remove(b, '42-3');
    expect(captions(b).map((c) => c.on)).toEqual(['42-0']);
    expect(b.pieces.find((p) => p.id === 'cap1')).toBeTruthy();
  });

  it('stop following once moved on their own, and a moved photo takes its words along', () => {
    let b = compose(recipe('collage', 8, [1]), { format: 'laptop', sheet: 'a4' });
    b = patch(b, '42-1', { x: 300, y: 200 });
    writtenOn(b, captions(b)[0]!);
    b = patch(b, 'cap0', { x: 800 });
    expect(captions(b)).toHaveLength(0);
    const moved = patch(b, '42-1', { x: 500 });
    expect(moved.pieces.find((p) => p.id === 'cap0')!.x).toBe(800);
  });

  it('are copied as loose words: the photo already has its own', () => {
    const b = compose(recipe('grid', 6, [2]), { format: 'phone', sheet: 'a4' }), { board, id } = duplicate(b, 'cap0');
    expect((board.pieces.find((p) => p.id === id) as TextPiece).on).toBeUndefined();
    expect(captions(board)).toHaveLength(1);
  });

  it('stay above their photo when it is brought to the front of a free board', () => {
    const b = compose(recipe('collage', 8, [0]), { format: 'laptop', sheet: 'a4' }), front = restack(b, '42-0', 'front');
    const at = (id: string) => front.pieces.findIndex((p) => p.id === id);
    expect(at('cap0')).toBeGreaterThan(at('42-0'));
    expect(at('42-0')).toBe(front.pieces.length - 2);
  });
});

describe('a board of wishes', () => {
  it('gives captioned photos more room than the average photo in the grid', () => {
    for (const size of SIZES) for (const layout of ['grid', 'journal'] as const) for (const caps of [[0], [0, 4], [1, 5, 9, 11]]) {
      const b = compose(recipe(layout, 14, caps), size), photos = b.pieces.filter(isPhoto), mean = photos.reduce((n, p) => n + p.w * p.h, 0) / photos.length;
      for (const c of captions(b)) { const p = photoOf(b, c); expect(p.w * p.h, `${layout} ${size.format} ${caps}`).toBeGreaterThan(mean); }
    }
  });

  it('lays collage and instant-photo wishes apart, wholly on the paper, at every size', () => {
    for (const layout of ['collage', 'polaroid'] as const) for (const n of [6, 13, 18]) for (const caps of [[0, 1, 2], [0, 2, 4, 5, 6, 7]]) for (const size of SIZES) {
      let b = compose(recipe(layout, n, caps, n), size);
      for (const next of [size, ...SIZES.filter((s) => s !== size)]) {
        b = resize(b, next);
        const marked = captions(b).map((c) => photoOf(b, c)), tag = `${layout} ${n} ${caps.length} ${size.format}->${next.format}`;
        for (const c of captions(b)) { writtenOn(b, c); expect(onBoard(b, c), tag).toBe(true); }
        for (const p of marked) for (const q of marked) if (p !== q) expect(overlap(p, q), tag).toBe(false);
        // No other photo is drawn over a caption.
        const order = new Map(b.pieces.map((p, i) => [p.id, i]));
        for (const c of captions(b)) for (const p of b.pieces.filter(isPhoto)) if (p.id !== c.on && order.get(p.id)! > order.get(c.on!)!) expect(overlap(p, c), tag).toBe(false);
      }
    }
  });

  it('keeps instant photos from touching when some have words on them', () => {
    const b = compose(recipe('polaroid', 12, [0, 3, 6]), { format: 'laptop', sheet: 'a4' }), photos = b.pieces.filter(isPhoto);
    for (const p of photos) for (const q of photos) if (p !== q) expect(overlap(p, q)).toBe(false);
  });

  it('moves cards off captions, even from the edge of the board, but keeps words put on a card on purpose', () => {
    const fixed: TextPiece = { ...caption('c', 'visit Kyoto', 'p'), x: 100, y: 300, w: 180, h: 60 };
    const card = { kind: 'card' as const, id: 'k', card: 'yes', x: 40, y: 300, w: 200, h: 80, r: 0 };
    const [, moved] = settle([fixed, card], 720, undefined, (p) => p.id === 'c');
    expect(overlap(fixed, moved!)).toBe(false);

    const r = recipe('grid', 8, [2]);
    r.tops.push({ kind: 'card', id: 'card', card: 'yes', x: 500, y: 600, w: 250, h: 60, r: 0 }, { kind: 'text', id: 'word', text: 'mine', style: 'serif', x: 500, y: 605, w: 80, h: 30, r: 0 });
    const made = compose(r, { format: 'pin', sheet: 'a4' }), card0 = made.pieces.find((p) => p.id === 'card')!;
    const b = resize(patch(made, 'word', { x: card0.x, y: card0.y + 10 }), { format: 'story' }), at = (id: string) => b.pieces.find((p) => p.id === id)!;
    expect(overlap(at('word'), at('card'))).toBe(true);
    for (const c of captions(b)) expect(overlap(c, at('card'))).toBe(false);
  });

  it('keeps words on their photos through a share link, and lets them go loose when the photo stays home', async () => {
    const b = compose(recipe('grid', 9, [1, 4]), { format: 'laptop', sheet: 'a4' });
    const back = (await decode(await encode(b)))!;
    expect(captions(back)).toHaveLength(2);
    for (const c of captions(back)) { writtenOn(back, c); expect(photoOf(back, c).src).toBe(photoOf(b, captions(b).find((d) => d.text === c.text)!).src); }

    const upload = { ...b, pieces: b.pieces.map((p) => (p.id === '42-4' && isPhoto(p) ? { ...p, src: 'up:mine' } : p)) };
    const shared = (await decode(await encode(upload)))!;
    expect(captions(shared).map((c) => c.text)).toEqual(['wish number 1']);
    expect(shared.pieces.some((p) => p.kind === 'text' && p.text === 'wish number 2')).toBe(true);
  });
});

describe('a plan with words on photos', () => {
  const base = { name: 'n', layout: 'grid', paper: '#f4efe9', cards: [] };

  it('only links words to photos and finds it really has, one line each', () => {
    const plan = clean({ ...base, photos: ['maldives', 'paris', ...PHOTOS.slice(20, 30).map((p) => p.id)], finds: ['Mount  Fuji'], words: [
      { text: 'go to the Maldives', style: 'serif', photo: 'maldives' },
      { text: 'again', style: 'serif', photo: 'maldives' },
      { text: 'nowhere', style: 'serif', photo: 'tokyo-made-up' },
      { text: 'visit Fuji', style: 'hand', find: ' mount   fuji ' },
    ] })!;
    expect(plan.words.map((w) => [w.photo, w.find])).toEqual([['maldives', undefined], [undefined, undefined], [undefined, undefined], [undefined, 'Mount Fuji']]);
  });

  it('writes a find on its picture when it arrived, and on the line\'s photo when it did not', () => {
    const plan = clean({ ...base, photos: PHOTOS.slice(0, 12).map((p) => p.id), finds: ['Mount Fuji'], words: [{ text: 'visit Fuji', style: 'serif', photo: PHOTOS[3]!.id, find: 'Mount Fuji' }] })!;
    const size = { format: 'laptop' as const, sheet: 'a4' as const };
    const found = boardFrom(plan, size, lay, [{ src: 'up:fuji', a: 0.7, thing: 'mount fuji' }]), missing = boardFrom(plan, size, lay, []);
    expect(photoOf(found, captions(found)[0]!).src).toBe('up:fuji');
    expect(photoOf(missing, captions(missing)[0]!).src).toBe(PHOTOS[3]!.id);
    // Lettering with no paper of its own is made readable on a photo.
    const cut = boardFrom({ ...plan, words: [{ ...plan.words[0]!, style: 'cutout' }] }, size, lay, []);
    expect(captions(cut)[0]!.style).toBe('typed');
  });

  it('never drops a photo with words on it to stay under the limit', () => {
    const ids = PHOTOS.slice(0, LIMITS.photos[1]).map((p) => p.id), last = ids.at(-1)!;
    const plan = clean({ ...base, photos: ids, finds: ['Kyoto', 'Iceland'], words: [{ text: 'learn the guitar', style: 'serif', photo: last }] })!;
    const b = boardFrom(plan, { format: 'pin', sheet: 'a4' }, lay, [{ src: 'up:a', a: 1, thing: 'Kyoto' }, { src: 'up:b', a: 1, thing: 'Iceland' }]);
    expect(b.pieces.filter(isPhoto)).toHaveLength(LIMITS.photos[1]);
    expect(photoOf(b, captions(b)[0]!).src).toBe(last);
  });

  it('asks Claude for each line\'s photo and find, in a schema strict output accepts', () => {
    const words = (schema() as { properties: { words: { items: { required: string[]; additionalProperties: boolean } } } }).properties.words.items;
    expect(words.required).toEqual(expect.arrayContaining(['text', 'style', 'photo', 'find']));
    expect(words.additionalProperties).toBe(false);
  });
});

describe('the offline matcher', () => {
  const linked = (sentence: string) => match(sentence).words.map((w) => ({ text: w.text, photo: w.photo && photoById(w.photo)!.name, find: w.find }));

  it('writes each of the asker\'s wishes on its own photo, with nothing covering the pictures', () => {
    const plan = match('Visit Mount Fuji this year in Japan. I want to see Sakura in Japan. I want to start swimming. I want to start boxing');
    expect(plan.cards).toEqual([]);
    const lines = linked('Visit Mount Fuji this year in Japan. I want to see Sakura in Japan. I want to start swimming. I want to start boxing');
    expect(lines).toHaveLength(4);
    expect(lines[0]!.find).toBe('Mount Fuji');
    expect(lines[1]!.photo).toBe('cherry blossom');
    expect(lines[2]!.photo).toMatch(/pool/);
    expect(lines[3]!.photo).toMatch(/punch|box/);
    expect(new Set(plan.words.map((w) => w.photo)).size).toBe(plan.words.length);
  });

  it('picks the photo a wish is about, not one that only shares a passing tag', () => {
    expect(linked('Learn Spanish')[0]!.photo).toMatch(/book|library/);
    expect(linked('Sakura in Japan')[0]!.photo).toBe('cherry blossom');
    expect(linked('Climb Kilimanjaro')[0]!.photo).toMatch(/mountain|peak/);
    expect(linked('See the Grand Canyon')[0]!.photo).not.toMatch(/library/);
    expect(linked('See Niagara Falls')[0]!.photo).not.toMatch(/leaves/);
  });

  it('still writes a wish on a photo when the library has nothing for it', () => {
    expect(match('Become a lawyer').words[0]!.photo).toBeTruthy();
    for (const s of ['Reisen nach Italien, mehr lesen, gesund essen', 'Find A Boyfriend, Go On A Cruise']) {
      const words = match(s).words;
      expect(words.length).toBeGreaterThan(1);
      for (const w of words) expect(w.photo ?? w.find, `${s}: ${w.text}`).toBeTruthy();
    }
  });
});

it('follow() leaves a board with no captions alone', () => {
  const b = compose(recipe('grid', 4, []), { format: 'laptop', sheet: 'a4' });
  expect(follow(b)).toBe(b);
});

