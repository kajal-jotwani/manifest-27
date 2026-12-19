import { create } from 'zustand';
import { ask, type Answer } from '../ask/client';
import { findPictures, type Found } from '../ask/commons';
import { libraryShows, match } from '../ask/match';
import { boardFrom, type Extra, type Plan } from '../ask/plan';
import { pictureAsk } from '../ask/wishes';
import { fromTemplate, type Template } from '../data/templates';
import { addPhoto, replacePhoto, resize } from '../engine/ops';
import { isPhoto, type Board, type FormatId, type SheetId } from '../engine/types';
import { addFromWeb, isUnstored, type Credit } from '../paint/images';
import { measure } from '../paint/lettering';
import { go } from '../router';
import { fetchBoard, keep, lastBoard, refreshShelf, sweep } from './shelf';

export interface Notice {
  text: string;
  action?: { name: string; run: () => void };
}

interface EditorState {
  board: Board | null;
  /** What the board would become if the thing being dragged were let go right now. */
  draft: Board | null;
  selected: string | null;
  past: Board[];
  future: Board[];
  saving: 'saved' | 'saving' | 'off';
  asking: boolean;
  /** What asking is busy with, when it is more than planning: `Finding Mount Fuji on Wikimedia Commons…` */
  progress: string | null;
  /** Who made the last board, or `picture` when the last question only added pictures. */
  lastAnswer: Answer['by'] | 'picture' | null;
  sentence: string;
  notice: Notice | null;
}

const HISTORY = 100;
const clean = { draft: null, selected: null, past: [], future: [], asking: false, progress: null, lastAnswer: null } satisfies Partial<EditorState>;

export const useEditor = create<EditorState>(() => ({ board: null, ...clean, saving: 'saved', sentence: '', notice: null }));
const { getState: now, setState: set } = useEditor;

/** Repeated small changes of the same sort, such as holding an arrow key, become one undo step. */
let merging = { key: '', at: 0 };
let asked: AbortController | null = null;
/** The board as it was when the question was asked. Choosing another size does not count as a change. */
let askedOn: Board | null = null;
let noticeTimer = 0, saveTimer = 0, touched = false, warned = false;
/** When this tab last read or wrote the open board, to notice a newer copy from another tab. */
let seenAt = 0;

const still = (board: Board, id: string | null) => (id && board.pieces.some((p) => p.id === id) ? id : null);

export function commit(next: Board, { merge = '', select }: { merge?: string; select?: string | null } = {}): void {
  const { board, past, selected } = now();
  if (!board) return;
  const chosen = select === undefined ? still(next, selected) : select;
  if (next === board) return set({ draft: null, selected: chosen });
  const at = Date.now(), joined = merge !== '' && merging.key === merge && at - merging.at < 900;
  merging = { key: merge, at };
  set({ board: next, draft: null, selected: chosen, past: joined ? past : [...past.slice(-HISTORY + 1), board], future: [] });
  touched = true;
  saveSoon();
}

export const preview = (draft: Board | null): void => set({ draft });
export const select = (selected: string | null): void => set({ selected });

function step(from: 'past' | 'future', to: 'past' | 'future'): void {
  const s = now(), next = s[from].at(-1);
  if (!s.board || !next || s.draft) return;
  merging.key = '';
  set({ board: next, selected: still(next, s.selected), [from]: s[from].slice(0, -1), [to]: [...s[to], s.board] });
  touched = true;
  saveSoon();
}
export const undo = (): void => step('past', 'future');
export const redo = (): void => step('future', 'past');

export function say(text: string, action?: Notice['action']): void {
  window.clearTimeout(noticeTimer);
  set({ notice: { text, action } });
  noticeTimer = window.setTimeout(hush, action ? 12_000 : 6_000);
}
export const hush = (): void => set({ notice: null });

async function save(): Promise<void> {
  window.clearTimeout(saveTimer);
  saveTimer = 0;
  const { board } = now();
  if (!board) return;
  settled(board, await keep(board, touched));
}
function settled(board: Board, stored: boolean): void {
  const ok = stored && !board.pieces.some((p) => isPhoto(p) && isUnstored(p.src));
  seenAt = Date.now();
  if (now().board === board) set({ saving: ok ? 'saved' : 'off' });
  if (ok || warned) return;
  warned = true;
  say(stored ? 'This browser has no room for your pictures. Download the board before you close the page.' : 'This browser will not store boards. Download yours, or copy a link, before you close the page.');
}
function saveSoon(): void {
  if (now().saving !== 'saving') set({ saving: 'saving' });
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void save(), 350);
}
/** Closing the tab should not lose the last thing someone did. */
export const saveNow = (): void => { if (saveTimer) void save(); };
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => (document.hidden ? saveNow() : void catchUp()));
  window.addEventListener('focus', () => void catchUp());
  window.addEventListener('pagehide', saveNow);
}

