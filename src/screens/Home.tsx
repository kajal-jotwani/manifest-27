import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SAMPLES } from '../ask/client';
import { match } from '../ask/match';
import { LIMITS } from '../ask/plan';
import { FAQ } from '../data/faq';
import { fromTemplate, LAYOUT_NAMES, templateById, TEMPLATES, type Template } from '../data/templates';
import { photoById } from '../data/photos';
import { FORMATS, SHEET_IDS, SHEETS } from '../engine/formats';
import { frameAspect } from '../engine/frame';
import { clamp } from '../engine/math';
import type { Edge, FormatId, Piece, SheetId } from '../engine/types';
import { cardById } from '../paint/cards';
import { measure, YEAR } from '../paint/lettering';
import { TAPE_ASPECT } from '../paint/tapes';
import { calm, link } from '../router';
import { planned, setSentence, start, startFromSentence, useEditor } from '../store/editor';
import { Art, Ink } from '../ui/Art';
import { BoardPicture } from '../ui/BoardPicture';
import { tornEdge, TornEdge } from '../ui/TornEdge';
import { Wordmark, yearPainters } from '../ui/Wordmark';
import { BOARDS, openTemplate } from './Templates';
import './home.css';

const EDGE = {
  white: tornEdge('#f7f9f6', '#ffffff', 3), pink: tornEdge('#ffb3d1', '#ffe1ec', 8), back: tornEdge('#f7f9f6', '#ffffff', 21), down: tornEdge('#f7f9f6', '#ffffff', 34, 'top'),
};
const PICKS = ['everything', 'passport', 'slow', 'busy'], WALL = ['everything', 'busy', 'passport', 'wild', 'slow', 'nights', 'away', 'mornings'];

/* ---------- the board in the hero ---------- */

const HW = 1000, HH = 720;
type Bit = Piece | { kind: 'digit'; id: string; n: number; x: number; y: number; w: number; h: number; r: number };
const SLOTS: [x: number, y: number, w: number, r: number, edge: Edge][] = [
  [16, 26, 27, -5, 'print'], [42, 20, 23, 3, 'torn'], [69, 24, 27, -2, 'print'], [90, 30, 20, 6, 'polaroid'], [12, 74, 23, 4, 'polaroid'], [36, 78, 26, -3, 'print'], [63, 77, 25, 4, 'torn'], [88, 76, 23, -4, 'print'],
];

function scrapbook(t: Template): Bit[] {
  const photos: Bit[] = SLOTS.flatMap(([x, y, share, r, edge], i) => {
    const photo = photoById(t.photos[i] ?? ''), a = clamp(photo?.a ?? 1, 0.62, 1.4);
    if (!photo) return [];
    const w = share * 10 * Math.min(1.12, Math.sqrt(0.95 / a) * 1.02);
    return [{ kind: 'photo', id: `p${i}`, src: photo.id, a: photo.a, edge, x: x * 10, y: y * 7.2, w, h: w * frameAspect(a, edge), r }];
  });
  const cards: Bit[] = t.cards.filter(([id]) => id !== 'year').slice(0, 2).map(([card], i) => {
    const a = cardById(card).a, w = Math.min(250, 150 / Math.sqrt(a)), [x, y, r] = [[232, 372, -4], [800, 356, 3]][i]!;
    return { kind: 'card', id: `c${i}`, card, x: x!, y: y!, w, h: w * a, r: r! };
  });
  const tape = (id: string, kind: string, x: number, y: number, r: number): Bit => ({ kind: 'tape', id, tape: kind, x, y, w: 124, h: 124 * TAPE_ASPECT, r });
  const said = 'this is my year', m = measure(said, 'italic');
  return [
    ...photos, ...cards, tape('t0', 'gingham', 418, 34, -5), tape('t1', 'stripe', 640, 452, 38),
    { kind: 'text', id: 'w0', text: said, style: 'italic', x: 516, y: 462, w: 232, h: (232 * m.h) / m.w, r: -2 },
    ...YEAR.map(({ tilt }, n): Bit => ({ kind: 'digit', id: `d${n}`, n, x: 378 + n * 86, y: 356 + (n % 2) * 8, w: 92, h: 110, r: tilt })),
  ];
}

const label = (b: Bit): string => (b.kind === 'digit' ? YEAR[b.n]!.ch : b.kind === 'photo' ? (photoById(b.src)?.name ?? 'picture') : b.kind === 'card' ? cardById(b.card).name : b.kind === 'text' ? b.text : 'tape');

