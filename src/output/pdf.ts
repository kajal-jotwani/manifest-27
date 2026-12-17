/**
 * A PDF is a list of numbered objects and a table of where each one starts. Full-page pictures
 * need nothing more, so this writes the file directly: every page is exactly the paper's size.
 */
export interface Page {
  jpeg: Uint8Array;
  /** Pixels. */
  width: number;
  height: number;
}

const POINTS_PER_MM = 72 / 25.4;

export function pdf(pages: Page[], [wmm, hmm]: [number, number], title: string): Blob {
  const encode = (s: string) => new TextEncoder().encode(s), chunks: Uint8Array[] = [], starts: number[] = [];
  let size = 0;
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encode(part) : part;
    chunks.push(bytes);
    size += bytes.length;
  };
  const object = (id: number, ...parts: (string | Uint8Array)[]) => {
    starts[id] = size;
    write(`${id} 0 obj\n`);
    parts.forEach(write);
    write('\nendobj\n');
  };
  const w = (wmm * POINTS_PER_MM).toFixed(3), h = (hmm * POINTS_PER_MM).toFixed(3), first = 4;
  // Titles can hold any language, so they are written as UTF-16 in hex.
  const hex = 'FEFF' + Array.from({ length: title.length }, (_, i) => title.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase();

  write('%PDF-1.4\n');
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  // PrintScaling None asks the print window for actual size, not "fit to page".
  object(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first + i * 3} 0 R`).join(' ')}] >>`);
  object(3, `<< /Title <${hex}> /Creator (Manifest 2027) >>`);
  pages.forEach((page, i) => {
    const id = first + i * 3, draw = `q ${w} 0 0 ${h} 0 0 cm /P Do Q`;
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /P ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`);
    object(id + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    object(id + 2, `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`, page.jpeg, '\nendstream');
  });
  const table = size, count = first + pages.length * 3;
  write(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) write(`${String(starts[id]).padStart(10, '0')} 00000 n \n`);
  write(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}
