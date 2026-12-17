import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Runs the Vercel function in api/ while developing, so `npm run dev` is the whole app. */
const api = (): Plugin => ({
  name: 'local-api',
  configureServer(server) {
    // Only the server code below sees this. Nothing without a VITE_ prefix reaches the browser.
    const key = loadEnv(server.config.mode, server.config.root, 'ANTHROPIC_').ANTHROPIC_API_KEY;
    if (key) process.env.ANTHROPIC_API_KEY = key;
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
  plugins: [react(), api()],
  server: { port: 5173 },
  build: { target: 'es2022' },
  test: { include: ['test/**/*.test.ts'] },
});
