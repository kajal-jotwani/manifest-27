import { match } from './match';
import { clean, LIMITS, type Plan } from './plan';

export interface Answer {
  plan: Plan;
  by: 'claude' | 'matcher';
}

let configured = true;

/** Ask the server for a plan. Whatever goes wrong there, the person still gets a board. */
export async function ask(sentence: string, signal?: AbortSignal): Promise<Answer> {
  const said = sentence.trim().slice(0, LIMITS.sentence);
  if (said && configured) {
    try {
      const timeout = AbortSignal.timeout(28_000);
      const res = await fetch('/api/compose', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sentence: said }),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (res.status === 503 || res.status === 404) configured = false;
      if (res.ok) {
        const plan = clean(((await res.json()) as { plan?: unknown }).plan);
        if (plan) return { plan, by: 'claude' };
      }
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  return { plan: match(said), by: 'matcher' };
}

export const SAMPLES = ['Travel alone, get stronger, finally move out', 'A new job, real savings, less second-guessing', 'Slow down, sleep more, start reading again'];
