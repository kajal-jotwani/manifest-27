import { useRef, useSyncExternalStore, type CSSProperties } from 'react';
import { clamp } from '../engine/math';
import { paintCutLetter, YEAR } from '../paint/lettering';
import type { Ctx } from '../paint/ink';
import { link } from '../router';
import { Ink } from './Art';

const faces = YEAR.map(({ ch, seed, scrap, face }) => (ctx: Ctx, w: number) => paintCutLetter(ctx, ch, w, w * 1.2, seed, scrap, face));
export const yearPainters = faces;

/* ---------- the year you can play with ---------- */

/**
 * Where each cut-out digit sits: the slot it belongs to (0 to 3) and how far it was pushed from there, in digit
 * widths. One for the whole app, so a scrambled year stays scrambled from screen to screen until it is put back.
 */
export interface Digit { slot: number; x: number; y: number; tilt: number }
const HOME: Digit[] = YEAR.map(({ tilt }, i) => ({ slot: i, x: 0, y: 0, tilt }));
let digits = HOME;
const listeners = new Set<() => void>();
const set = (next: Digit[]) => { digits = next; listeners.forEach((l) => l()); };
const useDigits = () => useSyncExternalStore((l) => { listeners.add(l); return () => void listeners.delete(l); }, () => digits);
export const scrambled = (all: Digit[]) => all.some((d, i) => d.slot !== i || d.x || d.y || d.tilt !== YEAR[i]!.tilt);

/**
 * How far a loose digit may sit off its row, in digit widths. Sideways it stays within the year itself, so a digit
 * left lying about never covers the links and buttons beside the logo (and never steals their taps).
 */
const LIFT = 0.25;
/** Dropped this close to another slot (in digit widths), a digit takes that slot and the one there swaps over. */
const SNAP = 0.35;

/**
 * Drops digit `i` at (x, y) from its slot. Near another slot it swaps with the digit there; near its own slot it
 * settles back in; anywhere else it stays where it was left, within the year, with a fresh tilt. A digit that lands
 * in a slot stands at its own tilt again, so putting the year back by hand looks exactly like the reset.
 */
export function drop(all: Digit[], i: number, x: number, y: number): Digit[] {
  const me = all[i]!, at = me.slot + x, last = YEAR.length - 1;
  const target = Math.round(clamp(at, 0, last));
  const close = Math.abs(at - target) <= SNAP && Math.abs(y) <= SNAP;
  const settle = (k: number, slot: number): Digit => ({ slot, x: 0, y: 0, tilt: YEAR[k]!.tilt });
  if (close && target === me.slot) return all.map((d, k) => (k === i ? settle(k, me.slot) : d));
  if (close) return all.map((d, k) => (k === i ? settle(k, target) : d.slot === target ? settle(k, me.slot) : d));
  const tilt = me.tilt + (x > 0 ? 9 : -9) * (Math.abs(x) > 1 ? 1.4 : 1);
  return all.map((d, k) => (k === i ? { ...d, x: clamp(x, -me.slot, last - me.slot), y: clamp(y, -LIFT, LIFT), tilt: clamp(tilt, -28, 28) } : d));
}

/** Only one digit is carried at a time, whatever mix of mouse, pen and fingers is on the screen. */
let carrying = false;

/** One logo on every screen: the chunky word, and a year cut out of magazines. Tap it to go home, or drag the year about. */
export function Wordmark({ current = false }: { current?: boolean }) {
  const all = useDigits(), held = useRef<number | null>(null), droppedAt = useRef(-1e9), logo = useRef<HTMLAnchorElement>(null);
  const home = link('/');

  const grab = (e: React.PointerEvent<HTMLElement>, i: number) => {
    // Ctrl-click on a Mac opens the context menu, which swallows the release: never start a drag from it.
    if (e.button || !e.isPrimary || e.ctrlKey || carrying) return;
    carrying = true;
    const piece = e.currentTarget, width = piece.offsetWidth || 1, id = e.pointerId, sx = e.clientX, sy = e.clientY, start = digits[i]!;
    let up = false;
    const at = (m: PointerEvent) => ({ x: start.x + (m.clientX - sx) / width, y: start.y + (m.clientY - sy) / width });
    const on = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      // The release was lost (let go in another window, say): end the drag here rather than follow a bare hover.
      if (m.buttons === 0 && m.pointerType === 'mouse') return off(m);
      if (!up && Math.hypot(m.clientX - sx, m.clientY - sy) < 4) return;
      if (!up) { up = true; held.current = i; }
      const { x, y } = at(m);
      set(digits.map((d, k) => (k === i ? { ...d, x, y } : d)));
    };
    const off = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      window.removeEventListener('pointermove', on);
      window.removeEventListener('pointerup', off);
      window.removeEventListener('pointercancel', off);
      carrying = false;
      if (!up) return;
      held.current = null;
      droppedAt.current = performance.now();
      // A cancelled drag (the browser took the gesture over) puts the digit back where it was picked up.
      if (m.type === 'pointercancel') set(digits.map((d, k) => (k === i ? { ...d, x: start.x, y: start.y, tilt: start.tilt } : d)));
      else { const { x, y } = at(m); set(drop(digits, i, x, y)); }
    };
    window.addEventListener('pointermove', on);
    window.addEventListener('pointerup', off);
    window.addEventListener('pointercancel', off);
  };

  return (
    <span className="wordmark-wrap">
      <a ref={logo} className="wordmark" aria-label="Manifest 2027, home" aria-current={current ? 'page' : undefined} draggable={false} href={home.href}
        onClick={(e) => {
          // The click that ends a drag is play, not a tap: it must not go home.
          if (performance.now() - droppedAt.current < 400) { e.preventDefault(); return; }
          home.onClick(e);
        }}>
        <span>Manifest</span>
        <span aria-hidden="true" className="wordmark-year">
          {all.map((d, i) => (
            <i key={i} className={held.current === i ? 'is-held' : undefined} onPointerDown={(e) => grab(e, i)}
              onDragStart={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}
              style={{ translate: `calc(${(d.slot - i + d.x) * 100}% + ${(d.slot - i + d.x) * 1}px) ${(d.y * 100) / 1.2}%`, rotate: `${d.tilt}deg`, zIndex: held.current === i ? 3 : d.x || d.y ? 2 : 1 } as CSSProperties}>
              <Ink a={1.2} paint={faces[i]!} bleed={0.06} />
            </i>
          ))}
        </span>
      </a>
      {scrambled(all) && (
        <button type="button" className="wordmark-reset" aria-label="Put 2027 back in order" title="Put 2027 back"
          // The button goes away once the year is back, so keep keyboard focus on the logo rather than lose it.
          onClick={() => { set(HOME); logo.current?.focus(); }}>↺</button>
      )}
    </span>
  );
}
