import { isPhoto, type Board, type PhotoPiece, type Piece, type TextPiece } from './types';

/** How much of a photo its words may cover: most of its width, never much of its height. */
const ACROSS = 0.84, DOWN = 0.3;
/** However big the photo, a caption stays caption-sized, in board units. */
const TALLEST = 130;

/**
 * Write `words` on `photo`: centred near its bottom edge, turned with it, and as big as the photo leaves
 * room for. The size comes from the photo alone, so the words grow back when the photo does.
 */
export function onPhoto(words: TextPiece, photo: PhotoPiece): TextPiece {
  const shape = words.h / words.w, w = Math.min(photo.w * ACROSS, (photo.h * DOWN) / shape, TALLEST / shape), h = w * shape;
  const down = photo.h / 2 - h / 2 - Math.min(photo.h, photo.w) * 0.05, t = (photo.r * Math.PI) / 180;
  return { ...words, w, h, r: photo.r, x: photo.x - down * Math.sin(t), y: photo.y + down * Math.cos(t) };
}

/**
 * Put every caption back on its photo after the photos have moved. Words whose photo is gone stay where
 * they are and stop following anything.
 */
export function follow(b: Board): Board {
  if (!b.pieces.some((p) => p.kind === 'text' && p.on)) return b;
  const photos = new Map(b.pieces.filter(isPhoto).map((p) => [p.id, p]));
  const pieces = b.pieces.map((p): Piece => {
    if (p.kind !== 'text' || !p.on) return p;
    const photo = photos.get(p.on);
    if (photo) return onPhoto(p, photo);
    const { on: _, ...loose } = p;
    return loose;
  });
  return { ...b, pieces };
}

/** The photos that have words written on them. The grid gives them more room. */
export const captioned = (b: Board): Set<string> => new Set(b.pieces.flatMap((p) => (p.kind === 'text' && p.on ? [p.on] : [])));

/** Words someone has moved by hand no longer follow their photo. */
export const loosened = <T extends Piece>(p: T): T => {
  if (p.kind !== 'text' || !p.on) return p;
  const { on: _, ...loose } = p;
  return loose as T;
};
