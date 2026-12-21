import { afterEach, describe, expect, it, vi } from 'vitest';
import { match } from '../src/ask/match';

const plan = match('travel');

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.resetModules(); });

describe('asking the server', () => {
  it('still asks Claude where AbortSignal.any does not exist (Safari before 17.4)', async () => {
    const any = AbortSignal.any;
    // @ts-expect-error: the older browsers this stands for do not have it
    delete AbortSignal.any;
    try {
      const fetch = vi.fn(async () => new Response(JSON.stringify({ plan }), { status: 200, headers: { 'content-type': 'application/json' } }));
      vi.stubGlobal('fetch', fetch);
      const { ask } = await import('../src/ask/client');
      const answer = await ask('travel', new AbortController().signal);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(answer.by).toBe('claude');
    } finally {
      AbortSignal.any = any;
    }
  });
  it('lets Stop end the request, and the matcher does not answer for it', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_done, fail) => init.signal!.addEventListener('abort', () => fail(new DOMException('stopped', 'AbortError'))))));
    const { ask } = await import('../src/ask/client');
    const stop = new AbortController(), asked = ask('travel', stop.signal);
    stop.abort();
    await expect(asked).rejects.toThrow('stopped');
  });
  it('falls back to the matcher when the time runs out', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_done, fail) => init.signal!.addEventListener('abort', () => fail(new DOMException('late', 'AbortError'))))));
      const { ask } = await import('../src/ask/client');
      const asked = ask('travel');
      await vi.advanceTimersByTimeAsync(28_000);
      expect((await asked).by).toBe('matcher');
    } finally {
      vi.useRealTimers();
    }
  });
  it('passes on how many are left, and once the day is used up says when Claude is back and stops asking', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
    const until = new Date(Date.now() + 3_600_000).toISOString();
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ plan, left: 1 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'limit', layer: 'device', resetsAt: until }), { status: 429 }));
    vi.stubGlobal('fetch', fetch);
    const { ask, allowanceNote } = await import('../src/ask/client');
    const first = await ask('travel');
    expect(first).toMatchObject({ by: 'claude', left: 1 });
    expect(allowanceNote(first)).toBe('Claude can plan 1 more board for you today.');
    const second = await ask('travel');
    expect(second).toMatchObject({ by: 'matcher', until });
    expect(allowanceNote(second)).toMatch(/^You’re out of AI boards for today, so this one was matched in your browser\. Claude is back (tomorrow )?at /);
    const third = await ask('travel');
    expect(third).toMatchObject({ by: 'matcher', until });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('says so when Claude failed, but says nothing about Claude on a site with no key', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'no_plan' }), { status: 502 }))
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'not_configured' }), { status: 503 }));
    vi.stubGlobal('fetch', fetch);
    const { ask, aiReady } = await import('../src/ask/client');
    expect(await ask('travel')).toMatchObject({ by: 'matcher', failed: true });
    expect(await ask('travel')).toMatchObject({ by: 'matcher', failed: true });
    expect(await ask('travel')).toEqual({ plan, by: 'matcher' });
    expect(aiReady()).toBe(false);
    expect(await ask('travel')).toEqual({ plan, by: 'matcher' });
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it('passes on the owner’s request form, keeps offering it while out, and ignores anything but https', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
    const until = new Date(Date.now() + 3_600_000).toISOString();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ error: 'limit', layer: 'device', resetsAt: until, more: 'https://forms.gle/abc' }), { status: 429 })));
    const { ask, aiReady } = await import('../src/ask/client');
    expect(aiReady()).toBe(true);
    expect(await ask('travel')).toMatchObject({ by: 'matcher', why: 'device', more: 'https://forms.gle/abc' });
    expect(aiReady()).toBe(false);
    expect(await ask('travel')).toMatchObject({ by: 'matcher', more: 'https://forms.gle/abc' });
    vi.resetModules();
    store.clear();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ error: 'limit', layer: 'network', resetsAt: until, more: 'javascript:alert(1)' }), { status: 429 })));
    const again = await import('../src/ask/client');
    expect(await again.ask('travel')).not.toHaveProperty('more');
  });
  it('does not blame the person for a full network or a busy day, and keeps asking', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
    const until = new Date(Date.now() + 3_600_000).toISOString();
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'limit', layer: 'network', resetsAt: until }), { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'limit', layer: 'everyone', resetsAt: until }), { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'no_plan', left: 0 }), { status: 502 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'busy' }), { status: 429 }));
    vi.stubGlobal('fetch', fetch);
    const { ask, allowanceNote } = await import('../src/ask/client');
    const network = await ask('travel');
    expect(allowanceNote(network)).toMatch(/^Claude has planned all the boards it can for this network today.*another connection\.$/);
    const everyone = await ask('travel');
    expect(allowanceNote(everyone)).toMatch(/^Claude has planned all the boards it can for today, so/);
    const refused = await ask('travel');
    expect(refused).toMatchObject({ by: 'matcher', left: 0 });
    expect(allowanceNote(refused)).toBe('Claude couldn’t plan a board from these words, so this one was matched in your browser. That was your last board from Claude for today.');
    const busy = await ask('travel');
    expect(busy).toEqual({ plan, by: 'matcher', failed: true });
    expect(allowanceNote(busy)).toBe('Claude couldn’t be reached just now, so this board was matched in your browser. Try again in a moment.');
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(store.size).toBe(0);
  });
});
