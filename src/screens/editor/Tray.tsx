import { useEffect, useMemo, useRef, useState } from 'react';
import { allowanceNote, moreNote, SAMPLES } from '../../ask/client';
import { findPictures, type Found } from '../../ask/commons';
import { LIMITS } from '../../ask/plan';
import { PAPERS, PATTERNS } from '../../data/papers';
import { KINDS, searchPhotos, type PhotoKind } from '../../data/photos';
import { fromTemplate, LAYOUT_NAMES, TEMPLATES } from '../../data/templates';
import { blank, setGaps } from '../../engine/ops';
import type { Board, Lettering } from '../../engine/types';
import { CARDS } from '../../paint/cards';
import { addFromWeb, forgetUploads, libraryUrl, listUploads, type Upload } from '../../paint/images';
import type { Ctx } from '../../paint/ink';
import { measure, paintText, STYLES } from '../../paint/lettering';
import { paintTape, TAPE_ASPECT, TAPES } from '../../paint/tapes';
import { link } from '../../router';
import { askFor, commit, loadTemplate, say, setSentence, swapBoard, useEditor } from '../../store/editor';
import { picturesInUse } from '../../store/shelf';
import { Ink } from '../../ui/Art';
import { BoardPicture } from '../../ui/BoardPicture';
import { Icon, type IconName } from '../../ui/Icon';
import { trayProps } from './carry';
import { add, addFiles } from './pieces';

export type Tab = 'pictures' | 'words' | 'paper' | 'templates' | 'ask';
export const TABS: [Tab, string, IconName][] = [['pictures', 'Pictures', 'pictures'], ['words', 'Words', 'words'], ['paper', 'Paper', 'paper'], ['templates', 'Templates', 'templates'], ['ask', 'Ask AI', 'ask']];

function Yours() {
  const [uploads, setUploads] = useState<Upload[]>([]), [tidying, setTidying] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () => void listUploads().then((all) => live && setUploads(all));
    load();
    window.addEventListener('uploads', load);
    return () => { live = false; window.removeEventListener('uploads', load); };
  }, []);
  if (!uploads.length) return null;
  const forget = async (u: Upload) => {
    const open = useEditor.getState(), uses = (b: Board | null) => !!b?.pieces.some((p) => p.kind === 'photo' && p.src === u.src);
    if (uses(open.board) || (await picturesInUse()).has(u.src)) return say('That picture is on one of your boards. Take it off the board first.');
    // Off the board, but Undo or Redo could still put it back, and it would come back blank.
    const back = open.past.some(uses) ? 'Undo' : open.future.some(uses) ? 'Redo' : '';
    if (back) return say(`${back} could still bring that picture back. Reload the page, then remove it.`);
    await forgetUploads([u.src]);
    setUploads((all) => all.filter((x) => x.src !== u.src));
  };
  return (
    <>
      <div className="tray-row"><h3>Yours</h3><button type="button" className="text-button" aria-pressed={tidying} onClick={() => setTidying(!tidying)}>{tidying ? 'Done' : 'Tidy up'}</button></div>
      <div className="wall">
        {uploads.map((u, i) => (
          <div key={u.src} className="wall-item">
            <button type="button" className="tile" aria-label={u.from ? `Add ${u.from.title}, from Wikimedia Commons` : `Add your picture ${i + 1}`} title={u.from ? `${u.from.title}. Wikimedia Commons, ${u.from.licence === 'cc0' ? 'CC0' : 'public domain'}` : undefined} {...trayProps({ kind: 'photo', src: u.src, a: u.a })}><img src={u.url} alt="" draggable={false} style={{ aspectRatio: 1 / u.a }} /></button>
            {tidying && <button type="button" className="wall-remove" aria-label={u.from ? `Remove ${u.from.title} from this device` : `Remove your picture ${i + 1} from this device`} onClick={() => void forget(u)}><Icon name="close" size={16} /></button>}
          </div>
        ))}
      </div>
    </>
  );
}

