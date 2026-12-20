import { heightOf } from '../../engine/formats';
import { addPhoto, addTop, duplicate, looseSize, patch, remove, replacePhoto, restack, setSnap, stepPhoto } from '../../engine/ops';
import { follow } from '../../engine/label';
import { clamp, newId } from '../../engine/math';
import { keepInside } from '../../engine/settle';
import { isPhoto, UNIT, type Board, type Lettering, type Piece, type Place, type TopPiece } from '../../engine/types';
import { cardById } from '../../paint/cards';
import { addUpload, creditOf } from '../../paint/images';
import { measure } from '../../paint/lettering';
import { TAPE_ASPECT, TAPES } from '../../paint/tapes';
import { photoById } from '../../data/photos';
import { commit, say, useEditor } from '../../store/editor';

/** The board on screen. The tray needs it to know where something was let go. */
let element: HTMLElement | null = null;
export const setStage = (el: HTMLElement | null): void => { element = el; };

export function toBoard(board: Board, clientX: number, clientY: number): { x: number; y: number; inside: boolean } {
  const box = element?.getBoundingClientRect();
  if (!box?.width) return { x: 500, y: heightOf(board) / 2, inside: false };
  const x = ((clientX - box.left) / box.width) * UNIT, y = ((clientY - box.top) / box.height) * heightOf(board), slack = 24;
  return { x, y, inside: clientX > box.left - slack && clientX < box.right + slack && clientY > box.top - slack && clientY < box.bottom + slack };
}

/** Something in the tray that could go on the board. */
export type Item = { kind: 'photo'; src: string; a: number } | { kind: 'card'; card: string } | { kind: 'tape'; tape: string } | { kind: 'text'; text: string; style: Lettering };

export function nameOf(p: Item | Piece): string {
  if (p.kind === 'photo') return photoById(p.src)?.name ?? creditOf(p.src)?.title ?? 'your picture';
  if (p.kind === 'card') return cardById(p.card).name;
  if (p.kind === 'tape') return TAPES.find((t) => t.id === p.tape)?.name ?? 'tape';
  return p.text.replace(/\s+/g, ' ').slice(0, 40);
}

/** Words never get so big they stop being words, whatever shape the board is. */
function topFrom(board: Board, item: Exclude<Item, { kind: 'photo' }>, at: { x: number; y: number } | undefined, id: string): TopPiece {
  const grow = Math.sqrt(heightOf(board) / 720), height = heightOf(board), n = board.pieces.filter((p) => !isPhoto(p)).length;
  const spot = at ?? { x: 500 + (((n * 2) % 5) - 2) * 60, y: height / 2 + (((n * 3) % 5) - 2) * 50 };
  const base = { id, ...spot, r: 0 };
  let top: TopPiece;
  if (item.kind === 'card') { const w = 200 * grow * Math.min(1, Math.sqrt(1 / cardById(item.card).a)); top = { ...base, kind: 'card', card: item.card, w, h: w * cardById(item.card).a }; }
  else if (item.kind === 'tape') { const w = 170 * grow; top = { ...base, kind: 'tape', tape: item.tape, w, h: w * TAPE_ASPECT, r: -4 }; }
  else { const m = measure(item.text, item.style), size = Math.min(44 * grow, 900 / m.w); top = { ...base, kind: 'text', text: item.text, style: item.style, w: m.w * size, h: m.h * size }; }
  return at ? top : keepInside(top, height);
}

export function withItem(board: Board, item: Item, at?: { x: number; y: number }, id = newId()): Board {
  return item.kind === 'photo' ? addPhoto(board, item, at, id).board : addTop(board, topFrom(board, item, at, id));
}

export function add(item: Item, at?: { x: number; y: number }): void {
  const { board } = useEditor.getState();
  if (!board) return;
  const id = newId();
  commit(withItem(board, item, at, id), { select: id });
}

export const MOST = 80;

