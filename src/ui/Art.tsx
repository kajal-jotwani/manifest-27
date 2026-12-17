import { memo, useEffect, useRef, type CSSProperties } from 'react';
import { FRAME } from '../engine/frame';
import { isPhoto, type PhotoPiece, type Piece, type TopPiece } from '../engine/types';
import { photoById } from '../data/photos';
import { castsShadow, paintTop, tearsOf } from '../paint/board';
import { usePictureUrl } from '../paint/images';
import { fontsReady, type Ctx } from '../paint/ink';

/** A canvas that repaints itself sharply at whatever size the page gives it. Width is the only input. */
export const Ink = memo(function Ink({ a, paint, bleed = 0 }: { a: number; paint: (ctx: Ctx, w: number) => void; bleed?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let live = true, drawn = 0;
    const draw = () => {
      const want = (canvas.clientWidth / (1 + bleed * 2)) * Math.min(3, window.devicePixelRatio || 1);
      // Redraw in steps, so dragging a corner does not repaint on every pixel.
      if (!want || (drawn >= want && drawn < want * 2)) return;
      const w = Math.min(2200, Math.ceil(want * 1.15));
      void fontsReady().then(() => {
        if (!live) return;
        drawn = w;
        const pad = Math.round(w * bleed);
        canvas.width = w + pad * 2;
        canvas.height = Math.round(w * a) + pad * 2;
        const ctx = canvas.getContext('2d')!;
        ctx.imageSmoothingQuality = 'high';
        ctx.translate(pad, pad);
        paint(ctx, w);
      });
    };
    const sized = new ResizeObserver(draw);
    sized.observe(canvas);
    return () => { live = false; sized.disconnect(); };
  }, [a, paint, bleed]);
  const style: CSSProperties = bleed ? { position: 'absolute', left: `${-bleed * 100}%`, top: `${(-bleed / a) * 100}%`, width: `${(1 + bleed * 2) * 100}%`, height: `${(1 + (bleed * 2) / a) * 100}%` } : { display: 'block', width: '100%', height: '100%' };
  return <canvas ref={ref} aria-hidden="true" style={style} />;
});

const outline = (points: [number, number][]) => `polygon(${points.map(([x, y]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`).join()})`;

const PhotoArt = memo(function PhotoArt({ piece, small }: { piece: PhotoPiece; small: boolean }) {
  const url = usePictureUrl(piece.src, small), [side, bottom] = FRAME[piece.edge], torn = piece.edge === 'torn' ? tearsOf(piece) : null;
  const picture = (
    <span className="art-window" style={{ position: 'absolute', left: `${side * 100}%`, right: `${side * 100}%`, top: `${((side * piece.w) / piece.h) * 100}%`, bottom: `${((bottom * piece.w) / piece.h) * 100}%`, background: photoById(piece.src)?.tint ?? (url ? undefined : '#d8d0c4'), clipPath: torn ? outline(torn.print) : undefined }}>
      {url && <img src={url} alt="" draggable={false} decoding="async" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover', transform: piece.flip ? 'scaleX(-1)' : undefined }} />}
    </span>
  );
  return <span className="art-sheet" style={{ position: 'absolute', inset: 0, background: piece.edge === 'none' ? undefined : '#fffdf9', clipPath: torn ? outline(torn.core) : undefined }}>{picture}</span>;
});

const TopArt = memo(function TopArt({ piece }: { piece: TopPiece }) {
  // Only what changes the drawing is a reason to draw again; moving and resizing are not.
  const what = piece.kind === 'card' ? piece.card : piece.kind === 'text' ? `${piece.style}/${piece.text}` : piece.tape, ref = useRef(piece);
  ref.current = piece;
  const paint = useRef({ what: '', run: (_ctx: Ctx, _w: number) => {} });
  if (paint.current.what !== what) paint.current = { what, run: (ctx, w) => paintTop(ctx, ref.current, w) };
  return <span style={{ position: 'absolute', inset: 0, transform: piece.flip ? 'scaleX(-1)' : undefined }}><Ink a={piece.h / piece.w} paint={paint.current.run} bleed={piece.kind === 'tape' ? 0 : castsShadow(piece) ? 0 : 0.04} /></span>;
});

/** The face of any piece, filling whatever box it is given. */
export const Art = ({ piece, small = false }: { piece: Piece; small?: boolean }) => (isPhoto(piece) ? <PhotoArt piece={piece} small={small} /> : <TopArt piece={piece} />);
