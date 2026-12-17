import { photoById } from '../data/photos';
import { heightOf } from '../engine/formats';
import { FRAME, tornOutline } from '../engine/frame';
import { hash, rng } from '../engine/math';
import { isPhoto, UNIT, type Board, type PhotoPiece, type Piece, type TopPiece } from '../engine/types';
import { paintCard } from './cards';
import { loadImage, urlFor } from './images';
import { fontsReady, luma, trace, type Ctx } from './ink';
import { paintText, STYLES } from './lettering';
import { paintTape } from './tapes';

/**
 * Paints a whole board. The editor's thumbnails, the home page, the wallpaper download and the
 * print file all come through here; only the number of pixels changes.
 */
export type Pictures = Map<string, HTMLImageElement>;

/** Width of the pattern's repeat, in board units. */
export const PATTERN = 34;
export const patternInk = (paper: string): string => (luma(paper) < 110 ? 'rgba(255,255,255,.2)' : 'rgba(20,32,28,.15)');

export function paintPaper(ctx: Ctx, { paper, pattern }: Pick<Board, 'paper' | 'pattern'>, height: number): void {
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, UNIT, height);
  if (pattern === 'plain') return;
  ctx.fillStyle = patternInk(paper);
  if (pattern === 'grid') {
    for (let x = 0; x < UNIT; x += PATTERN) ctx.fillRect(x, 0, 1.4, height);
    for (let y = 0; y < height; y += PATTERN) ctx.fillRect(0, y, UNIT, 1.4);
  } else {
    for (let x = PATTERN / 2; x < UNIT; x += PATTERN) for (let y = PATTERN / 2; y < height; y += PATTERN) { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill(); }
  }
}

/** Draw a picture so it covers the box, cropped evenly from its middle. */
export function cover(ctx: Ctx, img: HTMLImageElement, x: number, y: number, w: number, h: number): void {
  const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

/** Two torn lines: the white core of the paper, and the print a little inside it. */
export function tearsOf(photo: Pick<PhotoPiece, 'id' | 'w' | 'h'>): { core: [number, number][]; print: [number, number][] } {
  const random = rng(hash(photo.id)), core = tornOutline(random, photo.w, photo.h), inset = 0.012;
  return { core, print: tornOutline(random, photo.w, photo.h).map(([x, y]) => [inset + x * (1 - 2 * inset), inset + y * (1 - 2 * inset)]) };
}

function shadow(ctx: Ctx, k: number, depth: 'photo' | 'card' | 'none'): void {
  if (depth === 'none') return void (ctx.shadowColor = 'transparent');
  ctx.shadowColor = depth === 'photo' ? 'rgba(10,20,30,.4)' : 'rgba(10,20,30,.26)';
  ctx.shadowBlur = (depth === 'photo' ? 9 : 10) * k;
  ctx.shadowOffsetY = (depth === 'photo' ? 4 : 3) * k;
}

function paintPhoto(ctx: Ctx, p: PhotoPiece, img: HTMLImageElement | undefined, flat: boolean, k: number): void {
  const [side, bottom] = FRAME[p.edge], left = p.w * side, iw = p.w - left * 2, ih = p.h - left - p.w * bottom;
  const picture = () => {
    if (!img) {
      ctx.fillStyle = photoById(p.src)?.tint ?? '#d8d0c4';
      ctx.fillRect(left, left, iw, ih);
    } else if (p.flip) {
      ctx.save();
      ctx.translate(p.w, 0);
      ctx.scale(-1, 1);
      cover(ctx, img, left, left, iw, ih);
      ctx.restore();
    } else cover(ctx, img, left, left, iw, ih);
  };
  shadow(ctx, k, flat ? 'none' : 'photo');
  if (p.edge === 'torn') {
    const { core, print } = tearsOf(p);
    trace(ctx, core, p.w, p.h);
    ctx.fillStyle = '#fffdf9';
    ctx.fill();
    shadow(ctx, k, 'none');
    ctx.save();
    trace(ctx, print, p.w, p.h);
    ctx.clip();
    picture();
    ctx.restore();
  } else if (side) {
    ctx.fillStyle = '#fffdf9';
    ctx.fillRect(0, 0, p.w, p.h);
    shadow(ctx, k, 'none');
    picture();
  } else {
    picture();
    shadow(ctx, k, 'none');
  }
}

/** Words, cards and tape, with the top-left corner of the piece at the origin. */
export function paintTop(ctx: Ctx, p: TopPiece, w = p.w): void {
  if (p.kind === 'card') paintCard(ctx, p.card, w);
  else if (p.kind === 'tape') paintTape(ctx, p.tape, w);
  else paintText(ctx, p.text, p.style, w);
}

/** Pieces that cast one clean shadow. The rest shade themselves, or should not be shaded. */
export const castsShadow = (p: TopPiece): boolean => (p.kind === 'card' ? p.card !== 'letters' : p.kind === 'text' && STYLES[p.style].paper !== null);

export function paintPiece(ctx: Ctx, p: Piece, pictures: Pictures, flat: boolean, k: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.r) ctx.rotate((p.r * Math.PI) / 180);
  ctx.translate(-p.w / 2, -p.h / 2);
  if (isPhoto(p)) paintPhoto(ctx, p, pictures.get(p.src), flat, k);
  else {
    if (castsShadow(p)) {
      // A plain sheet under the card throws the shadow once; the card is then painted over it.
      ctx.save();
      shadow(ctx, k, 'card');
      ctx.fillStyle = p.kind === 'card' && (p.card === 'sayyes' || p.card === 'receipt') ? 'rgba(0,0,0,.35)' : '#fff';
      const trim = p.kind === 'card' && (p.card === 'sayyes' || p.card === 'receipt') ? p.w * 0.02 : 0.6;
      ctx.fillRect(trim, trim, p.w - trim * 2, p.h - trim * 2);
      ctx.restore();
    }
    if (p.flip) { ctx.translate(p.w, 0); ctx.scale(-1, 1); }
    paintTop(ctx, p);
  }
  ctx.restore();
}

/** Load every picture a board needs, small versions when the result will be small. */
export async function gather(board: Pick<Board, 'pieces'>, pixelWidth: number): Promise<Pictures> {
  const pictures: Pictures = new Map(), widest = new Map<string, number>();
  for (const p of board.pieces) if (isPhoto(p)) widest.set(p.src, Math.max(widest.get(p.src) ?? 0, Math.max(p.w, p.h / p.a), 0));
  await Promise.all([
    fontsReady(),
    ...Array.from(widest, async ([src, w]) => {
      const small = (w / UNIT) * pixelWidth <= 330, fetched = async (tiny: boolean) => { const url = await urlFor(src, tiny); return url ? loadImage(url) : null; };
      // The other size may already be on this device when the one asked for cannot be reached.
      const img = (await fetched(small)) ?? (await fetched(!small));
      if (img) pictures.set(src, img);
    }),
  ]);
  return pictures;
}

export function paintBoard(ctx: Ctx, board: Board, pictures: Pictures, pixelWidth: number): void {
  const k = pixelWidth / UNIT, height = heightOf(board);
  ctx.save();
  ctx.scale(k, k);
  ctx.imageSmoothingQuality = 'high';
  ctx.beginPath();
  ctx.rect(0, 0, UNIT, height + 1);
  ctx.clip();
  paintPaper(ctx, board, height + 1);
  const flat = board.snap;
  for (const p of board.pieces) paintPiece(ctx, p, pictures, flat, k);
  ctx.restore();
}
