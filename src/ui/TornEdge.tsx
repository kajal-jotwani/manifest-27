import { rng } from '../engine/math';

/** A strip of torn paper between two sections. The rough core shows a little before the printed side starts. */
function strip(color: string, core: string, seed: number, up: boolean): string {
  const W = 1200, H = 40, random = rng(seed);
  const line = (base: number, rough: number, step: number) => {
    const ys: number[] = [];
    let drift = 0;
    for (let x = 0; x <= W; x += step) { drift = drift * 0.86 + (random() - 0.5) * rough; ys.push(base + drift * 2.2 + (random() - 0.5) * 2.4); }
    ys[ys.length - 1] = ys[0]!; // so the strip repeats without a seam
    return ys.map((y, i) => `${i ? 'L' : 'M'}${i * step} ${y.toFixed(1)}`).join('');
  };
  const shape = (d: string, fill: string) => `<path d="${d}L${W} ${H + 2}L0 ${H + 2}Z" fill="${fill}"/>`;
  const body = shape(line(13, 5, 8), core) + shape(line(20, 4, 10), color);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${up ? body : `<g transform="matrix(1 0 0 -1 0 ${H})">${body}</g>`}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export const tornEdge = (color: string, core: string, seed: number, side: 'bottom' | 'top' = 'bottom') => ({ backgroundImage: strip(color, core, seed, side === 'bottom') });

export const TornEdge = ({ look, side = 'bottom' }: { look: ReturnType<typeof tornEdge>; side?: 'bottom' | 'top' }) => <div aria-hidden="true" className={`torn torn-${side}`} style={look} />;
