# Manifest 2027

A vision board maker. Pick a template, drag in your own pictures, and save the board as a wallpaper, a story, a pin or a poster at exact paper size.

- **Nobody starts from a blank page.** Twelve templates, a library of real photos, and an Ask AI box that turns one sentence into a board.
- **Made once, fits everywhere.** The same board re-arranges itself for a phone, a laptop, a story, a pin and paper.
- **It can leave the screen.** Print the board, an empty sheet to fill by hand, or every picture on its own with a line to cut along.

## Run it

Needs Node 20.19 or newer.

```bash
npm install
npm run dev
```

`npm test` runs the tests and `npm run build` makes the site in `dist/`.

## Turn on Claude for Ask AI

Ask AI works without any setup: a matcher in the browser reads the sentence and builds a board from the library. With an Anthropic API key, Claude plans the board instead.

1. Create a key in the [Claude Console](https://platform.claude.com/), and set a monthly spend limit there.
2. Add it to the Vercel project as `ANTHROPIC_API_KEY`, then redeploy. For local work, copy `.env.example` to `.env.local` and put it there. Git ignores that file.
3. Connect a Redis database so the daily limits below hold across all of Vercel's servers: in the Vercel project, **Storage → Create Database → Upstash for Redis** (the free plan is plenty), connected to Production. Vercel adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` by itself. Redeploy.

The key is only read on the server, in `api/compose.js`. Requests are capped in length and refused from other sites. Each question is then counted three ways (see `api/_lib/limits.js`):

| Limit | Default | Variable | What it stops |
| --- | --- | --- | --- |
| Each device | 3 a day | `AI_PER_DEVICE` | One person using it all up. A cookie names the device. |
| Each network | 10 a day | `AI_PER_NETWORK` | Starting over by clearing cookies or opening a private window. |
| Everyone | 200 a day | `AI_PER_DAY` | A big bill: it is the most one day can cost, however many addresses someone has. |

Days are UTC days. Past a limit, the browser's matcher makes the board and the person is told when Claude is back. To let them ask you for more, make a form (a Google Form works: ask what they want to make, and for an email if you want to reply) and add its link as `AI_REQUEST_FORM_URL`; the message then carries an **Ask for more** button. Only `https://` links are used. A question turned away costs nothing, and one that failed on Claude's side before it wrote anything is not counted. Without Redis each server instance counts on its own, which is looser. With Redis connected but failing, Claude pauses and the matcher answers, so breaking Redis never lifts the limits. The spend limit in the Claude Console stays the last safety net either way.

## How it is put together

| Folder | What it does |
| --- | --- |
| `src/engine` | The board itself: pure functions that take a board and return a new one. The grid packer, the collage and polaroid layouts, and moving a board between sizes. No browser needed, so it is easy to test. |
| `src/paint` | One painter for everything. Cards in the editor, gallery pictures, downloads and prints all come from the same code, so what you see is what you save. |
| `src/ask` | Turns a sentence into a plan, and a plan into a board. Plans from the server are checked as strictly as plans from anywhere else. |
| `src/output` | Exact-pixel pictures, PDFs at exact paper size, sharing, and boards packed into a link. |
| `src/store` | Undo and redo, and the shelf of boards kept in this browser. |
| `src/screens` | Home, Templates and the editor. |
| `api` | The one server function. |

### The grid

Photos are split into columns. Each column is exactly as tall as the board, which fixes how wide it wants to be, and one shared factor then makes all the columns exactly as wide as the board. That factor is the only cropping there is. The packer searches for the split where it is closest to 1.

## Where boards live

Boards and uploaded pictures are kept in the browser (IndexedDB) and never uploaded. Clearing site data deletes them. A copied link carries the whole board after the `#`, so it is never sent to a server either. Uploaded pictures are too big for a link and stay on the device.

## Photos

Every library photo is public domain (CC0) from Wikimedia Commons. See [CREDITS.md](CREDITS.md).

To add one, put its Commons title in a file in `scripts/photos/` and run `npm run photos`. The script refuses anything whose own page does not say CC0.

## Licence

The code is [MIT](LICENSE).
