import { rng } from '../engine/math';
import { FONT, grain, say, sheet, trace, type Ctx } from './ink';
import { paintCutLetter } from './lettering';

/**
 * Ready-made cards. Each one is painted on a card 100 units wide and 100 × `a` tall, so it stays
 * sharp on a phone thumbnail and on an A3 print alike.
 */
export interface Card {
  id: string;
  name: string;
  /** Height divided by width. */
  a: number;
  tags: string;
  paint: (ctx: Ctx, h: number) => void;
}

const W = 100;
const serif = (weight = 800) => `${weight} $ ${FONT.serif}`, italic = (weight = 500) => `italic ${weight} $ ${FONT.serif}`, sans = (weight = 600) => `${weight} $ ${FONT.sans}`;
const lines = (ctx: Ctx, rows: string[], x: number, y: number, step: number, style: Parameters<typeof say>[4]) => rows.forEach((r, i) => say(ctx, r, x, y + i * step, style));

function glow(ctx: Ctx, h: number, inner: string, middle: string, outer: string) {
  const g = ctx.createRadialGradient(W / 2, h / 2, 2, W / 2, h / 2, Math.max(W, h) * 0.66);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, middle);
  g.addColorStop(1, outer);
  sheet(ctx, W, h, g);
}

function neon(ctx: Ctx, text: string, y: number, size: number, color: string) {
  ctx.save();
  ctx.shadowColor = color;
  const k = Math.hypot(ctx.getTransform().a, ctx.getTransform().b);
  for (const blur of [9, 4, 1.5]) {
    ctx.shadowBlur = blur * k;
    say(ctx, text, W / 2, y, { font: `400 $ ${FONT.block}`, size, color, align: 'center' });
  }
  ctx.shadowBlur = 0;
  say(ctx, text, W / 2, y, { font: `400 $ ${FONT.block}`, size, color: '#fff4fd', align: 'center' });
  ctx.restore();
}

const strip = (ctx: Ctx, h: number, paper: string, ink: string, text: string, font: string, size: number, track = 0) => {
  sheet(ctx, W, h, paper);
  say(ctx, text, W / 2, h / 2 + size * 0.34, { font, size, color: ink, align: 'center', track });
};

