import { aiReady } from '../../ask/client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { heightOf, sizeKey } from '../../engine/formats';
import { dropPhoto, patch } from '../../engine/ops';
import { isPhoto, UNIT, type Board, type Piece, type Place } from '../../engine/types';
import { castsShadow, PATTERN, patternInk } from '../../paint/board';
import { commit, preview, select, stopAsking, useEditor } from '../../store/editor';
import { Art } from '../../ui/Art';
import { luma } from '../../paint/ink';
import { addFiles, isLoose, nameOf, openTools, pieceKey, pressed, scaled, setStage, toBoard, turned, within } from './pieces';
import { useCarry } from './carry';

const pct = (v: number, of: number) => `${(v / of) * 100}%`;
export const boxOf = (p: Place, H: number): CSSProperties => ({ left: pct(p.x - p.w / 2, UNIT), top: pct(p.y - p.h / 2, H), width: pct(p.w, UNIT), height: pct(p.h, H), rotate: `${p.r}deg` });

function paperLook({ paper, pattern }: Board): CSSProperties {
  const ink = patternInk(paper), cell = `calc(${PATTERN / 10} * 1cqw)`;
  if (pattern === 'grid') return { backgroundColor: paper, backgroundImage: `linear-gradient(${ink} .14cqw, transparent .14cqw), linear-gradient(90deg, ${ink} .14cqw, transparent .14cqw)`, backgroundSize: `${cell} ${cell}` };
  if (pattern === 'dots') return { backgroundColor: paper, backgroundImage: `radial-gradient(circle, ${ink} .24cqw, transparent .26cqw)`, backgroundSize: `${cell} ${cell}` };
  return { backgroundColor: paper };
}

interface Held {
  id: string;
  /** Where a packed photo floats while the grid makes room for it. */
  float: Place | null;
  guides: { x: boolean; y: boolean };
  /** Which side the turn handle was on when the turn began, so it stays under the finger. */
  low?: boolean;
  /** Whether the piece had one outside handle when the resize began. Swapping handles mid-drag would drop the pointer. */
  tiny?: boolean;
}

const MAGNET = 9;