const settle = <T,>(value: T, wait: number): T => {
  const [held, setHeld] = useState(value);
  useEffect(() => { const t = setTimeout(() => setHeld(value), wait); return () => clearTimeout(t); }, [value, wait]);
  return held;
};

/** What the library lacks, from Wikimedia Commons: free photos only, found as the person types. */
function FromCommons({ text }: { text: string }) {
  const query = settle(text.trim(), 650), [result, setResult] = useState<{ query: string; found: Found[] | null; failed?: boolean }>({ query: '', found: null }), [taking, setTaking] = useState('');
  useEffect(() => {
    if (query.length < 3) return;
    const stop = new AbortController();
    setResult({ query, found: null });
    findPictures(query, stop.signal).then((found) => setResult({ query, found }), () => { if (!stop.signal.aborted) setResult({ query, found: [], failed: true }); });
    return () => stop.abort();
  }, [query]);
  if (text.trim().length < 3) return null;
  const take = async (f: Found) => {
    setTaking(f.page);
    try {
      const kept = await addFromWeb(f.url, { page: f.page, title: f.title, licence: f.licence, by: f.by });
      add({ kind: 'photo', src: kept.src, a: kept.a });
    } catch {
      say('That picture could not be fetched. Try another one.');
    } finally {
      setTaking('');
    }
  };
  const found = result.query === query ? result.found : null;
  return (
    <section className="commons" aria-label="From Wikimedia Commons">
      <h3>From Wikimedia Commons</h3>
      <p className="hint">Free photos, CC0 or public domain, so no credit is needed. Tap one to add it.</p>
      {!found ? <p role="status" className="hint">Looking for “{text.trim()}”…</p>
        : result.failed ? <p role="status" className="hint">Wikimedia Commons can’t be reached right now. Try again in a moment.</p>
        : !found.length ? <p role="status" className="hint">No free photos of “{query}” there. Try fewer or other words.</p>
        : (
          <div className="wall">
            {found.slice(0, 12).map((f) => (
              <div key={f.page} className="wall-item">
                <button type="button" className="tile tile-web" aria-label={`Add ${f.title}, from Wikimedia Commons`} title={f.title} aria-busy={taking === f.page} disabled={!!taking} onClick={() => void take(f)}>
                  <img src={f.thumb} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer" style={{ aspectRatio: 1 / f.a }} />
                </button>
              </div>
            ))}
          </div>
        )}
    </section>
  );
}

function Pictures() {
  const [text, setText] = useState(''), [kind, setKind] = useState<PhotoKind | 'all'>('all'), [over, setOver] = useState(false), found = useMemo(() => searchPhotos(text, kind), [text, kind]);
  return (
    <>
      <h2>Pictures</h2>
      <label className={`drop${over ? ' is-over' : ''}`}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void addFiles(e.dataTransfer.files); }}>
        <Icon name="plus" size={26} />
        <span><strong>Add your own pictures</strong>Drop them here, paste, or tap to choose. They stay on this device.</span>
        <input className="vh" type="file" accept="image/*" multiple onChange={(e) => { void addFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </label>
      <Yours />
      <h3>Library</h3>
      <input type="search" className="field field-round" aria-label="Search the library" placeholder="Try coffee, beach, dog" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="chips kinds" role="group" aria-label="Kind of picture">
        {KINDS.map(([id, name]) => <button key={id} type="button" className="chip" aria-pressed={kind === id} onClick={() => setKind(id)}>{name}</button>)}
      </div>
      <div className="wall">
        {found.map((p) => (
          <div key={p.id} className="wall-item">
            <button type="button" className="tile" aria-label={`Add ${p.name}`} title={p.name} {...trayProps({ kind: 'photo', src: p.id, a: p.a })}>
              <img src={libraryUrl(p.id, true)!} alt="" loading="lazy" draggable={false} style={{ aspectRatio: 1 / p.a, background: p.tint }} />
            </button>
          </div>
        ))}
      </div>
      {!found.length && <p role="status">{text.trim().length >= 3 ? 'Nothing in the library matches that, so here is what Wikimedia Commons has.' : 'Nothing matches that yet. Try “coffee” or “mountains”.'}</p>}
      <FromCommons text={text} />
    </>
  );
}

