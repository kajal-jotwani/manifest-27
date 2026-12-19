import { setEdge } from '../../engine/ops';
import { isPhoto, type Board, type Edge, type Lettering, type Piece } from '../../engine/types';
import { STYLES } from '../../paint/lettering';
import { commit, say, useEditor } from '../../store/editor';
import { Icon, type IconName } from '../../ui/Icon';
import { copyPiece, focusPiece, freed, FREED, isLoose, layered, nameOf, retype, swapIn, take, type Layer } from './pieces';

const EDGES: [Edge, string][] = [['print', 'Photo print'], ['polaroid', 'Instant photo'], ['torn', 'Torn out'], ['none', 'None']];
const Tool = ({ icon, name, run }: { icon: IconName; name: string; run: () => void }) => <button type="button" className="tool" onClick={run}><Icon name={icon} />{name}</button>;
const LAYERS: [Layer, IconName, string, string, string][] = [
  ['up', 'forward', 'Bring forward', ']', ']'], ['down', 'backward', 'Send backward', '[', '['], ['front', 'front', 'Bring to front', 'Shift+]', '⇧ ]'], ['back', 'back', 'Send to back', 'Shift+[', '⇧ ['],
];

export function Toolbar({ board, piece }: { board: Board; piece: Piece | undefined }) {
  if (!piece) {
    return (
      <p className="ed-hint">
        <span className="wide-only">{board.snap ? 'Drop pictures anywhere and they snap into the grid. To resize or turn one, pick it and choose Resize and turn.' : 'Drag anything. Pull a corner to resize it, or the round handle to turn it.'}</span>
        <span className="narrow-only">Tap anything below to add it, or hold to drag.</span>
      </p>
    );
  }
  const now = () => useEditor.getState().board!, { id } = piece;
  return (
    <div className="toolbar" role="group" aria-label="Tools for this piece" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); focusPiece(id); } }}>
      {piece.kind === 'text' ? (
        <>
          <textarea className="toolbar-words" rows={1} aria-label="Edit the words" maxLength={120} value={piece.text} onChange={(e) => commit(retype(now(), id, e.target.value || ' ', piece.style), { merge: `words-${id}` })} />
          <select className="toolbar-select" aria-label="Lettering" value={piece.style} onChange={(e) => commit(retype(now(), id, piece.text, e.target.value as Lettering))}>{Object.entries(STYLES).map(([key, s]) => <option key={key} value={key}>{s.name}</option>)}</select>
        </>
      ) : <strong>{nameOf(piece)}</strong>}
      {isPhoto(piece) && (
        <>
          {/* The button goes once the grid lets go, so the picture takes the focus and + - and R work straight away. */}
          {!isLoose(board, piece) && <Tool icon="resize" name="Resize and turn" run={() => { commit(freed(now(), piece), { select: id }); say(FREED); requestAnimationFrame(() => focusPiece(id)); }} />}
          <label className="tool drop-tool"><Icon name="swap" />Swap picture<input className="vh" type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) void swapIn(id, file); e.target.value = ''; }} /></label>
          {!board.snap && <label className="tool">Edge<select className="toolbar-select" value={piece.edge} onChange={(e) => commit(setEdge(now(), id, e.target.value as Edge))}>{EDGES.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>}
        </>
      )}
      <Tool icon="copy" name="Copy" run={() => copyPiece(id)} />
      {piece.kind !== 'text' && piece.kind !== 'card' && <Tool icon="flip" name="Flip" run={() => commit({ ...now(), pieces: now().pieces.map((p) => (p.id === id ? { ...p, flip: !p.flip } : p)) })} />}
      {isLoose(board, piece) && (
        <span className="tool-group" role="group" aria-label="Layer">
          <span className="tool-group-name" aria-hidden="true">Layer</span>
          {LAYERS.map(([where, icon, name, keys, shown]) => (
            <button key={where} type="button" className="tool tool-icon" aria-label={name} title={`${name} (${shown})`} aria-keyshortcuts={keys} disabled={!layered(board, piece, where)}
              onClick={(e) => {
                const next = layered(now(), piece, where), button = e.currentTarget;
                if (next) commit(next, { select: id });
                // A button that can go no further is dimmed, and a dimmed button drops the focus: hand it to the piece.
                requestAnimationFrame(() => { if (button.disabled || !button.isConnected) focusPiece(id); });
              }}><Icon name={icon} /></button>
          ))}
        </span>
      )}
      <Tool icon="bin" name="Delete" run={() => take(id)} />
    </div>
  );
}
