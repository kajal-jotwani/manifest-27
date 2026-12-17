import { create } from 'zustand';
import { newId } from '../../engine/math';
import { commit, preview, useEditor } from '../../store/editor';
import { add, toBoard, withItem, type Item } from './pieces';

/** Something on its way from the tray to the board. */
interface Carry {
  item: Item | null;
  x: number;
  y: number;
  over: boolean;
}
export const useCarry = create<Carry>(() => ({ item: null, x: 0, y: 0, over: false }));

const HOLD = 260;

/**
 * A tap adds the item. With a mouse, pulling it out of the tray carries it. On a touch screen the
 * tray has to scroll too, so there it is picked up by holding it for a moment.
 */
export function lift(e: React.PointerEvent<HTMLElement>, item: Item): void {
  if (e.button || !e.isPrimary) return;
  const touch = e.pointerType !== 'mouse', id = e.pointerId, sx = e.clientX, sy = e.clientY, target = e.currentTarget, pieceId = newId();
  let carrying = false, moved = false, frame = 0, x = sx, y = sy;
  const pick = () => {
    carrying = true;
    if (touch) navigator.vibrate?.(8);
    try { target.setPointerCapture(id); } catch { /* already gone */ }
    useCarry.setState({ item, x, y, over: false });
  };
  const timer = touch ? window.setTimeout(pick, HOLD) : 0;
  const show = () => {
    frame = 0;
    const { board } = useEditor.getState();
    if (!board) return;
    const at = toBoard(board, x, y);
    useCarry.setState({ x, y, over: at.inside });
    preview(at.inside && item.kind === 'photo' && board.snap ? withItem(board, item, at, pieceId) : null);
  };
  const move = (m: PointerEvent) => {
    if (m.pointerId !== id) return;
    x = m.clientX;
    y = m.clientY;
    const far = Math.hypot(x - sx, y - sy);
    moved ||= far > 10;
    if (!carrying && touch && far > 10) return end();
    if (!carrying && !touch && far > 5) pick();
    if (carrying) frame ||= requestAnimationFrame(show);
  };
  const end = () => {
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', key, true);
    if (carrying) { preview(null); useCarry.setState({ item: null, over: false }); }
  };
  const up = (u: PointerEvent) => {
    if (u.pointerId !== id) return;
    const { board } = useEditor.getState(), was = carrying;
    end();
    if (!was || !board) return;
    // The click that follows a drag is not a tap.
    const quiet = (c: MouseEvent) => { c.preventDefault(); c.stopPropagation(); };
    target.addEventListener('click', quiet, { capture: true, once: true });
    setTimeout(() => target.removeEventListener('click', quiet, { capture: true }), 60);
    // Held a moment too long, but never moved: that was meant as a tap.
    if (touch && !moved) return add(item);
    const at = toBoard(board, u.clientX, u.clientY);
    if (at.inside) commit(withItem(board, item, { x: at.x, y: at.y }, pieceId), { select: pieceId });
  };
  const cancel = (c: PointerEvent) => c.pointerId === id && end();
  const key = (k: KeyboardEvent) => { if (k.key === 'Escape' && carrying) { k.stopPropagation(); end(); } };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('keydown', key, true);
}

/**
 * While something is carried the tray must not scroll. Safari only listens to a handler that was there
 * before the finger came down, so the editor keeps this one for as long as it is open.
 */
export function holdStill(): () => void {
  const hold = (t: TouchEvent) => { if (useCarry.getState().item && t.cancelable) t.preventDefault(); };
  document.addEventListener('touchmove', hold, { passive: false });
  return () => document.removeEventListener('touchmove', hold);
}

export const trayProps = (item: Item) => ({
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => lift(e, item),
  onClick: () => add(item),
  onContextMenu: (e: React.MouseEvent) => { if (useCarry.getState().item) e.preventDefault(); },
});