/** Bring in pictures from the device, one after another so a big batch cannot run out of memory. */
export async function addFiles(files: Iterable<File>, at?: { x: number; y: number }): Promise<void> {
  const list = Array.from(files).filter((f) => f.type.startsWith('image/') || /\.(heic|heif|avif|jpe?g|png|webp|gif)$/i.test(f.name));
  if (!list.length) return say('That file is not a picture.');
  let failed = 0, added = 0;
  for (const file of list) {
    const { board } = useEditor.getState();
    if (!board) return;
    if (board.pieces.length >= MOST) { say(`A board holds up to ${MOST} pieces. The rest were left out.`); break; }
    try {
      const { src, a } = await addUpload(file), current = useEditor.getState().board;
      if (current?.id !== board.id) return;
      const id = newId();
      commit(withItem(current, { kind: 'photo', src, a }, at, id), { merge: 'files', select: list.length === 1 ? id : undefined });
      window.dispatchEvent(new Event('uploads'));
      added++;
    } catch {
      failed++;
    }
  }
  if (failed) say(`${failed === 1 ? 'One picture' : `${failed} pictures`} could not be opened. JPG, PNG and WebP always work.${added ? '' : ' iPhone HEIC photos open in Safari.'}`);
}

export async function swapIn(id: string, file: File): Promise<void> {
  try {
    const { src, a } = await addUpload(file), { board } = useEditor.getState();
    window.dispatchEvent(new Event('uploads'));
    if (board) commit(replacePhoto(board, id, { src, a }), { select: id });
  } catch {
    say('That picture could not be opened. JPG, PNG and WebP always work.');
  }
}

export function retype(board: Board, id: string, text: string, style: Lettering): Board {
  // Words written on a photo are fitted to it again, whatever their new length.
  return follow({
    ...board,
    auto: false,
    pieces: board.pieces.map((p) => {
      if (p.id !== id || p.kind !== 'text') return p;
      // Keep the size of the letters, and let the paper grow around them.
      const size = p.w / measure(p.text, p.style).w, m = measure(text, style), fit = Math.min(size, 960 / m.w);
      return { ...p, text, style, w: m.w * fit, h: m.h * fit };
    }),
  });
}

/** Scale a piece around its centre, between a thumbnail and a little over the whole board. */
export function scaled(board: Board, p: Place, by: number): Pick<Place, 'w' | 'h'> {
  const k = clamp(by, 36 / Math.min(p.w, p.h * 3), Math.min(1500 / p.w, (heightOf(board) * 1.5) / p.h));
  return { w: p.w * k, h: p.h * k };
}

export const turned = (r: number): number => ((((r + 180) % 360) + 360) % 360) - 180;

export const isLoose = (board: Board, p: Piece): boolean => !(board.snap && isPhoto(p));

/**
 * A picture in the grid can be resized and turned too. The grid lets go of every picture, each one
 * staying exactly where it was, and Undo puts the grid back in one step. Grid pictures touch, so this
 * one comes in front of the others (still under the words), or it would grow out of sight beneath them.
 */
export function freed(board: Board, p: Piece): Board {
  if (isLoose(board, p)) return board;
  const free = setSnap(board, false), rest = free.pieces.filter((q) => q.id !== p.id), at = rest.findLastIndex(isPhoto) + 1;
  return { ...free, pieces: [...rest.slice(0, at), free.pieces.find((q) => q.id === p.id)!, ...rest.slice(at)] };
}
export const FREED = 'Your pictures move freely now. Turn on Snap to grid to line them up again.';

export type Layer = 'front' | 'back' | 'up' | 'down';
/** The board with this piece moved in the stack, or null when it cannot go any further that way. Grid pictures never overlap, so they have no stack. */
export function layered(board: Board, piece: Piece, where: Layer): Board | null {
  const next = isLoose(board, piece) ? restack(board, piece.id, where) : board;
  return next === board ? null : next;
}
const LAYER_KEYS: Record<string, Layer> = { ']': 'up', '[': 'down', '}': 'front', '{': 'back' };

