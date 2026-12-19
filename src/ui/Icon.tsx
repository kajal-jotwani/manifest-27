const PATHS = {
  undo: 'M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3',
  redo: 'm16 4 5 5-5 5M21 9H10a6 6 0 0 0 0 12h3',
  pictures: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9.2h.01',
  words: 'M5 7V5h14v2M12 5v14M9 19h6',
  paper: 'M6 3h9l4 4v14H6zM15 3v4h4',
  templates: 'M4 4h7v9H4zM14 4h6v5h-6zM14 12h6v8h-6zM4 16h7v4H4z',
  ask: 'M12 3c.8 4.700 3.300 7.200 8 8-4.700.8-7.200 3.300-8 8-.8-4.700-3.300-7.200-8-8 4.700-.8 7.200-3.300 8-8M19 17v4M17 19h4',
  front: 'M8 8h12v12H8zM4 16V4h12M12 12h4v4h-4',
  back: 'M4 4h12v12H4zM20 8v12H8M8 8h4v4H8z',
  forward: 'M9 9h11v11H9zM5 15H4V4h11v1M14.500 17v-5M12 14l2.500-2.500L17 14',
  backward: 'M4 4h11v11H4zM19 9h1v11H9v-1M9.500 7v5M7 9.500l2.500 2.500L12 9.500',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  flip: 'M12 3v18M9 7 3 18h6zM15 7l6 11h-6z',
  swap: 'M4 9h13l-4-4M20 15H7l4 4',
  resize: 'M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7',
  bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  snap: 'M4 4h7v10H4zM15 4h5v6h-5zM15 14h5v6h-5zM4 18h7v2H4z',
  gaps: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  plus: 'M12 5v14M5 12h14',
  close: 'm6 6 12 12M18 6 6 18',
  scissors: 'M20 5 8.500 15.500M20 19 8.500 8.500M6 8.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M6 20.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5',
  link: 'M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1',
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
);
