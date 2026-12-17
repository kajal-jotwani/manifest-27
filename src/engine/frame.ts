import type { Edge, PhotoPiece, Place } from './types';

/** White border around a photo, as a share of the whole piece's width: sides and top, then bottom. */
export const FRAME: Record<Edge, readonly [side: number, bottom: number]> = {
  none: [0, 0],
  torn: [0, 0],
  print: [0.04, 0.04],
  polaroid: [0.055, 0.19],
};

/** Height over width of a framed piece, given the shape of the picture inside it. */
export function frameAspect(inner: number, edge: Edge): number {
  const [side, bottom] = FRAME[edge];
  return inner * (1 - 2 * side) + side + bottom;
}

/** Shape of the visible picture inside a framed piece. */
export function innerAspect({ w, h }: Pick<Place, 'w' | 'h'>, edge: Edge): number {
  const [side, bottom] = FRAME[edge];
  return (h / w - side - bottom) / (1 - 2 * side);
}

/** Change a photo's edge without changing what the picture inside shows. */
export function withEdge(photo: PhotoPiece, edge: Edge): PhotoPiece {
  return { ...photo, edge, h: photo.w * frameAspect(innerAspect(photo, photo.edge), edge) };
}

/** A torn outline as points from 0 to 1. The same id always tears the same way. */
export function tornOutline(random: () => number, w: number, h: number): [number, number][] {
  const step = Math.max(w, h) / 26, depth = Math.min(w, h) * 0.022;
  const nx = Math.max(6, Math.round(w / step)), ny = Math.max(6, Math.round(h / step));
  const bite = (size: number) => (random() * depth) / size;
  const points: [number, number][] = [];
  for (let i = 0; i < nx; i++) points.push([i / nx, bite(h)]);
  for (let i = 0; i < ny; i++) points.push([1 - bite(w), i / ny]);
  for (let i = nx; i > 0; i--) points.push([i / nx, 1 - bite(h)]);
  for (let i = ny; i > 0; i--) points.push([bite(w), i / ny]);
  return points;
}
