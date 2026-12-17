import { describe, expect, it } from 'vitest';
import { fromTemplate, TEMPLATES } from '../src/data/templates';
import { isPhoto, type Board } from '../src/engine/types';
import { heightOf } from '../src/engine/formats';
import { decode, encode } from '../src/output/link';

/** Pack anything at all the way a link is packed, to play the part of a stranger. */
async function forge(value: unknown): Promise<string> {
  const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return Buffer.from(await new Response(stream).arrayBuffer()).toString('base64url');
}
const bare = (b: Board) => b.pieces.map(({ id: _, ...p }) => ({ ...p, x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.w), h: Math.round(p.h), r: Math.round(p.r) }));
const near = (a: ReturnType<typeof bare>, b: ReturnType<typeof bare>) => {
  expect(b.length).toBe(a.length);
  a.forEach((p, i) => { for (const k of ['x', 'y', 'w', 'h', 'r'] as const) expect(Math.abs(p[k] - b[i]![k]), `${i} ${k}`).toBeLessThanOrEqual(2); });
};

describe('a board in a link', () => {
  it('comes back the same, for every template', async () => {
    for (const t of TEMPLATES) {
      const board = fromTemplate(t), link = await encode(board), back = (await decode(link))!;
      expect(link).toMatch(/^[\w-]+$/);
      expect(link.length).toBeLessThan(3000);
      expect(back).toMatchObject({ name: board.name, format: board.format, sheet: board.sheet, paper: board.paper, layout: board.layout, snap: board.snap });
      expect(back.id).not.toBe(board.id);
      near(bare(board), bare(back));
    }
  });
  it('survives strangers', async () => {
    for (const bad of ['', '!!!', 'AAAA', 'a'.repeat(70_000), await forge(null), await forge([]), await forge({ v: 2, i: [] }), await forge({ v: 1 })]) expect(await decode(bad)).toBeNull();
  });
  it('drops what it does not know and pulls the rest into range', async () => {
    const photo = TEMPLATES[0]!.photos[0] ?? 'none';
    const back = (await decode(await forge({
      v: 1, n: 'x'.repeat(500), f: 'billboard', s: '__proto__', l: 'grid', p: 'url(javascript:1)', t: 5, g: 1, d: 'x', c: [[0, 0, 'length', 'constructor', -1, 99, null], 'no', [0]],
      i: [[0, photo, 1e9, -1e9, 1e9, -5, 9999, 1, 'edge'], [0, 'https://evil.example/x.png', 0, 0, 1, 1, 0, 0], [1, 'constructor', 0, 0, 1, 1, 0, 0], [2, '<img src=x onerror=alert(1)>', null, 'a', {}, [], 'NaN', 0, 'toString'], 'row', [9, 'a'], [3, 'nope', 0, 0, 1, 1, 0, 0]],
    })))!;
    expect(back).toMatchObject({ format: 'laptop', sheet: 'a4', pattern: 'plain' });
    expect(back.paper).toMatch(/^#[0-9a-f]{6}$/);
    expect(back.name.length).toBeLessThanOrEqual(60);
    expect(back.pieces.filter((p) => !isPhoto(p))).toHaveLength(1);
    expect(new Set(back.columns.flat()).size).toBe(back.columns.flat().length);
    for (const p of back.pieces) for (const v of [p.x, p.y, p.w, p.h, p.r]) expect(Number.isFinite(v)).toBe(true);
    for (const p of back.pieces.filter(isPhoto)) expect(p.y).toBeLessThanOrEqual(heightOf(back));
  });
});
