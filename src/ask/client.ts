import { match } from './match';
import { clean, LIMITS, type Plan } from './plan';

export interface Answer {
  plan: Plan;
  by: 'claude' | 'matcher';
  /** How many more boards Claude will plan for this device today, when the server said. */
  left?: number;
  /** Set when a daily limit turned the question away, so the matcher answered instead: when Claude is back. */
  until?: string;
  /** Which limit: this device's own, the network's (shared wifi), or the site's for everyone. */
  why?: 'device' | 'network' | 'everyone';
}

let configured = true;

/** Once today's allowance is used up, the browser stops asking until it resets, and says so. */
const OUT = 'manifest-ai-out-until';
const outUntil = (): string | null => {
  try {
    const until = localStorage.getItem(OUT);
    return until && Date.parse(until) > Date.now() ? until : null;
  } catch {
    return null;
  }
};
const remember = (until: string | null) => { try { if (until) localStorage.setItem(OUT, until); else localStorage.removeItem(OUT); } catch { /* private mode */ } };

/** Ask the server for a plan. Whatever goes wrong there, the person still gets a board. */
export async function ask(sentence: string, signal?: AbortSignal): Promise<Answer> {
  const said = sentence.trim().slice(0, LIMITS.sentence);
  const until = outUntil();
  if (until) return { plan: match(said), by: 'matcher', until, why: 'device' };
  if (said && configured) {
    // One controller for Stop and the time limit. AbortSignal.any is too new for Safari before 17.4.
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 28_000), quit = () => stop.abort();
    signal?.addEventListener('abort', quit, { once: true });
    try {
      if (signal?.aborted) stop.abort();
      const res = await fetch('/api/compose', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sentence: said }),
        signal: stop.signal,
      });
      if (res.status === 503 || res.status === 404) configured = false;
      const body = (await res.json().catch(() => null)) as { plan?: unknown; left?: unknown; error?: unknown; resetsAt?: unknown } | null;
      const why = (body as { layer?: unknown } | null)?.layer;
      if (res.status === 429 && body?.error === 'limit' && typeof body.resetsAt === 'string' && (why === 'device' || why === 'network' || why === 'everyone')) {
        // Only this device's own limit follows it everywhere. A full network or a busy day may clear up on another
        // connection, or when the owner raises the limit, so the browser keeps asking.
        if (why === 'device') remember(body.resetsAt);
        return { plan: match(said), by: 'matcher', until: body.resetsAt, why };
      }
      const left = typeof body?.left === 'number' ? body.left : undefined;
      if (res.ok) {
        const plan = clean(body?.plan);
        if (plan) return { plan, by: 'claude', ...(left === undefined ? {} : { left }) };
      }
      // Claude declined or was cut off: that still counted, so say what is left.
      if (left !== undefined) return { plan: match(said), by: 'matcher', left };
    } catch (error) {
      if (signal?.aborted) throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', quit);
    }
  }
  return { plan: match(said), by: 'matcher' };
}

/** When Claude is back, in the asker's own clock: `at 5:30 AM` or `tomorrow at 5:30 AM`. */
export function backAt(until: string, now = new Date()): string {
  const at = new Date(until), time = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return at.toDateString() === now.toDateString() ? `at ${time}` : `tomorrow at ${time}`;
}

/** What to tell someone about today's allowance after an answer, or nothing when the server did not say. */
export function allowanceNote({ by, left, until, why }: Pick<Answer, 'by' | 'left' | 'until' | 'why'>): string {
  const matched = 'so this one was matched in your browser.';
  if (by === 'matcher' && until) {
    if (why === 'network') return `Claude has planned all the boards it can for this network today, ${matched} Try again ${backAt(until)}, or from another connection.`;
    if (why === 'everyone') return `Claude has planned all the boards it can for today, ${matched} It’s back ${backAt(until)}.`;
    return `You’ve used today’s boards from Claude, ${matched} Claude is back ${backAt(until)}.`;
  }
  if (left === undefined) return '';
  const more = left === 0 ? 'That was your last board from Claude for today.' : `Claude can plan ${left} more ${left === 1 ? 'board' : 'boards'} for you today.`;
  return by === 'matcher' ? `Claude couldn’t plan a board from these words, so this one was matched in your browser. ${more}` : more;
}

export const SAMPLES = ['Travel alone, get stronger, finally move out', 'A new job, real savings, less second-guessing', 'Slow down, sleep more, start reading again'];
