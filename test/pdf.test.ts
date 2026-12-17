import { expect, it } from 'vitest';
import { pdf } from '../src/output/pdf';

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

it('writes pages of exactly the paper size, with a correct table of contents', async () => {
  const bytes = new Uint8Array(await pdf([{ jpeg, width: 2480, height: 3508 }, { jpeg, width: 2480, height: 3508 }], [210, 297], 'Été 2027 ✨').arrayBuffer()), text = Buffer.from(bytes).toString('latin1');
  expect(text.startsWith('%PDF-1.4')).toBe(true);
  expect(text.match(/\/MediaBox \[0 0 595\.276 841\.890\]/g)).toHaveLength(2);
  const table = Number(/startxref\n(\d+)/.exec(text)![1]);
  expect(text.slice(table, table + 4)).toBe('xref');
  const starts = [...text.slice(table).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
  expect(starts).toHaveLength(9);
  starts.forEach((at, i) => expect(text.slice(at, at + 8)).toContain(`${i + 1} 0 obj`));
});
