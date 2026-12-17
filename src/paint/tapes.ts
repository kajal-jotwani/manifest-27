import { rng } from '../engine/math';
import { trace, type Ctx } from './ink';

export const TAPE_ASPECT = 0.26;
export const TAPES = [
  { id: 'clear', name: 'clear tape' },
  { id: 'stripe', name: 'yellow striped tape' },
  { id: 'gingham', name: 'pink gingham tape' },
  { id: 'kraft', name: 'brown paper tape' },
  { id: 'dots', name: 'green dotted tape' },
  { id: 'blue', name: 'blue tape' },
];

export function paintTape(ctx: Ctx, id: string, w: number): void {
  const W = 100, H = W * TAPE_ASPECT, random = rng(id.length * 31 + id.charCodeAt(0));
  ctx.save();
  ctx.scale(w / W, w / W);
  const teeth: [number, number][] = [[0.01, 0]];
  for (let i = 0; i <= 8; i++) teeth.push([0.99 + (i % 2 ? -0.014 : 0.008) * (0.6 + random() * 0.4), i / 8]);
  for (let i = 8; i >= 0; i--) teeth.push([0.008 + (i % 2 ? 0.014 : -0.006) * (0.6 + random() * 0.4), i / 8]);
  trace(ctx, teeth, W, H);
  ctx.clip();
  const base = { clear: 'rgba(240,232,205,.62)', stripe: '#ffdf6b', gingham: '#fff3f7', kraft: '#c9a377', dots: '#bfd9c4', blue: 'rgba(74,122,196,.86)' }[id] ?? '#ffdf6b';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  if (id === 'stripe') {
    ctx.strokeStyle = '#fff6d6';
    ctx.lineWidth = 2.4;
    for (let x = -H; x < W; x += 6) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + H, 0); ctx.stroke(); }
  }
  if (id === 'gingham') {
    ctx.fillStyle = 'rgba(240,84,138,.42)';
    const s = H / 6;
    for (let x = 0; x < W; x += s * 2) ctx.fillRect(x, 0, s, H);
    for (let y = 0; y < H; y += s * 2) ctx.fillRect(0, y, W, s);
  }
  if (id === 'dots') {
    ctx.fillStyle = '#2f5d4a';
    for (let x = 4, i = 0; x < W; x += 6, i++) for (let y = i % 2 ? 4 : 8; y < H; y += 8) { ctx.beginPath(); ctx.arc(x, y, 1.3, 0, 7); ctx.fill(); }
  }
  // Tape catches the light along its length.
  const shine = ctx.createLinearGradient(0, 0, 0, H);
  shine.addColorStop(0, 'rgba(255,255,255,.3)'); shine.addColorStop(0.35, 'rgba(255,255,255,0)'); shine.addColorStop(1, 'rgba(60,40,20,.1)');
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 7; i++) { ctx.fillStyle = `rgba(255,255,255,${0.05 + random() * 0.12})`; ctx.fillRect(random() * W, 0, 0.4 + random() * 2, H); }
  ctx.restore();
}
