import { createStore, del, entries, get, set } from 'idb-keyval';
import { useSyncExternalStore } from 'react';
import { isPhoto, type Board } from '../engine/types';

/** Every board lives in this browser, in IndexedDB. Nothing here is sent anywhere. */
const boards = createStore('manifest-2027-boards', 'boards');
const LAST = 'manifest-2027-last';

export interface Kept {
  board: Board;
  at: number;
  /** A template someone only looked at is not worth keeping on their shelf. */
  touched: boolean;
}

/** What is read back was written by some version of this app, possibly an older one. */
const sound = (k: Kept | undefined): k is Kept => !!k?.board?.id && Array.isArray(k.board.pieces) && Array.isArray(k.board.columns) && typeof k.board.format === 'string';

let shelf: Kept[] | null = null;
const listeners = new Set<() => void>();
const changed = (next: Kept[]) => { shelf = next.sort((a, b) => b.at - a.at); listeners.forEach((l) => l()); };

async function read(): Promise<Kept[]> {
  const all = await entries<string, Kept>(boards).catch(() => []);
  return all.map(([, kept]) => kept).filter(sound);
}

/** Returns false when this browser will not store anything, as some private windows do not. */
export async function keep(board: Board, touched: boolean): Promise<boolean> {
  const kept: Kept = { board, touched, at: Date.now() };
  try {
    await set(board.id, kept, boards);
  } catch {
    return false;
  }
  try { localStorage.setItem(LAST, board.id); } catch { /* the shelf still works without it */ }
  if (shelf) changed([kept, ...shelf.filter((k) => k.board.id !== board.id)]);
  return true;
}

export async function fetchBoard(id: string): Promise<Kept | null> {
  const kept = await get<Kept>(id, boards).catch(() => undefined);
  return sound(kept) ? kept : null;
}

export async function lastBoard(): Promise<Kept | null> {
  let id: string | null = null;
  try { id = localStorage.getItem(LAST); } catch { /* fall through to the newest */ }
  return (id && (await fetchBoard(id))) || ((await read()).sort((a, b) => b.at - a.at)[0] ?? null);
}

export async function discard(id: string): Promise<void> {
  await del(id, boards).catch(() => undefined);
  if (shelf) changed(shelf.filter((k) => k.board.id !== id));
}

/** Sweep away boards that were opened and never changed. They get a day, so going back still finds them. */
export async function sweep(except: string): Promise<void> {
  const stale = (await read()).filter((k) => !k.touched && k.board.id !== except && Date.now() - k.at > 864e5);
  for (const k of stale) await discard(k.board.id);
}

/** Another tab may have changed the shelf. */
export async function refreshShelf(): Promise<void> {
  if (shelf) changed(await read());
}

export async function picturesInUse(): Promise<Set<string>> {
  return new Set((await read()).flatMap((k) => k.board.pieces.filter(isPhoto).map((p) => p.src)));
}

let reading = false;
const subscribe = (l: () => void) => {
  listeners.add(l);
  if (!shelf && !reading) {
    reading = true;
    void read().then(changed);
  }
  return () => void listeners.delete(l);
};
const NONE: Kept[] = [];
export const useShelf = (): Kept[] => useSyncExternalStore(subscribe, () => shelf ?? NONE);
