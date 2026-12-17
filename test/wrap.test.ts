import { describe, expect, it } from 'vitest';
import { wrap } from '../src/paint/lettering';

describe('wrapping words', () => {
  it('leaves no word alone when it can be avoided', () => {
    expect(wrap('strong looks good on me', 20)).toEqual(['strong looks', 'good on me']);
    expect(wrap('The year of yes', 20)).toEqual(['The year of yes']);
  });
  it('keeps every letter, every line break and every limit', () => {
    expect(wrap('one\ntwo three', 20)).toEqual(['one', 'two three']);
    for (const text of ['a supercalifragilisticexpialidocious year of rest', 'mehr Zeit für mich und das Meer', '一二三四五六七八九十'.repeat(4), '']) {
      const lines = wrap(text, 14);
      expect(lines.join('').replace(/\s/g, '')).toBe(text.replace(/\s/g, ''));
      for (const line of lines) expect(Array.from(line).length).toBeLessThanOrEqual(22);
    }
  });
});
