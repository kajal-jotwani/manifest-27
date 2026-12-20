import { describe, expect, it } from 'vitest';
import { drop, scrambled, type Digit } from '../src/ui/Wordmark';

import { YEAR } from '../src/paint/lettering';
const HOME: Digit[] = YEAR.map(({ tilt }, slot) => ({ slot, x: 0, y: 0, tilt }));
const order = (all: Digit[]) => all.map((d, i) => ({ i, at: d.slot + d.x })).sort((a, b) => a.at - b.at).map((d) => '2027'[d.i]).join('');

describe("the logo's year", () => {
  it('a digit dropped on another slot swaps with the one there, and both settle in', () => {
    const next = drop(HOME, 3, -2.9, 0.2);
    expect(order(next)).toBe('7022');
    expect(next[3]).toMatchObject({ slot: 0, x: 0, y: 0 });
    expect(next[0]).toMatchObject({ slot: 3, x: 0, y: 0 });
    expect(scrambled(next)).toBe(true);
  });

  it('dropping it near its own slot puts it back, and the year reads 2027 again', () => {
    const next = drop(HOME, 1, 0.3, -0.2);
    expect(next).toEqual(HOME);
    expect(scrambled(next)).toBe(false);
  });

  it('dropped between slots it stays where it was left, tilted, but never leaves the year', () => {
    const next = drop(HOME, 0, 1.5, 0.2);
    expect(next[0]).toMatchObject({ slot: 0, x: 1.5, y: 0.2 });
    expect(next[0]!.tilt).not.toBe(HOME[0]!.tilt);
    // Flung far away, it stays within the year's own box, so it never lies on the buttons beside the logo.
    const flung = drop(HOME, 0, 40, -40)[0]!;
    expect(flung.x).toBe(3);
    expect(flung.y).toBe(-0.25);
    expect(drop(HOME, 2, -9, 9)[2]).toMatchObject({ x: -2, y: 0.25 });
    expect(Math.abs(flung.tilt)).toBeLessThanOrEqual(28);
  });

  it('a crooked digit put back by hand stands straight again, so the year no longer counts as scrambled', () => {
    const tilted = drop(HOME, 1, 1.5, 0);
    expect(scrambled(tilted)).toBe(true);
    const back = drop(tilted, 1, -0.1, 0);
    expect(back).toEqual(HOME);
    expect(scrambled(back)).toBe(false);
  });

  it('two swaps in a row keep every slot taken exactly once', () => {
    let all = drop(HOME, 3, -3, 0);
    all = drop(all, 1, 1, 0);
    expect(all.map((d) => d.slot).sort()).toEqual([0, 1, 2, 3]);
  });
});