export const CARDS: Card[] = [
  {
    id: 'anyway', name: 'she did it anyway', a: 1, tags: 'brave confidence strong',
    paint: (ctx, h) => {
      sheet(ctx, W, h, '#fffdfa');
      lines(ctx, ['she did it', 'anyway.'], 14, 50, 15.5, { font: serif(), size: 15, color: '#151312' });
    },
  },
  {
    id: 'year', name: '2027', a: 1, tags: 'year date new',
    paint: (ctx, h) => {
      glow(ctx, h, '#ff4f9a', '#ff9fc6', '#ffe3ee');
      say(ctx, '2027', W / 2, 54, { font: sans(800), size: 12, color: '#ffffff', align: 'center', track: 0.18 });
    },
  },
  { id: 'yes', name: 'the year of yes', a: 0.22, tags: 'yes new brave fun', paint: (ctx, h) => strip(ctx, h, '#fffdfa', '#151312', 'The year of yes', italic(800), 12.5) },
  { id: 'wait', name: 'no more waiting', a: 0.2, tags: 'now start move job change', paint: (ctx, h) => strip(ctx, h, '#2456b8', '#eef3ff', 'NO MORE WAITING', serif(500), 9.6, 0.02) },
  {
    id: 'paid', name: 'paid on time, every time', a: 1.2, tags: 'money savings work rich',
    paint: (ctx, h) => {
      sheet(ctx, W, h, '#2f5d4a');
      grain(ctx, W, h, 9, 0.08);
      lines(ctx, ['paid on', 'time,'], 14, 34, 15, { font: serif(500), size: 14, color: '#efe6cf' });
      say(ctx, 'every', 14, 64, { font: italic(500), size: 14, color: '#efe6cf' });
      say(ctx, 'time', 14, 79, { font: serif(500), size: 14, color: '#efe6cf' });
      ctx.fillStyle = '#efe6cf';
      ctx.fillRect(14, 97, 18, 0.7);
    },
  },
  {
    id: 'slow', name: 'slow mornings, loud dreams', a: 0.68, tags: 'calm morning rest slow dream',
    paint: (ctx, h) => {
      sheet(ctx, W, h, '#fffdfa');
      lines(ctx, ['slow mornings,', 'loud dreams.'], 12, 33, 11.5, { font: serif(), size: 10.6, color: '#151312' });
    },
  },
  {
    id: 'home', name: 'home, in the dictionary', a: 0.68, tags: 'home house move peace rest',
    paint: (ctx, h) => {
      sheet(ctx, W, h, '#fffdfa');
      say(ctx, 'home', 12, 25, { font: serif(500), size: 17, color: '#151312' });
      say(ctx, '/həʊm/  noun', 12, 34.5, { font: italic(500), size: 6, color: '#6d655c' });
      lines(ctx, ['the place where you take', 'your shoes off and', 'your guard down.'], 12, 45, 7.4, { font: sans(500), size: 5.6, color: '#2a2622' });
    },
  },
  {
    id: 'finish', name: 'I finish what I start', a: 0.62, tags: 'discipline focus study work',
    paint: (ctx, h) => {
      sheet(ctx, W, h, '#f4e7cd');
      grain(ctx, W, h, 3, 0.07);
      lines(ctx, ['I FINISH', 'WHAT I START'], 12, 28, 13, { font: `400 $ ${FONT.typed}`, size: 10.5, color: '#2b241c' });
    },
  },
  {
    id: 'neon', name: 'big year, soft life', a: 0.7, tags: 'party night fun soft city',
    paint: (ctx, h) => {
      glow(ctx, h, '#3b1360', '#210b3c', '#12061f');
      neon(ctx, 'BIG YEAR,', 32, 13, '#e04bff');
      neon(ctx, 'SOFT LIFE', 49, 13, '#e04bff');
    },
  },
  {
    id: 'time', name: 'finish time', a: 0.54, tags: 'run race fitness strong gym goal',
    paint: (ctx, h) => {
      sheet(ctx, W, h, '#14161a');
      say(ctx, 'FINISH TIME', 10, 15, { font: sans(700), size: 5, color: '#9aa3ad', track: 0.16 });
      say(ctx, '0:59:42', W / 2, 38, { font: `400 $ ${FONT.block}`, size: 20, color: '#ffffff', align: 'center' });
      ctx.fillStyle = '#39d98a';
      ctx.fillRect(10, 45, 62, 1.6);
      ctx.fillStyle = '#3a4048';
      ctx.fillRect(72, 45, 18, 1.6);
    },
  },
  {
    id: 'list', name: 'a list for the year', a: 1.4, tags: 'list plan goals focus',
    paint: (ctx, h) => {
      sheet(ctx, W, h, '#171717');
      say(ctx, 'THIS YEAR', 12, 20, { font: sans(800), size: 6.5, color: '#f2d7a2', track: 0.18 });
      ['drink the water', 'book the trip', 'call my mum', 'finish the thing', 'rest on purpose'].forEach((t, i) => {
        ctx.strokeStyle = '#8a8378';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(12, 34 + i * 19.5, 6.5, 6.5);
        if (i < 2) {
          ctx.strokeStyle = '#f2d7a2';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(13, 37.5 + i * 19.5);
          ctx.lineTo(15.2, 40 + i * 19.5);
          ctx.lineTo(20, 32.5 + i * 19.5);
          ctx.stroke();
        }
        say(ctx, t, 24, 40 + i * 19.5, { font: `600 $ ${FONT.hand}`, size: 11.5, color: '#f7f2ea' });
      });
    },
  },
  {
    id: 'her', name: 'become her, one day at a time', a: 1.9, tags: 'growth confidence self strong',
    paint: (ctx, h) => {
      sheet(ctx, W, h, '#efe3d3');
      lines(ctx, ['BE', 'COME', 'HER'], 11, 46, 31, { font: `400 $ ${FONT.block}`, size: 25, color: '#1c1a19' });
      lines(ctx, ['one day', 'at a time'], 12, 144, 16, { font: italic(500), size: 15, color: '#1c1a19' });
    },
  },
  {
    id: 'pass', name: 'boarding pass', a: 0.46, tags: 'travel flight trip abroad holiday',
    paint: (ctx, h) => {
      sheet(ctx, W, h, '#fffaf0');
      ctx.fillStyle = '#d5402b';
      ctx.fillRect(0, 0, W, 9);
      say(ctx, 'BOARDING PASS', 6, 6.2, { font: sans(800), size: 4.2, color: '#fffaf0', track: 0.14 });
      say(ctx, 'HERE', 6, 26, { font: `400 $ ${FONT.block}`, size: 9.5, color: '#1c1a19' });
      say(ctx, 'AWAY', 70, 26, { font: `400 $ ${FONT.block}`, size: 9.5, color: '#1c1a19', align: 'right' });
      ctx.strokeStyle = '#d5402b';
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(34.5, 22.6); ctx.lineTo(39.5, 22.6); ctx.moveTo(37.6, 20.7); ctx.lineTo(39.5, 22.6); ctx.lineTo(37.6, 24.5); ctx.stroke();
      say(ctx, 'SEAT  WINDOW      YEAR  2027', 6, 38, { font: sans(700), size: 4, color: '#6d655c', track: 0.06 });
      ctx.setLineDash([1.4, 1.4]);
      ctx.strokeStyle = '#b9ad9b';
      ctx.beginPath(); ctx.moveTo(75, 11); ctx.lineTo(75, 44); ctx.stroke();
      ctx.setLineDash([]);
      const random = rng(8);
      ctx.fillStyle = '#1c1a19';
      for (let y = 14; y < 41; y += 1.5) ctx.fillRect(80, y, 14, 0.4 + random() * 0.9);
    },
  },
  {
    id: 'receipt', name: 'receipt for a good year', a: 1.75, tags: 'rest friends joy money self',
    paint: (ctx, h) => {
      ctx.save();
      const teeth: [number, number][] = [[0, 0.012]];
      for (let i = 0; i <= 20; i++) teeth.push([i / 20, i % 2 ? 0 : 0.014]);
      for (let i = 20; i >= 0; i--) teeth.push([i / 20, i % 2 ? 1 : 0.986]);
      trace(ctx, teeth, W, h);
      ctx.clip();
      sheet(ctx, W, h, '#fdfcf8');
      const type = (size: number, align: 'left' | 'center' | 'right' = 'left') => ({ font: `400 $ ${FONT.typed}`, size, color: '#26231f', align });
      say(ctx, 'ONE GOOD YEAR', W / 2, 24, type(9, 'center'));
      say(ctx, 'no refunds', W / 2, 34, type(6.5, 'center'));
      ctx.strokeStyle = '#26231f';
      ctx.lineWidth = 0.5;
      ctx.setLineDash([2, 1.6]);
      for (const y of [42, 124]) { ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(90, y); ctx.stroke(); }
      ctx.setLineDash([]);
      [['long walks', '52'], ['late dinners', '40'], ['good sleep', '365'], ['saying no', '12'], ['big laughs', '∞']].forEach(([what, n], i) => {
        say(ctx, what!, 10, 56 + i * 14.5, type(8));
        say(ctx, n!, 90, 56 + i * 14.5, type(8, 'right'));
      });
      say(ctx, 'TOTAL', 10, 139, type(9.5));
      say(ctx, 'ENOUGH', 90, 139, type(9.5, 'right'));
      const random = rng(21);
      ctx.fillStyle = '#26231f';
      for (let x = 16; x < 84; x += 1.9) ctx.fillRect(x, 149, 0.4 + random() * 1.1, 14);
      ctx.restore();
    },
  },
  {
    id: 'goal', name: 'do it scared', a: 0.24, tags: 'brave fear start strong',
    paint: (ctx, h) => {
      sheet(ctx, W, h, '#1b1b1b');
      ctx.fillStyle = 'rgba(255,255,255,.1)';
      ctx.fillRect(0, 1, W, 0.8);
      ctx.fillRect(0, h - 1.8, W, 0.8);
      say(ctx, 'do it scared', W / 2, 16, { font: `400 $ ${FONT.typed}`, size: 12.5, color: '#f6f3ee', align: 'center' });
    },
  },
  {
    id: 'sayyes', name: 'say yes first', a: 0.24, tags: 'yes fun brave friends',
    paint: (ctx, h) => {
      const edge: [number, number][] = [[0, 0.08], [0.48, 0], [1, 0.06], [0.99, 0.95], [0.5, 1], [0.01, 0.93]];
      ctx.save();
      trace(ctx, edge, W, h);
      ctx.clip();
      sheet(ctx, W, h, '#ffd02e');
      say(ctx, 'SAY YES FIRST', W / 2, 16.4, { font: `400 $ ${FONT.block}`, size: 11, color: '#14201c', align: 'center' });
      ctx.restore();
    },
  },
  {
    id: 'sun', name: 'more of this', a: 1.25, tags: 'joy sun summer happy fun',
    paint: (ctx, h) => {
      sheet(ctx, W, h, '#f6a03a');
      ctx.save();
      ctx.translate(W / 2, 50);
      ctx.fillStyle = '#ffd98a';
      for (let i = 0; i < 24; i++) { ctx.rotate(Math.PI / 12); ctx.beginPath(); ctx.moveTo(-2.4, -22); ctx.lineTo(0, -40 - (i % 2) * 7); ctx.lineTo(2.4, -22); ctx.fill(); }
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, 7); ctx.fillStyle = '#fff3d6'; ctx.fill();
      ctx.restore();
      say(ctx, 'more of this', W / 2, 113, { font: italic(800), size: 13.5, color: '#5a2410', align: 'center' });
    },
  },
  {
    id: 'rest', name: 'rest is the plan', a: 1.25, tags: 'rest calm slow sleep soft',
    paint: (ctx, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#26324f'); g.addColorStop(0.6, '#8a7aa5'); g.addColorStop(1, '#f1b9a3');
      sheet(ctx, W, h, g);
      ctx.beginPath(); ctx.arc(68, 32, 11, 0, 7); ctx.fillStyle = '#fff6e3'; ctx.fill();
      ctx.beginPath(); ctx.arc(63.5, 29.5, 10, 0, 7); ctx.fillStyle = '#333e5c'; ctx.fill();
      lines(ctx, ['rest is', 'the plan'], 12, 90, 17, { font: italic(500), size: 17, color: '#fffaf2' });
    },
  },
  {
    id: 'letters', name: 'new era, cut out', a: 0.5, tags: 'new start change year',
    paint: (ctx) => {
      [['N', 8, 4, 3, 1], ['E', 26, 2, 1, 0], ['W', 45, 5, 4, 2]].forEach(([ch, x, y, scrap, face], i) => { ctx.save(); ctx.translate(x as number, y as number); ctx.rotate([-0.07, 0.05, -0.03][i]!); paintCutLetter(ctx, ch as string, 18, 21, 60 + i, scrap as number, face as number); ctx.restore(); });
      [['E', 33, 26, 0, 3], ['R', 52, 24, 2, 0], ['A', 71, 27, 6, 1]].forEach(([ch, x, y, scrap, face], i) => { ctx.save(); ctx.translate(x as number, y as number); ctx.rotate([0.05, -0.05, 0.06][i]!); paintCutLetter(ctx, ch as string, 18, 21, 80 + i, scrap as number, face as number); ctx.restore(); });
    },
  },
];

const BY_ID = new Map(CARDS.map((c) => [c.id, c]));
export const cardById = (id: string): Card => BY_ID.get(id) ?? CARDS[0]!;
export const hasCard = (id: string): boolean => BY_ID.has(id);

export function paintCard(ctx: Ctx, id: string, w: number): void {
  const card = cardById(id);
  ctx.save();
  ctx.scale(w / W, w / W);
  card.paint(ctx, W * card.a);
  ctx.restore();
}
