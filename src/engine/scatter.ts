import { clamp, rng } from './math';
import { frameAspect } from './frame';
import { UNIT, type Edge, type PhotoPiece } from './types';

/**
 * Deal photos like cuttings on a table (collage) or instant photos in loose rows (polaroid).
 * A second deal for another size keeps the edges that are there: someone may have chosen them.
 */
export function scatter(photos: PhotoPiece[], height: number, style: 'collage' | 'polaroid', seed: number, again = false): PhotoPiece[] {
  const n = photos.length;
  if (!n) return photos;
  const random = rng(seed), instant = style === 'polaroid', ratio = UNIT / height;
  const cols = clamp(Math.round(Math.sqrt(n * ratio * (instant ? 1.05 : 0.8))), 1, 8);
  const rows = Math.ceil(n / cols), cw = UNIT / cols, ch = height / rows, last = n - (rows - 1) * cols;
  const dealt = photos.map((photo, i) => {
    const row = Math.floor(i / cols), col = i % cols, shift = row === rows - 1 ? (cols - last) / 2 : 0;
    const drawn: Edge = instant ? 'polaroid' : (['none', 'print', 'print', 'torn'] as const)[Math.floor(random() * 4)]!, edge = again ? photo.edge : drawn;
    const tall = frameAspect(clamp(photo.a, 0.66, 1.5), edge);
    // Overlapping cuttings must cover the paper. Instant photos must not touch.
    const w = instant
      ? Math.min(cw * 0.84, (ch * 0.84) / tall)
      : clamp(Math.max(cw * 1.34, (ch * 1.3) / tall), cw * 1.2, cw * 1.75);
    const loose = instant ? [0.1, 0.06, 7] : [0.26, 0.2, 11];
    return {
      depth: random(),
      piece: {
        ...photo, edge, w, h: w * tall,
        x: (col + shift + 0.5) * cw + (random() - 0.5) * cw * loose[0]!,
        y: (row + 0.5) * ch + (random() - 0.5) * ch * loose[1]!,
        r: Math.round((random() - 0.5) * loose[2]!),
      },
    };
  });
  if (!instant && !again) dealt.sort((p, q) => p.depth - q.depth);
  return dealt.map((d) => d.piece);
}
