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
});