function Scrapbook({ template }: { template: Template }) {
  const fresh = useMemo(() => scrapbook(template), [template]), [bits, setBits] = useState(fresh), box = useRef<HTMLDivElement>(null), moved = bits !== fresh;
  useEffect(() => setBits(fresh), [fresh]);
  const move = (id: string, x: number, y: number) => setBits((all) => all.map((b) => (b.id === id ? { ...b, x: clamp(x, 0, HW), y: clamp(y, 0, HH) } : b)));
  const grab = (e: React.PointerEvent<HTMLButtonElement>, b: Bit) => {
    if (e.button || !e.isPrimary) return;
    const target = e.currentTarget, k = HW / box.current!.clientWidth, sx = e.clientX, sy = e.clientY, id = e.pointerId;
    let up = false;
    const on = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      if (!up && Math.hypot(m.clientX - sx, m.clientY - sy) < 3) return;
      // Whatever is picked up goes on top of the pile.
      if (!up) { up = true; setBits((all) => [...all.filter((x) => x.id !== b.id), all.find((x) => x.id === b.id)!]); }
      move(b.id, b.x + (m.clientX - sx) * k, b.y + (m.clientY - sy) * k);
    };
    const off = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      window.removeEventListener('pointermove', on);
      window.removeEventListener('pointerup', off);
      window.removeEventListener('pointercancel', off);
      target.classList.remove('is-held');
    };
    target.classList.add('is-held');
    window.addEventListener('pointermove', on);
    window.addEventListener('pointerup', off);
    window.addEventListener('pointercancel', off);
  };
  const key = (e: React.KeyboardEvent, b: Bit) => {
    const by = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] }[e.key];
    if (by) { e.preventDefault(); move(b.id, b.x + by[0]!, b.y + by[1]!); }
  };
  // Painted in a fixed order, stacked with z-index, so picking one up does not lose the pointer or the focus.
  const depth = new Map(bits.map((b, i) => [b.id, i])), ordered = [...bits].sort((a, b) => a.id.localeCompare(b.id));
  return (
    <div className="hero-side">
      <div className="hero-sheet">
        <div ref={box} className="hero-board" role="group" aria-label={`A board you can play with: ${template.name}`} style={{ background: template.paper }}>
          {ordered.map((b) => (
            <button key={`${template.id}-${b.id}`} type="button" className={`bit bit-${b.kind}`} aria-label={`Move ${label(b)}`} onPointerDown={(e) => grab(e, b)} onKeyDown={(e) => key(e, b)}
              style={{ left: `${((b.x - b.w / 2) / HW) * 100}%`, top: `${((b.y - b.h / 2) / HH) * 100}%`, width: `${(b.w / HW) * 100}%`, height: `${(b.h / HH) * 100}%`, rotate: `${b.r}deg`, zIndex: depth.get(b.id), '--i': fresh.findIndex((f) => f.id === b.id) } as CSSProperties}>
              {b.kind === 'digit' ? <Ink a={1.2} paint={yearPainters[b.n]!} bleed={0.06} /> : <Art piece={b} />}
            </button>
          ))}
        </div>
        <span className="corner corner-left"><Art piece={{ kind: 'tape', id: 'l', tape: 'clear', x: 0, y: 0, w: 100, h: 26, r: 0 }} /></span>
        <span className="corner corner-right"><Art piece={{ kind: 'tape', id: 'r', tape: 'clear', x: 0, y: 0, w: 100, h: 26, r: 0 }} /></span>
      </div>
      <p className="hero-note"><span>Go on, drag something. Nothing is glued down.</span>{moved && <button type="button" className="text-button" onClick={() => setBits(fresh)}>Put it all back</button>}</p>
    </div>
  );
}

/* ---------- the page ---------- */

const later = <T,>(value: T, wait: number): T => {
  const [held, setHeld] = useState(value);
  useEffect(() => { const t = setTimeout(() => setHeld(value), wait); return () => clearTimeout(t); }, [value, wait]);
  return held;
};
const PIN = { format: 'pin', sheet: 'a4' } as const;