/**
 * Only a plain press starts a drag. On a Mac, Control with a click opens the context menu, which takes
 * the release for itself, so a drag begun then would never end.
 */
const MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
export const pressed = (e: React.PointerEvent): boolean => !e.button && e.isPrimary && !(MAC && e.ctrlKey);

/** Keep at least the middle of a piece on the board, so nothing can be lost over the edge. */
export const within = (board: Board, x: number, y: number) => ({ x: clamp(x, 0, UNIT), y: clamp(y, 0, heightOf(board)) });

export function pieceKey(e: React.KeyboardEvent, piece: Piece): void {
  const { board } = useEditor.getState();
  if (!board) return;
  const layer = LAYER_KEYS[e.key];
  // On many keyboards brackets are typed with Option or AltGr, so only Cmd and a plain Ctrl rule these out.
  if (layer && !e.metaKey && !(e.ctrlKey && !e.altKey)) {
    e.preventDefault();
    e.stopPropagation();
    const next = layered(board, piece, layer);
    if (next) commit(next, { select: piece.id });
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const far = e.shiftKey ? 40 : 8, loose = isLoose(board, piece), id = piece.id;
  const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] as [number, number] | undefined;
  const done = (next: Board, merge = '') => { e.preventDefault(); e.stopPropagation(); commit(next, { merge: merge && `${merge}-${id}`, select: id }); };
  if (arrow) return done(loose ? patch(board, id, within(board, piece.x + arrow[0] * far, piece.y + arrow[1] * far)) : stepPhoto(board, id, ...arrow), loose ? 'move' : '');
  if (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_') {
    done(patch(freed(board, piece), id, scaled(board, piece, e.key === '+' || e.key === '=' ? 1.06 : 1 / 1.06)), 'size');
    if (!loose) say(FREED);
    return;
  }
  if (e.key === 'r' || e.key === 'R') {
    done(patch(freed(board, piece), id, { r: turned(piece.r + (e.shiftKey ? -5 : 5)) }), 'turn');
    if (!loose) say(FREED);
    return;
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    e.stopPropagation();
    take(id);
  }
}

const pieceElement = (id: string) => document.querySelector<HTMLElement>(`[data-piece="${CSS.escape(id)}"]`);
/** The paper clips what hangs over its edge. Focus must not scroll it to show the rest, or the board slides. */
export const focusPiece = (id: string): void => pieceElement(id)?.focus({ preventScroll: true });

/** Delete a piece and move on to its neighbour, so the keyboard never loses its place. */
export function take(id: string): void {
  const { board } = useEditor.getState(), i = board?.pieces.findIndex((p) => p.id === id) ?? -1;
  if (!board || i < 0) return;
  const next = board.pieces[i + 1] ?? board.pieces[i - 1];
  commit(remove(board, id), { select: null });
  requestAnimationFrame(() => ((next && pieceElement(next.id)) ?? element)?.focus({ preventScroll: true }));
}

/** Enter, or a screen reader's press, goes from a piece to its tools. */
export function openTools(id: string): void {
  useEditor.setState({ selected: id });
  requestAnimationFrame(() => document.querySelector<HTMLElement>('.toolbar :is(textarea, input, select, button)')?.focus());
}

export function copyPiece(id: string): void {
  const { board } = useEditor.getState();
  if (!board) return;
  const made = duplicate(board, id), keys = !!document.activeElement?.closest('[data-piece]');
  commit(made.board, { select: made.id });
  // The keys go on working on the piece that is selected, so they follow it to the copy.
  if (keys) requestAnimationFrame(() => focusPiece(made.id));
}

export const looseBox = (board: Board, item: Item): { w: number; h: number } => (item.kind === 'photo' ? looseSize(board, item.a) : topFrom(board, item, undefined, 'x'));
