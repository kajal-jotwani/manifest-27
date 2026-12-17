import { FORMATS, heightOf, SHEETS } from '../engine/formats';
import { resize } from '../engine/ops';
import { isPhoto, UNIT, type Board, type FormatId } from '../engine/types';
import { gather, paintBoard, type Pictures } from '../paint/board';
import { isUpload } from '../paint/images';

/** Library pictures that would not load. Better to say so than to save a board with holes in it. */
export class Unreachable extends Error {}

/** Every picture for an output. One that is gone from this device for good must not block the rest. */
export async function collect(board: Board, width: number): Promise<Pictures> {
  const pictures = await gather(board, width);
  if (board.pieces.some((p) => isPhoto(p) && !isUpload(p.src) && !pictures.has(p.src))) throw new Unreachable('Some pictures did not load.');
  return pictures;
}

export async function render(board: Board, width: number, height = Math.round((width * heightOf(board)) / UNIT)): Promise<HTMLCanvasElement> {
  const pictures = await collect(board, width), canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('This browser could not make a picture that size.');
  paintBoard(ctx, board, pictures, width);
  return canvas;
}

export const toBlob = (canvas: HTMLCanvasElement, type = 'image/jpeg', quality = 0.94): Promise<Blob> =>
  new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('This browser could not save a picture that size.'))), type, quality));

/** The board as a picture at the exact size asked for. Asking for another shape re-arranges a copy. */
export async function picture(board: Board, format: FormatId = board.format): Promise<Blob> {
  const fitted = resize(board, { format });
  if (format !== 'paper') return toBlob(await render(fitted, ...FORMATS[format].px));
  return toBlob(await render(fitted, ...sheetPixels(fitted, 200)));
}

export function sheetPixels(board: Pick<Board, 'sheet'>, dpi: number): [number, number] {
  const [w, h] = SHEETS[board.sheet].mm;
  return [Math.round((w / 25.4) * dpi), Math.round((h / 25.4) * dpi)];
}

export const fileName = (board: Pick<Board, 'name'>, what: string, ext: string): string => {
  const name = board.name.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 50);
  return `${name || 'manifest-2027'}-${what}.${ext}`;
};

export function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
