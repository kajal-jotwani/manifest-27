import { create } from 'zustand';
import { allowanceNote, ask, moreNote, type Answer } from '../ask/client';
import { findPictures, type Found } from '../ask/commons';
import { libraryShows, match } from '../ask/match';
import { boardFrom, type Extra, type Plan } from '../ask/plan';
import { pictureAsk } from '../ask/wishes';
import { fromTemplate, type Template } from '../data/templates';
import { addPhoto, replacePhoto, resize } from '../engine/ops';
import { isPhoto, type Board, type FormatId, type SheetId } from '../engine/types';
import { addFromWeb, creditOf, isUnstored, type Credit } from '../paint/images';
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
  /** What the server said about today's allowance with the last answer. */
  allowance: Pick<Answer, 'left' | 'until' | 'why' | 'more' | 'failed'> | null;
  sentence: string;
  notice: Notice | null;
}

const HISTORY = 100;
const clean = { draft: null, selected: null, past: [], future: [], asking: false, progress: null, lastAnswer: null, allowance: null } satisfies Partial<EditorState>;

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

/**
 * Keep the first of `found`, from `from` on, that downloads, going round to the start when it reaches the end.
 * Commons sometimes fails one file and not the next. Files already on the board are passed over.
 */
async function keepOne(thing: string, found: Found[], from: number, signal: AbortSignal, avoid = new Set<string>()): Promise<Fetched | null> {
  const tries = found.map((_, k) => (from + k) % found.length).filter((at) => !avoid.has(found[at]!.page)).slice(0, 3);
  for (const at of tries) {
    try {
      const kept = await addFromWeb(found[at]!.url, credit(found[at]!), signal);
      return { thing, src: kept.src, a: kept.a, found, at };
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  return null;
}

/** The library photos and Commons pages already on a board, so nothing is added to it twice. */
function onBoard(board: Board | null): { ids: Set<string>; pages: Set<string> } {
  const srcs = (board?.pieces ?? []).flatMap((p) => (isPhoto(p) ? [p.src] : []));
  return { ids: new Set(srcs), pages: new Set(srcs.flatMap((src) => creditOf(src)?.page ?? [])) };
}

interface Gathered {
  got: Fetched[];
  /** Things the library already has on the board: nothing more is needed. */
  shown: string[];
  /** Things Commons had no free photo of. */
  none: string[];
  /** Things that could not be looked up, because Commons was slow or out of reach. */
  failed: string[];
}

/**
 * A free photo of each thing, from the library when it has one that is not on the board yet, otherwise from
 * Wikimedia Commons and then kept on this device. Gives up on what takes too long, so a slow answer never
 * holds the board back for long. `again` asks Commons even when the library's photo is already on the board.
 */
async function gather(things: string[], signal: AbortSignal, there: ReturnType<typeof onBoard>, again: boolean, wait = 9000): Promise<Gathered> {
  const late = new AbortController(), timer = setTimeout(() => late.abort(), wait), quit = () => late.abort();
  signal.addEventListener('abort', quit, { once: true });
  const out: Gathered = { got: [], shown: [], none: [], failed: [] };
  try {
    await Promise.all(things.map(async (thing) => {
      const own = libraryShows(thing);
      if (own && !there.ids.has(own.id)) return void out.got.push({ thing, src: own.id, a: own.a, found: [], at: 0 });
      if (own && !again) return void out.shown.push(thing);
      try {
        const found = await findPictures(thing, late.signal), kept = found.length ? await keepOne(thing, found, 0, late.signal, there.pages) : null;
        if (kept) out.got.push(kept);
        else (found.length ? out.failed : out.none).push(thing);
      } catch {
        out.failed.push(thing);
      }
    }));
    if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
    // In the order they were asked for, whichever answered first.
    out.got.sort((x, y) => things.indexOf(x.thing) - things.indexOf(y.thing));
    return out;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', quit);
  }
}

const quoted = (things: string[]): string => listed(things.map((t) => `“${t}”`));
/** What went wrong with the things that could not be added, in a sentence. */
function sorry({ none, failed }: Gathered, board: boolean): string {
  const lost = none.length ? `No free photo of ${quoted(none)} turned up. Try other words, or add your own picture.` : '';
  const later = failed.length ? `Wikimedia Commons could not be reached for ${quoted(failed)} just now. ${board ? `Ask again in a moment: “add a photo of ${failed[0]}”.` : 'Try again in a moment.'}` : '';
  return [lost, later].filter(Boolean).join(' ');
}

/** `Add a photo of Mount Fuji`: the picture joins the board that is open, and nothing else changes. */
async function addPictures(boardId: string, things: string[], signal: AbortSignal): Promise<void> {
  const result = await gather(things, signal, onBoard(now().board), true, 15_000);
  const open = now().board;
  if (signal.aborted || open?.id !== boardId) return;
  const placed: { piece: string; fetched: Fetched }[] = [];
  let next = open;
  for (const fetched of result.got) {
    const made = addPhoto(next, fetched);
    next = made.board;
    placed.push({ piece: made.id, fetched });
  }
  if (placed.length) commit(next, { select: placed.at(-1)!.piece });
  set({ lastAnswer: placed.length ? 'picture' : null });
  const fromLibrary = placed.filter((p) => !p.fetched.found.length).map((p) => p.fetched.thing);
  const fromCommons = placed.filter((p) => p.fetched.found.length);
  const said = placed.length
    ? `Added ${[fromLibrary.length ? `${listed(fromLibrary)} from the library` : '', fromCommons.length ? `${listed(fromCommons.map((p) => p.fetched.thing))}, free to use, from Wikimedia Commons` : ''].filter(Boolean).join(' and ')}.`
    : '';
  // One picture from Commons can be swapped for the next one found, as often as there are more.
  const only = fromCommons.length === 1 && placed.length === 1 ? fromCommons[0]! : null;
  say([said, sorry(result, false)].filter(Boolean).join(' '), only && only.fetched.found.length > 1 ? { name: 'Show another', run: () => void another(boardId, only.piece, only.fetched) } : undefined);
}

async function another(boardId: string, piece: string, shown: Fetched): Promise<void> {
  // Like any ask: it shows what it is doing, Stop stops it, and a newer ask takes its place.
  asked?.abort();
  const mine = (asked = new AbortController());
  set({ asking: true, progress: `Finding another photo of ${shown.thing}…` });
  try {
    const found = shown.found, avoid = onBoard(now().board).pages;
    avoid.add(found[shown.at]!.page);
    const next = await keepOne(shown.thing, found, (shown.at + 1) % found.length, mine.signal, avoid);
    const open = now().board;
    if (mine.signal.aborted) return;
    if (!next || open?.id !== boardId || !open.pieces.some((p) => p.id === piece)) return say(next ? 'That picture is no longer on the board.' : 'No other photo could be fetched just now.');
    commit(replacePhoto(open, piece, next), { select: piece });
    say(`Here is another photo of ${shown.thing}.`, { name: 'Show another', run: () => void another(boardId, piece, next) });
  } catch {
    // Stopped: the photo on the board stays.
  } finally {
    if (asked === mine) set({ asking: false, progress: null });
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
    const { plan, by, left, until, why, more, failed } = await ask(sentence, mine.signal);
    if (mine.signal.aborted) return;
    const allowance = left === undefined && !until && !failed ? null
      : { ...(left === undefined ? {} : { left }), ...(until ? { until } : {}), ...(why ? { why } : {}), ...(more ? { more } : {}), ...(failed ? { failed } : {}) };
    set({ allowance });
    const askMore = until && more ? { name: 'Ask for more', run: () => { window.open(more, '_blank', 'noopener'); } } : undefined;
    // The toast says who made the board and what is left, wherever they asked from: from the home page, the Ask tab
    // is not even open. Past a limit, it carries the way to ask for more.
    const tell = (missed: string) => {
      const note = allowanceNote({ by, ...allowance });
      const text = [by === 'claude' ? `Claude planned this board from your words.` : '', note, until && more ? moreNote : '', missed].filter(Boolean).join(' ');
      if (text) say(text, askMore);
    };
    // Out for the day: say so at once, whatever happens to this board while pictures are fetched.
    if (until) tell('');
    if (mine.signal.aborted || now().board?.id !== board.id) return;
    let extra: Fetched[] = [], missed = '';
    if (plan.finds.length) {
      set({ progress: `Finding ${listed(plan.finds)} on Wikimedia Commons…` });
      const result = await gather(plan.finds, mine.signal, { ids: new Set(plan.photos), pages: new Set() }, false);
      extra = result.got;
      missed = sorry(result, true);
    }
    const open = now().board;
    if (mine.signal.aborted || open?.id !== board.id) return;
    const use = () => { if (now().board?.id === board.id) { swapBoard((size) => planned(plan, size, extra)); set({ lastAnswer: by }); tell(missed); } };
    // The home page already shows the matcher's board. Only pictures found since are worth swapping it for.
    if (by === 'matcher' && matched && !extra.length) { set({ lastAnswer: by }); tell(missed); }
    else if (open === askedOn && !now().draft) use();
    // Someone carried on while it was thinking. Their work is not replaced without asking.
    else say(`${until ? `${allowanceNote({ by, ...allowance })} ` : ''}Your new board is ready.`, { name: 'Use it', run: () => { hush(); use(); } });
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
