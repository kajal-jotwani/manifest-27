import { create } from 'zustand';
import { ask, type Answer } from '../ask/client';
import { match } from '../ask/match';
import { boardFrom, type Plan } from '../ask/plan';
import { fromTemplate, type Template } from '../data/templates';
import { resize } from '../engine/ops';
import { isPhoto, type Board, type FormatId, type SheetId } from '../engine/types';
import { isUnstored } from '../paint/images';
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
  lastAnswer: Answer['by'] | null;
  sentence: string;
  notice: Notice | null;
}

const HISTORY = 100;
const clean = { draft: null, selected: null, past: [], future: [], asking: false, lastAnswer: null } satisfies Partial<EditorState>;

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

export const planned = (plan: Plan, size: Size): Board => boardFrom(plan, size, measure);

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
  set({ asking: true, selected: null, draft: null, sentence, lastAnswer: null });
  try {
    const { plan, by } = await ask(sentence, mine.signal);
    const open = now().board;
    if (mine.signal.aborted || open?.id !== board.id) return;
    const use = () => { if (now().board?.id === board.id) { swapBoard((size) => planned(plan, size)); set({ lastAnswer: by }); } };
    if (by === 'matcher' && matched) set({ lastAnswer: by });
    else if (open === askedOn && !now().draft) use();
    // Someone carried on while it was thinking. Their work is not replaced without asking.
    else say('Your new board is ready.', { name: 'Use it', run: () => { hush(); use(); } });
  } catch {
    // Stopped on purpose: whatever was on the board stays.
  } finally {
    if (asked === mine) set({ asking: false });
  }
}
export const stopAsking = (): void => { asked?.abort(); set({ asking: false }); };
export const setSentence = (sentence: string): void => set({ sentence });

export function changeSize(next: Partial<Size>): void {
  const { board } = now();
  if (!board) return;
  const fitted = resize(board, next);
  if (askedOn === board) askedOn = fitted;
  commit(fitted);
}
