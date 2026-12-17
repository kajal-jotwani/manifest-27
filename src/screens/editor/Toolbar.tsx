import { restack, setEdge } from '../../engine/ops';
import { isPhoto, type Board, type Edge, type Lettering, type Piece } from '../../engine/types';
import { STYLES } from '../../paint/lettering';
import { commit, useEditor } from '../../store/editor';
import { Icon, type IconName } from '../../ui/Icon';
import { copyPiece, focusPiece, isLoose, nameOf, retype, swapIn, take } from './pieces';

const EDGES: [Edge, string][] = [['print', 'Photo print'], ['polaroid', 'Instant photo'], ['torn', 'Torn out'], ['none', 'None']];
const Tool = ({ icon, name, run }: { icon: IconName; name: string; run: () => void }) => <button type="button" className="tool" onClick={run}><Icon name={icon} />{name}</button>;

export function Toolbar({ board, piece }: { board: Board; piece: Piece | undefined }) {
  if (!piece) {
    return (
      <p className="ed-hint">
        <span className="wide-only">{board.snap ? 'Drop your pictures anywhere on the board. They snap into the grid, and words sit on top.' : 'Drag anything. Pull a corner to resize it, or the round handle to turn it.'}</span>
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
          <label className="tool drop-tool"><Icon name="swap" />Swap picture<input className="vh" type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) void swapIn(id, file); e.target.value = ''; }} /></label>
          {!board.snap && <label className="tool">Edge<select className="toolbar-select" value={piece.edge} onChange={(e) => commit(setEdge(now(), id, e.target.value as Edge))}>{EDGES.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>}
        </>
      )}
      <Tool icon="copy" name="Copy" run={() => copyPiece(id)} />
      {piece.kind !== 'text' && piece.kind !== 'card' && <Tool icon="flip" name="Flip" run={() => commit({ ...now(), pieces: now().pieces.map((p) => (p.id === id ? { ...p, flip: !p.flip } : p)) })} />}
      {isLoose(board, piece) && <><Tool icon="front" name="To front" run={() => commit(restack(now(), id, 'front'))} /><Tool icon="back" name="To back" run={() => commit(restack(now(), id, 'back'))} /></>}
      <Tool icon="bin" name="Delete" run={() => take(id)} />
    </div>
  );
}
