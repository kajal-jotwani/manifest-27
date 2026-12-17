import { heightOf, SHEETS } from '../engine/formats';
import { pack } from '../engine/grid';
import { resize } from '../engine/ops';
import { isPhoto, UNIT, type Board, type Piece, type SheetId } from '../engine/types';
import { cover, paintPiece, type Pictures } from '../paint/board';
import { FONT, say } from '../paint/ink';
import { collect, render, sheetPixels, toBlob, Unreachable } from './image';
import { pdf, type Page } from './pdf';

export type PrintKind = 'board' | 'cuttings' | 'empty';
const PER_PAGE = 9;

async function page(canvas: HTMLCanvasElement): Promise<Page> {
  const blob = await toBlob(canvas, 'image/jpeg', 0.93), out = { jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
  canvas.width = canvas.height = 0; // hand the memory back before the next page
  return out;
}

function blankSheet(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.scale(width / UNIT, width / UNIT);
  return [canvas, ctx];
}

/** A white sheet with a faint outline where each picture goes, to be filled with real cuttings. */
function emptySheet(board: Board, width: number, height: number): HTMLCanvasElement {
  const [canvas, ctx] = blankSheet(width, height), H = heightOf(board);
  ctx.strokeStyle = '#c4beb5';
  ctx.lineWidth = 1;
  ctx.setLineDash([7, 6]);
  for (const p of board.pieces) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate((p.r * Math.PI) / 180);
    if (!isPhoto(p)) { ctx.fillStyle = '#ffffff'; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
    ctx.strokeRect(-p.w / 2 + 2, -p.h / 2 + 2, p.w - 4, p.h - 4);
    ctx.restore();
  }
  if (!board.pieces.length) ctx.strokeRect(30, 30, UNIT - 60, H - 60);
  return canvas;
}

/** Every picture and card by itself with a line to cut along. */
async function cuttings(board: Board, pictures: Pictures, width: number, height: number): Promise<Page[]> {
  const pages: Page[] = [], H = heightOf(board), top = 52, seen = new Set<string>();
  const pieces = board.pieces.filter((p) => { const key = isPhoto(p) ? p.src : p.id; return p.kind !== 'tape' && !seen.has(key) && seen.add(key); });
  for (let i = 0; i < pieces.length; i += PER_PAGE) {
    const group = pieces.slice(i, i + PER_PAGE), [canvas, ctx] = blankSheet(width, height);
    const shape = (p: Piece) => (isPhoto(p) ? p.a : p.h / p.w);
    const { places } = pack(group.map((p) => ({ id: p.id, a: shape(p) })), { height: H - top, gap: 30 });
    say(ctx, 'Cut along the dashes', 30, 40, { font: `700 $ ${FONT.sans}`, size: 17, color: '#6d655c' });
    say(ctx, `${pages.length + 1} of ${Math.ceil(pieces.length / PER_PAGE)}`, UNIT - 30, 40, { font: `500 $ ${FONT.sans}`, size: 17, color: '#6d655c', align: 'right' });
    for (const p of group) {
      const cell = places[p.id]!, fit = Math.min(cell.w, cell.h / shape(p)), w = fit, h = fit * shape(p), x = cell.x, y = cell.y + top;
      if (isPhoto(p)) {
        const img = pictures.get(p.src);
        if (img) {
          ctx.save();
          ctx.translate(x, y);
          if (p.flip) ctx.scale(-1, 1);
          cover(ctx, img, -w / 2, -h / 2, w, h);
          ctx.restore();
        }
      } else {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(w / p.w, w / p.w);
        ctx.shadowColor = 'transparent';
        paintPiece(ctx, { ...p, x: 0, y: 0, r: 0 }, pictures, true, 0);
        ctx.restore();
      }
      ctx.strokeStyle = '#6d655c';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(x - w / 2 - 7, y - h / 2 - 7, w + 14, h + 14);
      ctx.setLineDash([]);
    }
    pages.push(await page(canvas));
  }
  return pages;
}

/** A print-ready file. 300 dots per inch, or 200 where the browser cannot hold a canvas that big. */
export async function printFile(board: Board, sheet: SheetId, kind: PrintKind): Promise<Blob> {
  const fitted = resize(board, { format: 'paper', sheet }), title = `${board.name} (${SHEETS[sheet].name})`;
  const at = async (dpi: number): Promise<Blob> => {
    const [w, h] = sheetPixels(fitted, dpi);
    const pages = kind === 'board' ? [await page(await render(fitted, w, h))] : kind === 'empty' ? [await page(emptySheet(fitted, w, h))] : await cuttings(fitted, await collect(fitted, w), w, h);
    return pdf(pages, SHEETS[sheet].mm, title);
  };
  try {
    return await at(300);
  } catch (error) {
    if (error instanceof Unreachable) throw error;
    return at(200);
  }
}
