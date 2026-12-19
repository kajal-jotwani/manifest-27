import { PAPERS } from '../data/papers';
import { photoById } from '../data/photos';
import { photosFrom, topsFrom, type CardSpot } from '../data/templates';
import { compose, DRAFT_HEIGHT } from '../engine/ops';
import { hash } from '../engine/math';
import { UNIT, type Board, type FormatId, type LayoutId, type Lettering, type SheetId, type TopPiece } from '../engine/types';
import { hasCard } from '../paint/cards';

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
  words: { text: string; style: Lettering }[];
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
  const words = (Array.isArray(v.words) ? v.words : []).flatMap((w: unknown) => {
    const { text, style } = (w ?? {}) as { text?: unknown; style?: unknown }, said = tidy(text, LIMITS.wordLength);
    return said ? [{ text: said, style: LETTERINGS.includes(style as Lettering) ? (style as Lettering) : 'serif' }] : [];
  });
  return {
    name: tidy(v.name, LIMITS.name) || 'My 2027',
    layout: LAYOUTS.includes(v.layout as LayoutId) ? (v.layout as LayoutId) : 'grid',
    paper: PAPERS.some(([hex]) => hex === v.paper) ? (v.paper as string) : '#f4efe9',
    photos,
    // Every word and card has its own spot on the board, so cards give way to words.
    cards: [...new Set(texts(v.cards))].filter(hasCard).slice(0, Math.min(LIMITS.cards, SPOTS.length - Math.min(words.length, LIMITS.words))),
    words: words.slice(0, LIMITS.words),
    finds: texts(v.finds).map((f) => tidy(f, LIMITS.find)).filter((f, i, all) => f && all.findIndex((g) => g.toLowerCase() === f.toLowerCase()) === i).slice(0, LIMITS.finds),
  };
}

/** Good places for words and cards on the draft board, in the order they are used. */
const SPOTS: [x: number, y: number, w: number][] = [[31, 34, 22], [69, 74, 22], [82, 24, 15], [15, 76, 16], [52, 52, 17], [88, 56, 13], [40, 88, 20], [62, 12, 18]];
const WIDE = new Set(['yes', 'wait', 'goal', 'sayyes']), TALL = new Set(['her', 'list', 'receipt']);

/** A picture found for the plan, already kept on this device. */
export interface Extra { src: string; a: number }

/**
 * `extra` holds the pictures found on Wikimedia Commons. They are what was asked for by name, so they
 * go where they are seen first, spread out rather than side by side.
 */
export function boardFrom(plan: Plan, size: { format: FormatId; sheet: SheetId }, lay: (text: string, style: Lettering) => { w: number; h: number }, extra: Extra[] = []): Board {
  const words: TopPiece[] = plan.words.map(({ text, style }, i) => {
    const [x, y, share] = SPOTS[i]!, m = lay(text, style), w = Math.min(share * 10 * 1.1, m.w * 46);
    return { kind: 'text', id: `word-${i}`, text, style, x: x * 10, y: (y / 100) * DRAFT_HEIGHT, w, h: (w * m.h) / m.w, r: 0 };
  });
  const spots: CardSpot[] = plan.cards.map((card, i) => {
    const [x, y, w] = SPOTS[(i + plan.words.length) % SPOTS.length]!;
    return [card, x, y, WIDE.has(card) ? 27 : TALL.has(card) ? 11 : w];
  });
  const tops = [...words, ...topsFrom(spots)].filter((p) => p.w < UNIT);
  const photos = photosFrom(plan.photos);
  extra.forEach((p, i) => photos.splice(Math.min(photos.length, i * 4 + 1), 0, { src: p.src, a: p.a }));
  return compose({ name: plan.name, layout: plan.layout, paper: plan.paper, seed: (hash(plan.photos.join()) % 9973) + 1, photos: photos.slice(0, LIMITS.photos[1]), tops }, size);
}
