import { useEffect, useState } from 'react';
import { fromTemplate, GOALS, LAYOUT_NAMES, searchTemplates, TEMPLATES, type Goal } from '../data/templates';
import { dimOf, FORMAT_IDS, FORMATS, ratioOf } from '../engine/formats';
import { blank } from '../engine/ops';
import type { LayoutId } from '../engine/types';
import { link } from '../router';
import { forget, reopen, say, start } from '../store/editor';
import { discard, fetchBoard, keep, useShelf, type Kept } from '../store/shelf';
import { BoardPicture } from '../ui/BoardPicture';
import { Icon } from '../ui/Icon';
import { Wordmark } from '../ui/Wordmark';
import { go } from '../router';
import './templates.css';

export const BOARDS = new Map(TEMPLATES.map((t) => [t.id, fromTemplate(t)]));
/** A template is only a recipe, so opening it makes a new board and leaves the example alone. */
export const openTemplate = (id: string, from?: HTMLElement | null) => start(fromTemplate(TEMPLATES.find((t) => t.id === id)!), { from });
const art = (e: React.MouseEvent) => e.currentTarget.querySelector<HTMLElement>('canvas');
const LAYOUTS: [LayoutId | 'any', string][] = [['any', 'Any layout'], ...(Object.entries(LAYOUT_NAMES) as [LayoutId, string][])];

const ago = (at: number): string => {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
  return days <= 0 ? 'Changed today' : days === 1 ? 'Changed yesterday' : `Changed ${new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
};

function Shelf({ kept }: { kept: Kept[] }) {
  const bin = async (k: Kept) => {
    const { board } = (await fetchBoard(k.board.id)) ?? k;
    await discard(board.id);
    forget(board.id);
    say(`${board.name} was deleted.`, { name: 'Undo', run: () => void keep(board, true).then(() => say(`${board.name} is back.`)) });
  };
  return (
    <section className="tp-shelf" aria-labelledby="yours">
      <h2 id="yours">Pick up where you left off.</h2>
      <ul>
        {kept.map((k) => (
          <li key={k.board.id}>
            <button type="button" className="tcard" onClick={(e) => { const from = art(e); void reopen(k.board.id).then((ok) => ok && go(`/board/${k.board.id}`, { from })); }}>
              <BoardPicture board={k.board} label={`Your board ${k.board.name}`} /><strong>{k.board.name}</strong><span>{ago(k.at)}</span>
            </button>
            <button type="button" className="round" aria-label={`Delete ${k.board.name}`} title="Delete" onClick={() => void bin(k)}><Icon name="bin" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Templates() {
  const [text, setText] = useState(''), [goal, setGoal] = useState<Goal | 'all'>('all'), [layout, setLayout] = useState<LayoutId | 'any'>('any'), found = searchTemplates(text, goal, layout), mine = useShelf().filter((k) => k.touched);
  useEffect(() => { document.title = 'Vision board templates for 2027 · Manifest 2027'; }, []);
  return (
    <div className="tp">
      <header className="tp-top">
        <Wordmark />
        <nav aria-label="Main"><a {...link('/')}>Home</a><a {...link('/templates')} aria-current="page">Templates</a><a href="#blank">Start blank</a><a className="solid" {...link('/board')}>Open the editor</a></nav>
      </header>
      <main>
        <section className="tp-intro">
          <h1>Start with a board you already love.</h1>
          <p>Pick a template, swap in your own pictures and words, and keep what feels like your year.</p>
          <div className="tp-find">
            <input type="search" className="field field-round" aria-label="Search templates" placeholder="Search: travel, cosy, career" value={text} onChange={(e) => setText(e.target.value)} />
            <div className="chips chips-wrap" role="group" aria-label="What the year is about">{GOALS.map(([id, name]) => <button key={id} type="button" className="chip" aria-pressed={goal === id} onClick={() => setGoal(id)}>{name}</button>)}</div>
          </div>
          <div className="tp-layouts" role="group" aria-label="Layout">{LAYOUTS.map(([id, name]) => <button key={id} type="button" aria-pressed={layout === id} onClick={() => setLayout(id)}>{name}</button>)}</div>
        </section>
        {mine.length > 0 && !text && goal === 'all' && layout === 'any' && <Shelf kept={mine} />}
        <section className="tp-wall" aria-label="Templates">
          <p className="vh" role="status">{found.length} templates</p>
          <div>
            {found.map((t) => (
              <button key={t.id} type="button" className="tcard" onClick={(e) => openTemplate(t.id, art(e))}>
                <BoardPicture board={BOARDS.get(t.id)!} label={t.alt} /><strong>{t.name}</strong><span>{LAYOUT_NAMES[t.layout]}, {t.photos.length} pictures</span>
              </button>
            ))}
          </div>
          {!found.length && <p className="tp-none">Nothing matches that yet. Try another word, or start from a blank board below.</p>}
        </section>
        <section id="blank" className="tp-blank">
          <div>
            <h2>Or start with an empty board.</h2>
            <p>Choose where it will live. You can change the size later and the board re-fits.</p>
            <div className="tp-sizes">
              {FORMAT_IDS.map((format) => {
                const size = { format, sheet: 'a4' as const }, r = ratioOf(size);
                return <button key={format} type="button" onClick={() => start(blank(size))}><span style={{ aspectRatio: r, width: `${Math.sqrt(22000 * r)}px` }} /><strong>{FORMATS[format].name}</strong><small>{format === 'paper' ? FORMATS.paper.dim : dimOf(size)}</small></button>;
              })}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
