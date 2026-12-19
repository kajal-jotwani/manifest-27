import { PAPERS } from '../data/papers';
import { photoById } from '../data/photos';
import { topsFrom, type CardSpot } from '../data/templates';
import { compose, DRAFT_HEIGHT } from '../engine/ops';
import { hash } from '../engine/math';
import { UNIT, type Board, type FormatId, type LayoutId, type Lettering, type SheetId, type TopPiece } from '../engine/types';
import { hasCard } from '../paint/cards';
import { STYLES } from '../paint/lettering';

/**
 * What an idea becomes before it is a board. The model on the server and the matcher in the
 * browser both answer with a plan, and nothing in a plan is trusted until it has been cleaned.
 */
export interface Plan {
  name: string;
  layout: LayoutId;
  paper: string;
  photos: string[];
  cards: string[];
  /**
   * Words for the board. A line about one wish names the photo it is written on: a library photo in
   * `photos`, or a thing in `finds`, which wins when its picture was found.
   */
  words: { text: string; style: Lettering; photo?: string; find?: string }[];
  /** Things the library has no photo of, such as `Mount Fuji`, to look up on Wikimedia Commons. */
  finds: string[];
}

export const LIMITS = { sentence: 1200, photos: [9, 24], cards: 4, words: 6, wordLength: 48, name: 40, finds: 3, find: 40 } as const;
const LAYOUTS: LayoutId[] = ['grid', 'journal', 'collage', 'polaroid'];
const LETTERINGS: Lettering[] = ['serif', 'italic', 'label', 'typed', 'hand', 'cutout'];

const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
export function tidy(v: unknown, length: number): string {
  if (typeof v !== 'string') return '';
  const text = v.replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length <= length) return text;
  // Too long: stop at the end of a word, or failing that between two whole characters.
  const cut = text.slice(0, length + 1), space = cut.lastIndexOf(' ');
  return space > length / 3 ? cut.slice(0, space) : Array.from(text.slice(0, length)).filter((c) => !/^[\ud800-\udfff]$/.test(c)).join('');
}

/** Returns null when there is not enough here to make a board from. */
export function clean(raw: unknown): Plan | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  const photos = [...new Set(texts(v.photos))].filter((id) => photoById(id)).slice(0, LIMITS.photos[1]);
  if (photos.length < LIMITS.photos[0]) return null;
  const finds = texts(v.finds).map((f) => tidy(f, LIMITS.find)).filter((f, i, all) => f && all.findIndex((g) => g.toLowerCase() === f.toLowerCase()) === i).slice(0, LIMITS.finds);
  // A photo or a find carries one line of words, the first that names it.
  const taken = new Set<string>();
  const words = (Array.isArray(v.words) ? v.words : []).flatMap((w: unknown) => {
    const { text, style, photo, find } = (w ?? {}) as Record<string, unknown>, said = tidy(text, LIMITS.wordLength);
    if (!said) return [];
    const on = typeof photo === 'string' && photos.includes(photo) && !taken.has(photo) ? photo : undefined;
    const asked = typeof find === 'string' ? tidy(find, LIMITS.find).toLowerCase() : '', sought = asked ? finds.find((f) => f.toLowerCase() === asked) : undefined, named = sought && !taken.has(`find:${sought.toLowerCase()}`) ? sought : undefined;
    if (on) taken.add(on);
    if (named) taken.add(`find:${named.toLowerCase()}`);
    return [{ text: said, style: LETTERINGS.includes(style as Lettering) ? (style as Lettering) : 'serif', ...(on ? { photo: on } : {}), ...(named ? { find: named } : {}) }];
  });
  return {
    name: tidy(v.name, LIMITS.name) || 'My 2027',
    layout: LAYOUTS.includes(v.layout as LayoutId) ? (v.layout as LayoutId) : 'grid',
    paper: PAPERS.some(([hex]) => hex === v.paper) ? (v.paper as string) : '#f4efe9',
    photos,
    // Every word and card has its own spot on the board, so cards give way to words.
    cards: [...new Set(texts(v.cards))].filter(hasCard).slice(0, Math.min(LIMITS.cards, SPOTS.length - Math.min(words.length, LIMITS.words))),
    words: words.slice(0, LIMITS.words),
    finds,
  };
}