/** The same board may be open in two tabs. Coming back to this one picks up what the other one did. */
async function catchUp(): Promise<void> {
  void refreshShelf();
  const { board, draft } = now();
  if (!board || draft || saveTimer) return;
  const kept = await fetchBoard(board.id);
  if (!kept || kept.at <= seenAt || now().board !== board || now().draft || saveTimer) return;
  seenAt = kept.at;
  touched = kept.touched;
  merging.key = '';
  set({ board: kept.board, selected: still(kept.board, now().selected), past: [...now().past, board], future: [] });
}

/** The open board was deleted from the shelf, so it must not come back by itself. */
export const forget = (id: string): void => { if (now().board?.id === id) { window.clearTimeout(saveTimer); saveTimer = 0; asked?.abort(); set({ board: null, ...clean }); } };

function show(board: Board, wasTouched: boolean): void {
  saveNow();
  asked?.abort();
  merging.key = '';
  touched = wasTouched;
  seenAt = Date.now();
  set({ board, ...clean, saving: 'saved' });
}

/** Open a board that was just made, as its own board. */
export function start(board: Board, { from, kept = false, replace = false }: { from?: HTMLElement | null; kept?: boolean; replace?: boolean } = {}): void {
  show(board, kept);
  void keep(board, kept).then((ok) => { settled(board, ok); return sweep(board.id); });
  go(`/board/${board.id}`, { from, replace });
}

/** Find the board an address asks for. Returns false if this browser does not have it. */
export async function reopen(id: string | null): Promise<boolean> {
  const open = now().board;
  if (open && (!id || open.id === id)) {
    if (!id) go(`/board/${open.id}`, { replace: true });
    return true;
  }
  const kept = id ? await fetchBoard(id) : await lastBoard();
  if (!kept) return false;
  show(kept.board, kept.touched);
  if (!id) go(`/board/${kept.board.id}`, { replace: true });
  return true;
}

type Size = { format: FormatId; sheet: SheetId };
/** Put a different board in place of this one, as a step that can be undone. */
export function swapBoard(make: (size: Size) => Board): void {
  const { board } = now();
  if (board) commit({ ...make({ format: board.format, sheet: board.sheet }), id: board.id }, { select: null });
}
export const loadTemplate = (t: Template): void => swapBoard((size) => fromTemplate(t, size));

export const planned = (plan: Plan, size: Size, extra: Extra[] = []): Board => boardFrom(plan, size, measure, extra);

const credit = (f: Found): Credit => ({ page: f.page, title: f.title, licence: f.licence, by: f.by });
const listed = (things: string[]): string => (things.length > 1 ? `${things.slice(0, -1).join(', ')} and ${things.at(-1)}` : things[0] ?? '');

interface Fetched extends Extra {
  thing: string;
  /** Every photo found for the thing, and which one is on the board, so another can take its place. */
  found: Found[];
  at: number;
}

