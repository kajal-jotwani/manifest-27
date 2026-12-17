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
}

export const LIMITS = { sentence: 400, photos: [9, 24], cards: 4, words: 3, wordLength: 48, name: 40 } as const;
const LAYOUTS: LayoutId[] = ['grid', 'journal', 'collage', 'polaroid'];
const LETTERINGS: Lettering[] = ['serif', 'italic', 'label', 'typed', 'hand', 'cutout'];

const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
function tidy(v: unknown, length: number): string {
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
    cards: [...new Set(texts(v.cards))].filter(hasCard).slice(0, LIMITS.cards),
    words: words.slice(0, LIMITS.words),
  };
}

/** Good places for words and cards on the draft board, in the order they are used. */
const SPOTS: [x: number, y: number, w: number][] = [[31, 34, 22], [69, 74, 22], [82, 24, 15], [15, 76, 16], [52, 52, 17], [88, 56, 13], [40, 88, 20]];
const WIDE = new Set(['yes', 'wait', 'goal', 'sayyes']), TALL = new Set(['her', 'list', 'receipt']);

export function boardFrom(plan: Plan, size: { format: FormatId; sheet: SheetId }, lay: (text: string, style: Lettering) => { w: number; h: number }): Board {
  const words: TopPiece[] = plan.words.map(({ text, style }, i) => {
    const [x, y, share] = SPOTS[i]!, m = lay(text, style), w = Math.min(share * 10 * 1.1, m.w * 46);
    return { kind: 'text', id: `word-${i}`, text, style, x: x * 10, y: (y / 100) * DRAFT_HEIGHT, w, h: (w * m.h) / m.w, r: 0 };
  });
  const spots: CardSpot[] = plan.cards.map((card, i) => {
    const [x, y, w] = SPOTS[(i + plan.words.length) % SPOTS.length]!;
    return [card, x, y, WIDE.has(card) ? 27 : TALL.has(card) ? 11 : w];
  });
  const tops = [...words, ...topsFrom(spots)].filter((p) => p.w < UNIT);
  return compose({ name: plan.name, layout: plan.layout, paper: plan.paper, seed: (hash(plan.photos.join()) % 9973) + 1, photos: photosFrom(plan.photos), tops }, size);
}