export function Stage() {
  const saved = useEditor((s) => s.board)!, draft = useEditor((s) => s.draft), selected = useEditor((s) => s.selected), asking = useEditor((s) => s.asking), progress = useEditor((s) => s.progress);
  const board = draft ?? saved, H = heightOf(board), [held, setHeld] = useState<Held | null>(null), [over, setOver] = useState(false);
  const carrying = useCarry((s) => s.over), ref = useRef<HTMLDivElement>(null), stop = useRef<(() => void) | null>(null);
  useEffect(() => { setStage(ref.current); return () => { setStage(null); stop.current?.(); }; }, []);
  const chosen = board.pieces.find((p) => p.id === selected), dark = luma(board.paper) < 110;
  // Near the top edge the turn handle would sit under the toolbar, so it hangs below the piece instead.
  const low = held?.low ?? (!!chosen && chosen.y - (Math.cos((chosen.r * Math.PI) / 180) * chosen.h) / 2 < H * 0.07);

  // On a piece the size of a fingertip, four handles would leave nothing to drag it by. It gets one, outside.
  const tiny = held?.tiny ?? (!!chosen && Math.min(chosen.w, chosen.h) * ((ref.current?.clientWidth ?? 600) / UNIT) < 92);

  /** Pictures may still be arriving while something is dragged, so a move is always made on the board as it is now. */
  const holding = (id: string): Board | null => { const live = useEditor.getState().board; return live?.pieces.some((p) => p.id === id) ? live : null; };

  /** Follow one pointer until it lifts. Nothing is kept until then, and Escape puts everything back. */
  function follow(e: React.PointerEvent, move: (x: number, y: number, shift: boolean) => Board | null, end?: () => void) {
    stop.current?.();
    const id = e.pointerId, target = e.currentTarget as HTMLElement, sx = e.clientX, sy = e.clientY;
    let going = false, frame = 0, last: PointerEvent | null = null;
    try { target.setPointerCapture(id); } catch { /* the pointer may already be up */ }
    const step = () => {
      frame = 0;
      if (last) { const next = move(last.clientX, last.clientY, last.shiftKey); if (next) preview(next); }
    };
    const onMove = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      if (!going && Math.hypot(m.clientX - sx, m.clientY - sy) < 4) return;
      going = true;
      last = m;
      frame ||= requestAnimationFrame(step);
    };
    const finish = (keep: boolean) => {
      stop.current = null;
      cancelAnimationFrame(frame);
      if (keep && going) step();
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
      const { draft: made } = useEditor.getState();
      if (keep && made) commit(made); else preview(null);
      setHeld(null);
      end?.();
    };
    const onUp = (u: PointerEvent) => u.pointerId === id && finish(true);
    const onCancel = (u: PointerEvent) => u.pointerId === id && finish(false);
    const onKey = (k: KeyboardEvent) => { if (k.key === 'Escape') { k.preventDefault(); k.stopPropagation(); finish(false); } };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);
    stop.current = () => finish(false);
  }

  function grab(e: React.PointerEvent<HTMLButtonElement>, piece: Piece) {
    if (!pressed(e)) return;
    e.stopPropagation();
    e.currentTarget.focus({ preventScroll: true });
    select(piece.id);
    const start = useEditor.getState().board!, from = toBoard(start, e.clientX, e.clientY), dx = piece.x - from.x, dy = piece.y - from.y, loose = isLoose(start, piece);
    follow(e, (cx, cy, shift) => {
      const live = holding(piece.id);
      if (!live) return null;
      const at = toBoard(live, cx, cy);
      if (!loose) {
        setHeld({ id: piece.id, float: { ...piece, x: at.x + dx, y: at.y + dy }, guides: { x: false, y: false } });
        return dropPhoto(live, piece.id, at.x, at.y);
      }
      const spot = within(live, at.x + dx, at.y + dy), gx = !shift && Math.abs(spot.x - 500) < MAGNET, gy = !shift && Math.abs(spot.y - H / 2) < MAGNET;
      setHeld({ id: piece.id, float: null, guides: { x: gx, y: gy } });
      return patch(live, piece.id, { x: gx ? 500 : spot.x, y: gy ? H / 2 : spot.y });
    });
  }

  const shape = (e: React.PointerEvent, how: 'size' | 'turn') => {
    if (!pressed(e) || !chosen) return;
    e.stopPropagation();
    e.preventDefault();
    const start = useEditor.getState().board!, p = chosen, from = toBoard(start, e.clientX, e.clientY), reach = Math.max(Math.hypot(from.x - p.x, from.y - p.y), Math.hypot(p.w, p.h) / 2);
    const angle = (x: number, y: number) => (Math.atan2(y - p.y, x - p.x) * 180) / Math.PI, began = angle(from.x, from.y);
    setHeld({ id: p.id, float: null, guides: { x: false, y: false }, low, tiny });
    follow(e, (cx, cy, shift) => {
      const live = holding(p.id);
      if (!live) return null;
      const at = toBoard(live, cx, cy);
      if (how === 'size') return patch(live, p.id, scaled(live, p, Math.hypot(at.x - p.x, at.y - p.y) / reach));
      // Turned by as much as the pointer has gone round the middle, wherever the handle sits.
      const raw = turned(p.r + angle(at.x, at.y) - began), near = Math.round(raw / (shift ? 15 : 90)) * (shift ? 15 : 90);
      return patch(live, p.id, { r: turned(shift || Math.abs(raw - near) < 3 ? near : raw) });
    });
  };

  return (
    <div className="stage-fit">
      <div className={`stage-board${over || carrying ? ' is-over' : ''}`} style={{ aspectRatio: `1000 / ${H}`, '--ratio': 1000 / H } as CSSProperties}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const at = toBoard(saved, e.clientX, e.clientY);
          if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files, { x: at.x, y: at.y });
        }}>
        <div ref={ref} tabIndex={-1} role="group" aria-label={`Your board, ${board.name}`} className="stage-paper" data-size={sizeKey(board)} style={paperLook(board)} onPointerDown={(e) => e.target === e.currentTarget && select(null)}
          onScroll={(e) => { e.currentTarget.scrollTop = 0; e.currentTarget.scrollLeft = 0; }}>
          {board.pieces.map((p) => {
            const mine = held?.id === p.id, lifted = mine && held.float, flat = isPhoto(p) ? board.snap : !castsShadow(p);
            return (
              <button key={p.id} type="button" data-piece={p.id} aria-label={`${isPhoto(p) ? 'Picture' : p.kind === 'tape' ? 'Tape' : 'Words'}: ${nameOf(p)}`} aria-describedby="piece-keys" aria-pressed={p.id === selected}
                className={`piece${flat && !lifted ? ' is-flat' : ''}${mine ? ' is-held' : ''}${lifted ? ' is-lifted' : ''}${p.kind === 'photo' ? '' : ' is-top'}`}
                style={boxOf(lifted || p, H)} onPointerDown={(e) => grab(e, p)} onKeyDown={(e) => pieceKey(e, p)} onClick={(e) => { if (!e.detail) openTools(p.id); }} onFocus={(e) => e.currentTarget.matches(':focus-visible') && select(p.id)}>
                <Art piece={p} />
              </button>
            );
          })}
          {held?.float && chosen && <span className="piece-slot" style={boxOf(chosen, H)} />}
          {held?.guides.x && <i className="guide guide-x" />}
          {held?.guides.y && <i className="guide guide-y" />}
          {!board.pieces.length && (
            <div className="stage-empty" style={{ color: dark ? '#fbf8f3' : '#1c1a19' }}>
              <strong>Your board is empty.</strong>
              <span>Drop pictures here, or pick some from the tray.</span>
            </div>
          )}
        </div>
        {chosen && !held?.float && (
          <div className="select-layer">
            <div className={`select-box${held ? ' is-held' : ''}${low ? ' is-low' : ''}${tiny ? ' is-tiny' : ''}`} style={boxOf(chosen, H)}>
              {/* In the grid pictures touch, so handles would sit on the neighbours. Resize and turn in the toolbar lets the grid go first. */}
              {isLoose(board, chosen) && (
                <>
                  <span className="select-stem" />
                  <span className="handle handle-turn" title="Turn" onPointerDown={(e) => shape(e, 'turn')}><i /></span>
                  {(tiny ? ['out-se'] : ['nw', 'ne', 'sw', 'se']).map((c) => <span key={c} className={`handle handle-${c}`} title="Resize" onPointerDown={(e) => shape(e, 'size')}><i /></span>)}
                </>
              )}
            </div>
          </div>
        )}
        {asking && (
          <div className="stage-busy" role="status">
            <strong>{progress ?? (aiReady() ? 'Claude is planning your board…' : 'Cutting and sticking…')}</strong>
            <button type="button" className="quiet" onClick={stopAsking}>Stop</button>
          </div>
        )}
      </div>
      <span id="piece-keys" className="vh">Arrow keys move it, plus and minus resize it, R turns it, Delete removes it. Enter opens its tools.</span>
    </div>
  );
}