/** Good places for words and cards on the draft board, in the order they are used. */
const SPOTS: [x: number, y: number, w: number][] = [[31, 34, 22], [69, 74, 22], [82, 24, 15], [15, 76, 16], [52, 52, 17], [88, 56, 13], [40, 88, 20], [62, 12, 18]];
const WIDE = new Set(['yes', 'wait', 'goal', 'sayyes']), TALL = new Set(['her', 'list', 'receipt']);

/** A picture found for the plan, already kept on this device, and the find it is for. */
export interface Extra { src: string; a: number; thing?: string }

/** Lettering without its own paper cannot be read on a photo. */
const READABLE = (style: Lettering): Lettering => (STYLES[style].paper === null ? 'typed' : style);

/**
 * `extra` holds the pictures found on Wikimedia Commons. They are what was asked for by name, so they
 * go where they are seen first, spread out rather than side by side. Each line about a wish is written on
 * the photo that shows it, and that photo is given room on the board.
 */
export function boardFrom(plan: Plan, size: { format: FormatId; sheet: SheetId }, lay: (text: string, style: Lettering) => { w: number; h: number }, extra: Extra[] = []): Board {
  const seed = (hash(plan.photos.join()) % 9973) + 1;
  const photos: { src: string; a: number; from?: string; thing?: string }[] = plan.photos.flatMap((id) => { const p = photoById(id); return p ? [{ src: id, a: p.a, from: id }] : []; });
  extra.forEach((p, i) => photos.splice(Math.min(photos.length, i * 4 + 1), 0, { src: p.src, a: p.a, thing: p.thing }));
  // Past the limit, the photos that go first are ones no words are written on.
  const linked = new Set(plan.words.flatMap((w) => (w.photo ? [w.photo] : []))), spare = photos.length - LIMITS.photos[1];
  const cut = new Set(spare > 0 ? photos.filter((p) => !p.thing && !(p.from && linked.has(p.from))).slice(-spare) : []);
  const kept = photos.filter((p) => !cut.has(p)).slice(0, LIMITS.photos[1]);
  const pieceFor = (word: Plan['words'][number]): string | undefined => {
    const found = word.find ? kept.findIndex((p) => p.thing?.toLowerCase() === word.find!.toLowerCase()) : -1;
    const at = found >= 0 ? found : word.photo ? kept.findIndex((p) => p.from === word.photo) : -1;
    return at >= 0 ? `${seed}-${at}` : undefined;
  };
  let free = 0;
  const words: TopPiece[] = plan.words.map((word, i) => {
    const on = pieceFor(word);
    if (on) {
      const style = READABLE(word.style), m = lay(word.text, style);
      // Placed on the photo once the photos have places.
      return { kind: 'text', id: `word-${i}`, text: word.text, style, on, x: 0, y: 0, w: m.w * 46, h: m.h * 46, r: 0 };
    }
    const [x, y, share] = SPOTS[free++ % SPOTS.length]!, m = lay(word.text, word.style), w = Math.min(share * 10 * 1.1, m.w * 46);
    return { kind: 'text', id: `word-${i}`, text: word.text, style: word.style, x: x * 10, y: (y / 100) * DRAFT_HEIGHT, w, h: (w * m.h) / m.w, r: 0 };
  });
  const spots: CardSpot[] = plan.cards.map((card, i) => {
    const [x, y, w] = SPOTS[(i + free) % SPOTS.length]!;
    return [card, x, y, WIDE.has(card) ? 27 : TALL.has(card) ? 11 : w];
  });
  const tops = [...words.filter((p) => (p.kind === 'text' && p.on) || p.w < UNIT), ...topsFrom(spots).filter((p) => p.w < UNIT)];
  return compose({ name: plan.name, layout: plan.layout, paper: plan.paper, seed, photos: kept.map(({ src, a }) => ({ src, a })), tops }, size);
}
