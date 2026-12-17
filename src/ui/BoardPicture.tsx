import { useEffect, useRef } from 'react';
import { heightOf } from '../engine/formats';
import { UNIT, type Board } from '../engine/types';
import { gather, paintBoard } from '../paint/board';
import { fontsReady } from '../paint/ink';

/**
 * A picture of a board, painted by the same code as the download. It waits until it is nearly on
 * screen, shows each photo's average colour first, and then fills in the photos.
 */
export function BoardPicture({ board, label, className, eager = false }: { board: Board; label: string; className?: string; eager?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let live = true, painted = 0, near = eager;
    const paint = async () => {
      const width = Math.min(1600, Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1)));
      if (!near || !width || Math.abs(width - painted) < 8) return;
      const first = painted === 0;
      painted = width;
      const draw = (pictures: Awaited<ReturnType<typeof gather>>) => {
        if (!live || painted !== width) return;
        canvas.width = width;
        canvas.height = Math.round((width * heightOf(board)) / UNIT);
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) paintBoard(ctx, board, pictures, width);
      };
      if (first) void fontsReady().then(() => !ready && draw(new Map()));
      let ready = false;
      const pictures = await gather(board, width);
      ready = true;
      draw(pictures);
    };
    const seen = new IntersectionObserver((hits) => { if (hits.some((h) => h.isIntersecting)) { near = true; seen.disconnect(); void paint(); } }, { rootMargin: '500px' });
    const sized = new ResizeObserver(() => void paint());
    if (!eager) seen.observe(canvas);
    sized.observe(canvas);
    return () => { live = false; seen.disconnect(); sized.disconnect(); };
  }, [board, eager]);
  return <canvas ref={ref} role="img" aria-label={label} className={className} style={{ display: 'block', width: '100%', aspectRatio: `1000 / ${heightOf(board)}`, background: board.paper }} />;
}