function AskBox() {
  const sentence = useEditor((s) => s.sentence), settled = later(sentence, 220), box = useRef<HTMLTextAreaElement>(null);
  const plan = useMemo(() => match(settled.trim() || SAMPLES[0]!), [settled]), board = useMemo(() => planned(plan, PIN), [plan]);
  return (
    <section id="ask" className="ask">
      <div className="wrap ask-row">
        <form className="ask-form" onSubmit={(e) => { e.preventDefault(); if (sentence.trim()) startFromSentence(sentence.trim()); else box.current?.focus(); }}>
          <h2>No idea yet? Start with one sentence.</h2>
          <p>Tell the AI how you want the year to feel. It cuts, arranges and sticks a whole board for you, and you can still move every piece.</p>
          <label htmlFor="year">What do you want 2027 to look like?</label>
          <textarea ref={box} id="year" rows={3} maxLength={LIMITS.sentence} placeholder={SAMPLES[0]} value={sentence} onChange={(e) => setSentence(e.target.value)} />
          <button type="submit" className="cut cut-ink">Make my board</button>
          <p className="ask-note">Your words go to Claude to plan the board, and what the library lacks is looked up on Wikimedia Commons. Your pictures and boards are never sent.</p>
          <div className="ask-samples"><strong>Or borrow one of these</strong>{SAMPLES.map((s) => <button key={s} type="button" className="text-button" onClick={() => { setSentence(s); box.current?.focus(); }}>{s}</button>)}</div>
        </form>
        <div className="ask-side">
          <div className="ask-sheet"><BoardPicture board={board} label={`A preview of your board: ${plan.name}`} /><span className="ask-tape"><Art piece={{ kind: 'tape', id: 'a', tape: 'stripe', x: 0, y: 0, w: 100, h: 26, r: 0 }} /></span></div>
          <p aria-live="polite">You’d start from <strong>{plan.name}</strong>. Don’t like a picture it picked? Open the board and swap it for yours.</p>
        </div>
      </div>
      <TornEdge look={EDGE.back} />
    </section>
  );
}

const PLACES: [Exclude<FormatId, 'paper'>, string][] = [['laptop', 'Make a wallpaper'], ['phone', 'Make a wallpaper'], ['story', 'Make a story'], ['pin', 'Make a pin']];