const LETTERINGS = Object.keys(STYLES) as Lettering[];

function Words() {
  const [text, setText] = useState(''), [style, setStyle] = useState<Lettering>('serif'), said = text.trim() || 'this is my year', m = measure(said, style);
  const paint = useMemo(() => (ctx: Ctx, w: number) => paintText(ctx, said, style, w), [said, style]);
  return (
    <>
      <h2>Words</h2>
      <form onSubmit={(e) => { e.preventDefault(); add({ kind: 'text', text: said, style }); setText(''); }}>
        <label htmlFor="own-words" className="tray-label">Write your own</label>
        <textarea id="own-words" className="field" rows={2} maxLength={120} placeholder="this is my year" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} />
        <div className="letterings" role="group" aria-label="Lettering">
          {LETTERINGS.map((id) => <button key={id} type="button" className={`lettering lettering-${id}`} aria-pressed={style === id} onClick={() => setStyle(id)}>{STYLES[id].name}</button>)}
        </div>
        <button type="button" className="tile own-preview" aria-label={`Add “${said}” to the board`} {...trayProps({ kind: 'text', text: said, style })}>
          <span style={{ width: `min(100%, ${130 * (m.w / m.h)}px)`, aspectRatio: m.w / m.h }}><Ink a={m.h / m.w} paint={paint} bleed={0.04} /></span>
        </button>
        <button type="submit" className="solid wide">Add to board</button>
      </form>
      <h3>Ready-made cards</h3>
      <div className="cards">
        {CARDS.map((c) => (
          <button key={c.id} type="button" className="tile card-tile" aria-label={`Add card: ${c.name}`} {...trayProps({ kind: 'card', card: c.id })}>
            <span className={c.id === 'letters' ? undefined : 'card-face'} style={{ width: `min(100%, ${100 / c.a}px)`, aspectRatio: 1 / c.a }}><Ink a={c.a} paint={cardPainters.get(c.id)!} /></span>
          </button>
        ))}
      </div>
    </>
  );
}
const cardPainters = new Map(CARDS.map((c) => [c.id, (ctx: Ctx, w: number) => { ctx.save(); ctx.scale(w / 100, w / 100); c.paint(ctx, 100 * c.a); ctx.restore(); }]));
const tapePainters = new Map(TAPES.map((t) => [t.id, (ctx: Ctx, w: number) => paintTape(ctx, t.id, w)]));

function Paper({ board }: { board: Board }) {
  const set = (change: Partial<Board>, merge = '') => commit({ ...useEditor.getState().board!, ...change }, { merge });
  return (
    <>
      <h2>Paper</h2>
      <label className="tray-label narrow-only" htmlFor="name-here">Board name</label>
      <input id="name-here" className="field narrow-only" maxLength={60} value={board.name} onChange={(e) => set({ name: e.target.value }, 'name')} onBlur={() => !board.name.trim() && set({ name: 'My 2027' }, 'name')} />
      <h3>Colour</h3>
      <div className="swatches" role="group" aria-label="Paper colour">
        {PAPERS.map(([hex, name]) => <button key={hex} type="button" className="swatch" aria-label={name} title={name} aria-pressed={board.paper === hex} style={{ background: hex }} onClick={() => set({ paper: hex })} />)}
      </div>
      <label className="any-colour"><input type="color" value={board.paper} onChange={(e) => set({ paper: e.target.value }, 'paper')} />Any other colour</label>
      <h3>Pattern</h3>
      <div className="chips chips-wrap" role="group" aria-label="Paper pattern">
        {PATTERNS.map(([id, name]) => <button key={id} type="button" className="chip" aria-pressed={board.pattern === id} onClick={() => set({ pattern: id })}>{name}</button>)}
      </div>
      {board.snap && !board.gaps && board.pieces.some((p) => p.kind === 'photo') && (
        <p className="hint">Your pictures cover the paper. <button type="button" className="text-button" onClick={() => commit(setGaps(useEditor.getState().board!, true))}>Turn on Gaps</button> to let it show.</p>
      )}
      <h3>Tape</h3>
      <div className="tapes">
        {TAPES.map((t) => <button key={t.id} type="button" className="tile tape-tile" aria-label={`Add ${t.name}`} title={t.name} {...trayProps({ kind: 'tape', tape: t.id })}><span style={{ width: '100%', aspectRatio: 1 / TAPE_ASPECT }}><Ink a={TAPE_ASPECT} paint={tapePainters.get(t.id)!} /></span></button>)}
      </div>
    </>
  );
}

