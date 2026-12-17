import { useEffect, useState } from 'react';
import { templateById, fromTemplate } from '../../data/templates';
import { dimOf, FORMAT_IDS, FORMATS, SHEET_IDS, SHEETS } from '../../engine/formats';
import { setGaps, setSnap } from '../../engine/ops';
import { copyLink, copyPicture, download, print, share } from '../../output/actions';
import { decode } from '../../output/link';
import type { PrintKind } from '../../output/print';
import type { Board } from '../../engine/types';
import { changeSize, commit, redo, reopen, say, select, start, undo, useEditor } from '../../store/editor';
import { Art } from '../../ui/Art';
import { Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { Wordmark } from '../../ui/Wordmark';
import { holdStill, useCarry } from './carry';
import { addFiles, copyPiece, looseBox, withItem } from './pieces';
import { Stage } from './Stage';
import { Toolbar } from './Toolbar';
import { TABS, Tray, type Tab } from './Tray';
import './editor.css';

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Find the board this address is about: one from a link, one kept here, or a template to begin with. */
function useBoard(id: string | null): Board | null {
  const board = useEditor((s) => s.board);
  useEffect(() => {
    let live = true;
    void (async () => {
      const shared = /^#b=(.+)$/.exec(window.location.hash)?.[1];
      if (shared) {
        const made = await decode(shared);
        if (!live) return;
        window.history.replaceState(null, '', '/board');
        if (made) { start(made, { kept: true, replace: true }); return say('This is your own copy. Change anything you like.'); }
        say('That link is broken, so here is a board to start with.');
      }
      if (await reopen(id)) return;
      if (!live) return;
      if (id) say('That board is not on this device, so here is a fresh one.');
      start(fromTemplate(templateById('everything')), { replace: true });
    })();
    return () => { live = false; };
  }, [id]);
  return board && (!id || board.id === id) ? board : null;
}

function Ghost({ board }: { board: Board }) {
  const { item, x, y, over } = useCarry();
  if (!item) return null;
  const { w, h } = looseBox(board, item), k = Math.min(1, 150 / w, 190 / h), piece = withItem({ ...board, snap: false, pieces: [] }, item, { x: 0, y: 0 }, 'ghost').pieces[0]!;
  return <div className={`ghost${over ? ' is-over' : ''}`} aria-hidden="true" style={{ width: w * k, height: h * k, translate: `${x - (w * k) / 2}px ${y - (h * k) / 2}px` }}><Art piece={piece} small /></div>;
}

const PRINTS: [PrintKind, string, string][] = [['board', 'The finished board', 'One page, ready for the wall'], ['cuttings', 'Pictures to cut out', 'Every piece on its own, with a line to cut'], ['empty', 'An empty sheet', 'Outlines to fill with real cuttings']];

const NARROW = '(max-width: 860px) and (orientation: portrait)';

/** Runs a slow job once at a time and says so on the button. */
function useBusy(): [boolean, (job: () => Promise<void>) => void] {
  const [busy, setBusy] = useState(false);
  return [busy, (job) => { if (busy) return; setBusy(true); void new Promise(requestAnimationFrame).then(job).finally(() => setBusy(false)); }];
}

export function Editor({ id }: { id: string | null }) {
  const board = useBoard(id), [tab, setTab] = useState<Tab>(() => (new URLSearchParams(window.location.search).get('tab') as Tab) || 'pictures'), [open, setOpen] = useState(true);
  const selected = useEditor((s) => s.selected), past = useEditor((s) => s.past.length), future = useEditor((s) => s.future.length), saving = useEditor((s) => s.saving), [busy, run] = useBusy();
  useEffect(() => { document.title = board ? `${board.name} · Manifest 2027` : 'Manifest 2027'; }, [board?.name]);
  useEffect(holdStill, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (typing(e.target) || e.defaultPrevented) return;
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), s = useEditor.getState();
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (mod && k === 'y') { e.preventDefault(); redo(); }
      else if (mod && k === 'd' && s.selected) { e.preventDefault(); copyPiece(s.selected); }
      else if (e.key === 'Escape') select(null);
    };
    const paste = (e: ClipboardEvent) => { if (!typing(e.target) && e.clipboardData?.files.length) { e.preventDefault(); void addFiles(e.clipboardData.files); } };
    const stray = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    window.addEventListener('keydown', key);
    window.addEventListener('paste', paste);
    window.addEventListener('dragover', stray);
    window.addEventListener('drop', stray);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('paste', paste); window.removeEventListener('dragover', stray); window.removeEventListener('drop', stray); };
  }, []);

  if (!board) return <div className="ed ed-wait"><h1 className="vh">Board editor</h1><p role="status">Finding your board…</p></div>;
  const piece = board.pieces.find((p) => p.id === selected), paper = board.format === 'paper';
  // On a phone the tray takes a third of the screen. Tapping its tab again folds it away.
  const pickTab = (key: Tab) => { setOpen(key !== tab || !open || !window.matchMedia(NARROW).matches); setTab(key); };
  return (
    <div className={`ed${open ? '' : ' is-folded'}`}>
      <header className="ed-top">
        <Wordmark />
        <h1 className="vh">Board editor</h1>
        <input className="ed-name" aria-label="Board name" maxLength={60} value={board.name} onChange={(e) => commit({ ...board, name: e.target.value }, { merge: 'name' })} onBlur={() => !board.name.trim() && commit({ ...board, name: 'My 2027' }, { merge: 'name' })} />
        <div className="ed-steps">
          <button type="button" className="round" aria-label="Undo" title="Undo" aria-disabled={!past} onClick={undo}><Icon name="undo" size={24} /></button>
          <button type="button" className="round" aria-label="Redo" title="Redo" aria-disabled={!future} onClick={redo}><Icon name="redo" size={24} /></button>
        </div>
        <span className="ed-saved">{saving === 'off' ? 'Not saved: this browser will not store boards' : saving === 'saving' ? 'Saving…' : 'Saved on this device'}</span>
        <Menu name="Share" className="ghost-button">
          {(close) => {
            const then = (job: () => Promise<void>) => () => { close(); run(job); };
            return (
              <>
                <button type="button" onClick={then(() => share(board, 'story'))}><strong>Post to your story</strong>1080 × 1920, re-arranged to fit</button>
                <button type="button" onClick={then(() => share(board, 'pin'))}><strong>Pin it</strong>1000 × 1500, re-arranged to fit</button>
                <button type="button" onClick={then(() => copyPicture(board))}><strong>Copy the picture</strong>To paste into a message</button>
                <button type="button" onClick={then(() => copyLink(board))}><strong>Copy a link</strong>They get their own copy to change</button>
              </>
            );
          }}
        </Menu>
        {paper ? (
          <Menu className="solid" name={busy ? 'Making it…' : <><span className="wide-only">{FORMATS.paper.save}</span><span className="narrow-only">Print</span></>}>
            {(close) => <>{PRINTS.map(([kind, name, about]) => <button key={kind} type="button" onClick={() => { close(); run(() => print(board, board.sheet, kind)); }}><strong>{name}</strong>{about}</button>)}<p>A PDF at exact {SHEETS[board.sheet].name} size, {SHEETS[board.sheet].dim}</p></>}
          </Menu>
        ) : (
          <button type="button" className="solid" aria-busy={busy} onClick={() => run(() => download(board))}>{busy ? 'Making it…' : <><span className="wide-only">{FORMATS[board.format].save}</span><span className="narrow-only">Save</span></>}</button>
        )}
      </header>

      <nav className="ed-rail" aria-label="Tools">
        {TABS.map(([key, name, icon]) => <button key={key} type="button" aria-pressed={tab === key && open} aria-controls="tray" onClick={() => pickTab(key)}><Icon name={icon} size={24} /><span>{name}</span></button>)}
      </nav>
      <Tray tab={tab} board={board} />

      <main className="ed-stage">
        <div className="ed-tools"><Toolbar board={board} piece={piece} /></div>
        <Stage />
        <div className="ed-strip">
          <div className="pills" role="group" aria-label="Board size">
            {FORMAT_IDS.map((f) => <button key={f} type="button" className="chip" aria-pressed={board.format === f} onClick={() => changeSize({ format: f })}>{FORMATS[f].name}</button>)}
          </div>
          {paper && <div className="pills" role="group" aria-label="Paper size">{SHEET_IDS.map((s) => <button key={s} type="button" className="chip" aria-pressed={board.sheet === s} onClick={() => changeSize({ sheet: s })}>{SHEETS[s].name}</button>)}</div>}
          <div className="pills">
            <button type="button" className="chip" aria-pressed={board.snap} onClick={() => commit(setSnap(board, !board.snap))}><Icon name="snap" />Snap to grid</button>
            {board.snap && <button type="button" className="chip" aria-pressed={board.gaps} onClick={() => commit(setGaps(board, !board.gaps))}><Icon name="gaps" />Gaps</button>}
          </div>
          <span className="ed-dim">{dimOf(board)}</span>
        </div>
      </main>
      <Ghost board={board} />
    </div>
  );
}
