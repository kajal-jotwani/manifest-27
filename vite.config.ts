import react from '@vitejs/plugin-react';
import { loadEnv, runnerImport, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

type Seo = typeof import('./src/seo/pages');
const SEO = '/src/seo/pages.ts';

/**
 * Writes one page per address, each with its own head, plain-HTML copy and structured data, plus the sitemap
 * and llms.txt (see src/seo/pages.ts). That file is loaded when needed rather than imported, so editing the
 * app's data does not restart the dev server.
 */
const seo = (): Plugin => {
  let root = process.cwd();
  return {
  name: 'seo',
  enforce: 'post',
  configResolved(config) { root = config.root; },
  async transformIndexHtml(html, { server, originalUrl }) {
    if (!server) return html; // The build fills every page at once, below.
    const { PAGES, fill } = (await server.ssrLoadModule(SEO)) as Seo;
    const path = new URL(originalUrl ?? '/', 'http://x').pathname;
    return fill(html, PAGES.find((p) => p.path !== '/' && path.startsWith(p.path)) ?? PAGES[0]!);
  },
  async generateBundle(_, bundle) {
    const home = bundle['index.html'];
    if (home?.type !== 'asset') throw new Error('seo: the build made no index.html');
    const { module: m } = await runnerImport<Seo>(SEO, { root, configFile: false, logLevel: 'silent' });
    const html = String(home.source);
    for (const page of m.PAGES) {
      if (page.file === 'index.html') home.source = m.fill(html, page);
      else this.emitFile({ type: 'asset', fileName: page.file, source: m.fill(html, page) });
    }
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: m.sitemap() });
    this.emitFile({ type: 'asset', fileName: 'llms.txt', source: m.llms() });
  },
  };
};

/** Runs the Vercel function in api/ while developing, so `npm run dev` is the whole app. */
const api = (): Plugin => ({
  name: 'local-api',
  configureServer(server) {
    // Only the server code below sees this. Nothing without a VITE_ prefix reaches the browser.
    // A restart after editing .env.local runs this again in the same process. loadEnv prefers process.env to the
    // files, so first put back what the shell had before the last run: then an edited or removed setting takes effect.
    const kept = globalThis as { manifestEnv?: Record<string, string | undefined> };
    for (const [name, before] of Object.entries(kept.manifestEnv ?? {})) if (before === undefined) delete process.env[name]; else process.env[name] = before;
    kept.manifestEnv = {};
    // Vitest runs this hook too, and tests must never count against (or write to) a real Redis.
    const env = process.env.VITEST ? {} : loadEnv(server.config.mode, server.config.root, ['ANTHROPIC_', 'AI_', 'KV_REST_', 'UPSTASH_REDIS_']);
    for (const [name, value] of Object.entries(env)) {
      if (!value || !/^(ANTHROPIC_API_KEY|AI_PER_|AI_REQUEST_FORM_URL$|KV_REST_API_(URL|TOKEN)$|UPSTASH_REDIS_REST_)/.test(name)) continue;
      kept.manifestEnv[name] = process.env[name];
      process.env[name] = value;
    }
    server.middlewares.use('/api/compose', (req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', async () => {
        const { POST } = (await server.ssrLoadModule('/api/compose.js')) as { POST: (r: Request) => Promise<Response> };
        const headers = Object.entries(req.headers).flatMap(([k, v]): [string, string][] => (typeof v === 'string' ? [[k, v]] : []));
        const answer = req.method === 'POST' ? await POST(new Request(`http://${req.headers.host}/api/compose`, { method: 'POST', headers, body: Buffer.concat(chunks) })) : new Response(null, { status: 405 });
        res.statusCode = answer.status;
        answer.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(await answer.text());
      });
    });
  },
});

export default defineConfig({
  plugins: [react(), api(), seo()],
  server: { port: 5173 },
  build: { target: 'es2022' },
  test: { include: ['test/**/*.test.ts'] },
});
