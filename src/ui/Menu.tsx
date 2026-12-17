import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/** A button with a small panel under it. Escape, a click elsewhere, or leaving it closes it. */
export function Menu({ name, label, className, children }: { name: ReactNode; label?: string; className?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), id = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside); document.removeEventListener('keydown', key, true); };
  }, [open]);
  const close = () => { setOpen(false); button.current?.focus(); };
  return (
    <div ref={box} className="menu">
      <button ref={button} type="button" className={className} aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{name}</button>
      {open && <div id={id} className="menu-panel">{children(close)}</div>}
    </div>
  );
}