const small = TEMPLATES.map((t) => ({ t, board: fromTemplate(t, { format: 'pin', sheet: 'a4' }) }));

function Templates() {
  return (
    <>
      <h2>Templates</h2>
      <p>A template replaces what’s on your board. Undo brings it back. <a {...link('/templates')}>See them all</a></p>
      <div className="pair">
        <button type="button" className="tile pick" onClick={() => swapBoard((size) => blank(size))}><span className="pick-blank" />Blank board</button>
        {small.map(({ t, board }) => (
          <button key={t.id} type="button" className="tile pick" onClick={() => loadTemplate(t)}><BoardPicture board={board} label="" />{t.name}<small>{LAYOUT_NAMES[t.layout]}</small></button>
        ))}
      </div>
    </>
  );
}

function Ask() {
  const sentence = useEditor((s) => s.sentence), asking = useEditor((s) => s.asking), progress = useEditor((s) => s.progress), by = useEditor((s) => s.lastAnswer), allowance = useEditor((s) => s.allowance), box = useRef<HTMLTextAreaElement>(null);
  return (
    <>
      <h2>Ask AI</h2>
      <p>Say how you want the year to feel, or list your wishes, one per line. It builds a whole board, and you can still move every piece. Missing a picture? Ask for it: “add a photo of Mount Fuji”.</p>
      <form onSubmit={(e) => { e.preventDefault(); if (sentence.trim()) void askFor(sentence); else box.current?.focus(); }}>
        <label htmlFor="own-year" className="tray-label">What do you want 2027 to look like?</label>
        <textarea ref={box} id="own-year" className="field" rows={6} maxLength={LIMITS.sentence} placeholder={'Visit Mount Fuji\nStart swimming\nCoffee with my friends'} value={sentence} onChange={(e) => setSentence(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} />
        <button type="submit" className="solid wide" disabled={asking}>{asking ? 'Working on it…' : 'Make my board'}</button>
      </form>
      <p className="hint" role="status">{asking && progress ? progress : by === 'claude' ? `Claude planned this board from your words. ${allowanceNote({ by, ...allowance })} Undo brings back the one before.`.replace('  ', ' ') : by === 'matcher' ? (allowance ? <>{allowanceNote({ by, ...allowance })}{allowance.until && allowance.more ? <> {moreNote} <a href={allowance.more} target="_blank" rel="noopener">Ask for more boards</a></> : null}</> : 'This one was put together in your browser, by matching your words to the library.') : by === 'picture' ? 'Added to your board. Undo takes it off again.' : 'A new board replaces what’s on yours, and Undo brings it back. Asking for a picture only adds it.'}</p>
      <h3>Or borrow one of these</h3>
      <div className="samples">{SAMPLES.map((s) => <button key={s} type="button" className="text-button" disabled={asking} onClick={() => { setSentence(s); void askFor(s); }}>{s}</button>)}</div>
      <p className="hint">Your words go to Claude to plan the board, and what the library lacks is looked up on Wikimedia Commons. Your own pictures and boards are never sent.</p>
    </>
  );
}

export function Tray({ tab, board }: { tab: Tab; board: Board }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.scrollTo(0, 0); }, [tab]);
  return (
    <aside ref={ref} className="ed-tray" aria-label="Things to add" id="tray">
      {tab === 'pictures' ? <Pictures /> : tab === 'words' ? <Words /> : tab === 'paper' ? <Paper board={board} /> : tab === 'templates' ? <Templates /> : <Ask />}
    </aside>
  );
}
