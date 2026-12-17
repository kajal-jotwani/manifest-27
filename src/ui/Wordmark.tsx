import { paintCutLetter, YEAR } from '../paint/lettering';
import type { Ctx } from '../paint/ink';
import { link } from '../router';
import { Ink } from './Art';

const faces = YEAR.map(({ ch, seed, scrap, face }) => (ctx: Ctx, w: number) => paintCutLetter(ctx, ch, w, w * 1.2, seed, scrap, face));
export const yearPainters = faces;

/** One logo on every screen: the chunky word, and a year cut out of magazines. */
export const Wordmark = ({ current = false }: { current?: boolean }) => (
  <a className="wordmark" aria-label="Manifest 2027, home" aria-current={current ? 'page' : undefined} {...link('/')}>
    <span>Manifest</span>
    <span aria-hidden="true" className="wordmark-year">
      {YEAR.map(({ tilt }, i) => <i key={i} style={{ rotate: `${tilt}deg` }}><Ink a={1.2} paint={faces[i]!} bleed={0.06} /></i>)}
    </span>
  </a>
);