function Sizes({ template }: { template: Template }) {
  const boards = useMemo(() => new Map(PLACES.map(([f]) => [f, fromTemplate(template, { format: f, sheet: 'a4' })])), [template]);
  return (
    <section id="sizes" className="sizes">
      <div className="wrap">
        <h2>See it every time you unlock.</h2>
        <p>Make the board once. It rearranges to fit your phone, your laptop, your story and your pins, so nothing important gets cropped.</p>
        <div className="devices">
          {PLACES.map(([f, action]) => (
            <div key={f} className={`device device-${f}`}>
              <div className="device-body">
                <BoardPicture board={boards.get(f)!} label={`${template.name}, arranged for ${FORMATS[f].name.toLowerCase()}`} />
                {f === 'phone' && <span className="clock" aria-hidden="true"><small>Friday 1 January</small>9:41</span>}
              </div>
              <div className="device-foot"><span><strong>{FORMATS[f].name}</strong>{FORMATS[f].px.join(' × ')}</span><button type="button" className="outline" aria-label={`${action} for ${FORMATS[f].name.toLowerCase()}`} onClick={(e) => start(fromTemplate(template, { format: f, sheet: 'a4' }), { from: e.currentTarget.closest('.device')!.querySelector('canvas') })}>{action}</button></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const SCRAPS: [card: string | null, photo: number, x: number, y: number, w: number, r: number][] = [[null, 1, 62, 22, 21, 7], ['slow', 0, 85, 20, 20, -6], [null, 4, 84, 52, 22, -4], ['goal', 0, 58, 55, 18, -8], [null, 6, 63, 82, 23, 4], ['sun', 0, 88, 82, 15, 9]];

function Print({ template }: { template: Template }) {
  const [sheet, setSheet] = useState<SheetId>('a4'), board = useMemo(() => fromTemplate(template, { format: 'paper', sheet }), [template, sheet]);
  const scraps = SCRAPS.flatMap(([card, n, x, y, w, r], i): Piece[] => {
    const at = { id: `scrap${i}`, x: 0, y: 0, r };
    if (card) return [{ ...at, kind: 'card', card, w: w * 10, h: w * 10 * cardById(card).a, x, y }];
    const photo = photoById(template.photos[n] ?? '');
    return photo ? [{ ...at, kind: 'photo', src: photo.id, a: photo.a, edge: 'print', w: w * 10, h: w * 10 * frameAspect(clamp(photo.a, 0.7, 1.3), 'print'), x, y }] : [];
  });
  return (
    <section id="print" className="print on-mat">
      <TornEdge look={EDGE.down} side="top" />
      <div className="wrap print-row">
        <div className="print-words">
          <h2>Or do it with real scissors.</h2>
          <p>Print your finished board at exact paper size, or start from an empty sheet. Fill it with your own cuttings, photograph it, and pin that instead.</p>
          <div className="print-sizes" role="group" aria-label="Paper size">{SHEET_IDS.map((s) => <button key={s} type="button" aria-pressed={sheet === s} onClick={() => setSheet(s)}>{SHEETS[s].name}</button>)}</div>
          <div className="print-go"><button type="button" className="cut" onClick={() => start(board)}>Open {sheet === 'letter' ? 'a Letter' : `an ${SHEETS[sheet].name}`} board</button><span>{SHEETS[sheet].dim}</span></div>
        </div>
        <div className="print-mat">
          <div className="print-target" style={{ aspectRatio: SHEETS[sheet].mm.join(' / ') }}><span>{SHEETS[sheet].name}</span></div>
          <div className="print-poster"><BoardPicture board={board} label="The finished board, printed on paper" /></div>
          {scraps.map((p) => <span key={p.id} className={`scrap scrap-${p.kind}`} style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${p.w / 10}%`, aspectRatio: p.w / p.h, rotate: `${p.r}deg` }}><Art piece={p} small /></span>)}
        </div>
      </div>
      <section className="wrap faq" aria-labelledby="faq">
        <h2 id="faq">Questions people ask</h2>
        <div className="faq-list">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
      <footer className="wrap foot">
        <strong>Manifest 2027</strong>
        <span>Photos are public domain (CC0), from Wikimedia Commons. <a href="https://github.com/kajal-jotwani/manifest-27/blob/main/CREDITS.md">See who took them</a></span>
        <a href="#top">Back up to the board</a>
      </footer>
    </section>
  );
}

export function Home() {
  const [pick, setPick] = useState('everything'), template = templateById(pick);
  useEffect(() => { document.title = 'Manifest 2027: make a free vision board for 2027'; }, []);
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' });
  }, []);
  return (
    <div className="home" id="top">
      <div className="hero on-mat">
        <header className="wrap home-top">
          <Wordmark current />
          <nav aria-label="Main"><a {...link('/templates')}>Templates</a><a href="#ask">Ask the AI</a><a href="#sizes">Wallpapers</a><a href="#print">Print</a><a className="cut cut-small" {...link('/board')}>Open the editor</a></nav>
        </header>
        <main className="wrap hero-row">
          <div className="hero-words">
            <h1>Put your 2027 on the wall.</h1>
            <p>Pick a template, drag in your own pictures, and save it as a wallpaper, a story or a poster you can print.</p>
            <div className="picks" role="group" aria-label="Pick a template">
              {PICKS.map((id) => <button key={id} type="button" aria-pressed={pick === id} onClick={() => setPick(id)}><span><BoardPicture board={BOARDS.get(id)!} label="" eager /></span>{templateById(id).name}</button>)}
            </div>
            <div className="hero-go"><button type="button" className="cut" onClick={() => openTemplate(pick)}>Start with {template.name}</button><a href="#ask">or describe your year</a></div>
          </div>
          <Scrapbook template={template} />
        </main>
        <TornEdge look={EDGE.white} />
      </div>

      <section className="wrecks" aria-labelledby="wreck">
        <div className="wrap">
          <div className="wrecks-top"><div><h2 id="wreck">Pick one, then wreck it.</h2><p>Swap the pictures, peel off the words, change the paper. By the end it should look like your year and nobody else’s.</p></div><a className="outline" {...link('/templates')}>See all {TEMPLATES.length} templates</a></div>
          <div className="wrecks-wall">
            {WALL.map((id) => {
              const t = templateById(id);
              return <button key={id} type="button" onClick={(e) => openTemplate(id, e.currentTarget.querySelector('canvas'))}><BoardPicture board={BOARDS.get(id)!} label={t.alt} /><strong>{t.name}</strong><span>{LAYOUT_NAMES[t.layout]}, {t.photos.length} pictures</span></button>;
            })}
          </div>
        </div>
        <TornEdge look={EDGE.pink} />
      </section>
      <AskBox />
      <Sizes template={template} />
      <Print template={template} />
    </div>
  );
}