/** Keep the first of `found`, from `from` on, that downloads. Commons sometimes fails one file and not the next. */
async function keepOne(thing: string, found: Found[], from: number, signal: AbortSignal): Promise<Fetched | null> {
  for (let at = from; at < Math.min(found.length, from + 3); at++) {
    try {
      const kept = await addFromWeb(found[at]!.url, credit(found[at]!), signal);
      return { thing, src: kept.src, a: kept.a, found, at };
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  return null;
}

/**
 * A free photo of each thing, from the library when it has one, otherwise from Wikimedia Commons and then kept
 * on this device. Gives up on what takes too long, so a slow answer never holds the board back for long.
 */
async function gather(things: string[], signal: AbortSignal, wait = 9000): Promise<Fetched[]> {
  const late = new AbortController(), timer = setTimeout(() => late.abort(), wait), quit = () => late.abort();
  signal.addEventListener('abort', quit, { once: true });
  try {
    const all = await Promise.all(things.map(async (thing): Promise<Fetched | null> => {
      const own = libraryShows(thing);
      if (own) return { thing, src: own.id, a: own.a, found: [], at: 0 };
      try { return await keepOne(thing, await findPictures(thing, late.signal), 0, late.signal); } catch { return null; }
    }));
    if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
    return all.filter((f): f is Fetched => !!f);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', quit);
  }
}

/** `Add a photo of Mount Fuji`: the picture joins the board that is open, and nothing else changes. */
async function addPictures(boardId: string, things: string[], signal: AbortSignal): Promise<void> {
  const got = await gather(things, signal, 15_000);
  const open = now().board;
  if (signal.aborted || open?.id !== boardId) return;
  const missing = things.filter((t) => !got.some((g) => g.thing === t)), placed: { piece: string; fetched: Fetched }[] = [];
  let next = open;
  for (const fetched of got) {
    const made = addPhoto(next, fetched);
    next = made.board;
    placed.push({ piece: made.id, fetched });
  }
  if (placed.length) commit(next, { select: placed.at(-1)!.piece });
  set({ lastAnswer: placed.length ? 'picture' : null });
  const fromCommons = placed.filter((p) => p.fetched.found.length);
  const said = placed.length ? `Added ${listed(placed.map((p) => p.fetched.thing))}${fromCommons.length ? ', free to use, from Wikimedia Commons' : ' from the library'}.` : '';
  const sorry = missing.length ? `No free photo of ${listed(missing.map((m) => `“${m}”`))} turned up. Try other words, or add your own picture.` : '';
  // One picture from Commons can be swapped for the next one found, as often as there are more.
  const only = fromCommons.length === 1 && placed.length === 1 ? fromCommons[0]! : null;
  say([said, sorry].filter(Boolean).join(' '), only && only.fetched.found.length > 1 ? { name: 'Show another', run: () => void another(boardId, only.piece, only.fetched) } : undefined);
}

async function another(boardId: string, piece: string, shown: Fetched): Promise<void> {
  const stop = new AbortController();
  set({ progress: `Finding another photo of ${shown.thing}…` });
  try {
    const found = shown.found, next = await keepOne(shown.thing, found, (shown.at + 1) % found.length, stop.signal);
    const open = now().board;
    if (!next || open?.id !== boardId || !open.pieces.some((p) => p.id === piece)) return say(next ? 'That picture is no longer on the board.' : 'No other photo could be fetched just now.');
    commit(replacePhoto(open, piece, next), { select: piece });
    say(`Here is another photo of ${shown.thing}.`, found.length > 2 ? { name: 'Show another', run: () => void another(boardId, piece, next) } : undefined);
  } finally {
    set({ progress: null });
  }
}

/** From the home page: open the built-in matcher's board at once, then let Claude's take its place. */
export function startFromSentence(sentence: string, size: Size = { format: 'pin', sheet: 'a4' }): void {
  start(planned(match(sentence), size), { kept: true });
  set({ sentence });
  void askFor(sentence, true);
}

export async function askFor(sentence: string, matched = false): Promise<void> {
  const { board } = now();
  if (!board) return;
  asked?.abort();
  askedOn = board;
  const mine = (asked = new AbortController());
  // On the home page there is no board yet to add a picture to, so everything there makes a board.
  const things = matched ? null : pictureAsk(sentence);
  set({ asking: true, selected: null, draft: null, sentence, lastAnswer: null, progress: things ? `Looking for ${listed(things)}…` : null });
  try {
    if (things) return await addPictures(board.id, things, mine.signal);
    const { plan, by } = await ask(sentence, mine.signal);
    if (mine.signal.aborted || now().board?.id !== board.id) return;
    let extra: Fetched[] = [];
    if (plan.finds.length) {
      set({ progress: `Finding ${listed(plan.finds)} on Wikimedia Commons…` });
      extra = await gather(plan.finds, mine.signal);
    }
    const open = now().board;
    if (mine.signal.aborted || open?.id !== board.id) return;
    const use = () => { if (now().board?.id === board.id) { swapBoard((size) => planned(plan, size, extra)); set({ lastAnswer: by }); } };
    // The home page already shows the matcher's board. Only pictures found since are worth swapping it for.
    if (by === 'matcher' && matched && !extra.length) set({ lastAnswer: by });
    else if (open === askedOn && !now().draft) use();
    // Someone carried on while it was thinking. Their work is not replaced without asking.
    else say('Your new board is ready.', { name: 'Use it', run: () => { hush(); use(); } });
  } catch {
    // Stopped on purpose: whatever was on the board stays.
  } finally {
    if (asked === mine) set({ asking: false, progress: null });
  }
}
export const stopAsking = (): void => { asked?.abort(); set({ asking: false, progress: null }); };
export const setSentence = (sentence: string): void => set({ sentence });

export function changeSize(next: Partial<Size>): void {
  const { board } = now();
  if (!board) return;
  const fitted = resize(board, next);
  if (askedOn === board) askedOn = fitted;
  commit(fitted);
}
