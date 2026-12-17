import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

/** Three screens do not need a routing library: an address, a way to change it, and a hook. */
export type Route = { screen: 'home' } | { screen: 'templates' } | { screen: 'board'; id: string | null };

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
if (typeof window !== 'undefined') window.addEventListener('popstate', tell);

export function parse(path: string): Route {
  const [first, second] = path.split('/').filter(Boolean);
  if (first === 'templates') return { screen: 'templates' };
  if (first === 'board') return { screen: 'board', id: second ?? null };
  return { screen: 'home' };
}

const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
export function useRoute(): Route {
  return parse(useSyncExternalStore(subscribe, () => window.location.pathname));
}

export const calm = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** `from` is the picture that was clicked. Where the browser can, it grows into the next screen's board. */
export function go(to: string, { replace = false, from }: { replace?: boolean; from?: HTMLElement | null } = {}): void {
  const move = () => {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', to);
    tell();
    if (!replace && !to.includes('#')) window.scrollTo(0, 0);
  };
  if (replace || calm() || document.hidden || !document.startViewTransition) return move();
  if (from) from.style.viewTransitionName = 'board';
  const transition = document.startViewTransition(() => {
    if (from) from.style.viewTransitionName = '';
    flushSync(move);
  });
  transition.finished.catch(() => undefined);
  transition.ready.catch(() => undefined);
}

/** For real links: the browser keeps new tabs and modified clicks, we take the plain ones. */
export const link = (to: string) => ({
  href: to,
  onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(to);
  },
});
