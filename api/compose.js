// POST /api/compose  { "sentence": "Travel alone, get stronger" }  ->  { "plan": { ... } }
// The sentence may also be a list of wishes, one per line.
//
// Plain JavaScript on purpose: the function runs as it is written here, with no build step.
// Without ANTHROPIC_API_KEY it answers 503, and the browser uses its built-in matcher instead.
import Anthropic from '@anthropic-ai/sdk';
import { PHOTOS } from './_lib/catalogue.js';
import { schema, system } from './_lib/prompt.js';

const MODEL = 'claude-opus-5-5';
const LONGEST = 1200;
const PER_MINUTE = 6;

/** Best effort only: each server instance counts for itself. A spend limit in the Claude Console is the real guard. */
const recent = new Map();
function tooMany(who, now = Date.now()) {
  const hits = (recent.get(who) ?? []).filter((t) => now - t < 60_000);
  hits.push(now);
  recent.set(who, hits);
  if (recent.size > 5000) recent.delete(recent.keys().next().value);
  return hits.length > PER_MINUTE;
}

const answer = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Browsers always say where a cross-site POST came from, so other sites cannot spend this key. */
function fromElsewhere(request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? new URL(request.url).host);
  } catch {
    return true;
  }
}

const KNOWN = new Set(PHOTOS.map(([id]) => id));
const list = (v) => (Array.isArray(v) ? v : []);
const short = (v, length) => (typeof v === 'string' ? v.slice(0, length) : '');

/** Only a plan ever leaves this function, whatever the sentence talked the model into. The browser checks it again. */
function onlyThePlan(raw) {
  return {
    name: short(raw?.name, 60), layout: short(raw?.layout, 12), paper: short(raw?.paper, 7),
    photos: list(raw?.photos).filter((id) => KNOWN.has(id)).slice(0, 24),
    cards: list(raw?.cards).slice(0, 4).map((id) => short(id, 12)),
    words: list(raw?.words).slice(0, 6).map((w) => ({ text: short(w?.text, 80), style: short(w?.style, 12), photo: short(w?.photo, 40), find: short(w?.find, 60) })),
    finds: list(raw?.finds).slice(0, 3).map((f) => short(f, 60)),
  };
}

export async function POST(request) {
  if (!process.env.ANTHROPIC_API_KEY) return answer(503, { error: 'not_configured' });
  if (fromElsewhere(request)) return answer(403, { error: 'forbidden' });
  if (tooMany(request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown')) return answer(429, { error: 'slow_down' });

  const body = await request.json().catch(() => null);
  const sentence = typeof body?.sentence === 'string' ? body.sentence.replace(/[<>]/g, ' ').trim().slice(0, LONGEST) : '';
  if (!sentence) return answer(400, { error: 'no_sentence' });

  try {
    const client = new Anthropic({ timeout: 26_000, maxRetries: 0 });
    const message = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 6000,
      // If a safety classifier declines, the API retries on a fallback model inside the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [{ type: 'text', text: system(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: `The year they want, in their own words:\n<sentence>\n${sentence}\n</sentence>` }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: schema() } },
    }, { signal: request.signal });
    if (message.stop_reason !== 'end_turn') return answer(502, { error: 'no_plan' });
    const said = message.content.findLast((block) => block.type === 'text');
    return answer(200, { plan: onlyThePlan(JSON.parse(said?.text ?? '')) });
  } catch (error) {
    // The person pressed Stop or left the page.
    if (request.signal?.aborted) return answer(499, { error: 'stopped' });
    if (error instanceof Anthropic.RateLimitError) return answer(429, { error: 'slow_down' });
    // Only the kind of failure is logged, never what the person wrote.
    console.error('compose failed:', error instanceof Anthropic.APIError ? `${error.name} ${error.status ?? ''}` : error?.name);
    return answer(502, { error: 'no_plan' });
  }
}
