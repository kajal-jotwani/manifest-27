// Photo library builder. Every photo comes from Wikimedia Commons and must carry a CC0 licence
// in its own file record; anything else is refused.
//
//   node scripts/photos.mjs find "palm beach" [outDir] [offset]   search + numbered contact sheet
//   node scripts/photos.mjs build [group]                         download, crop, write webp + catalogue
import { access, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = path.join(ROOT, 'scripts/photos');
const OUT = path.join(ROOT, 'public/photos');
const API = 'https://commons.wikimedia.org/w/api.php';
const HEADERS = { 'User-Agent': 'vision-board-photo-builder/1.0 (static build script)' };
const LONG_SIDE = 1280;
const THUMB_WIDTH = 360;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// Commons is a shared, donated service. However many copies of this script run, they take turns:
// one question to the API at a time, two pictures at a time, and everybody waits when asked to pause.
let pictures = process.pid;
async function turn(kind, job, gap) {
  const TURN = path.join(tmpdir(), `vision-board-photo-builder.${kind === 'json' ? 'api' : `media-${pictures++ % 2}`}`), NEXT = `${TURN}.next`;
  for (;;) {
    try { await mkdir(TURN); break; } catch {
      const made = await stat(TURN).catch(() => null);
      if (made && Date.now() - made.mtimeMs > 90_000) await rm(TURN, { recursive: true, force: true });
      await sleep(25 + Math.random() * 50);
    }
  }
  try {
    const at = Number(await readFile(NEXT, 'utf8').catch(() => 0));
    if (at > Date.now()) await sleep(Math.min(60_000, at - Date.now()));
    const { value, pause = gap } = await job();
    await writeFile(NEXT, String(Date.now() + pause));
    return value;
  } finally {
    await rm(TURN, { recursive: true, force: true });
  }
}

async function get(url, as, tries = 8) {
  const gap = as === 'json' ? 500 : 30;
  for (let i = 0; ; i++) {
    const res = await turn(as, async () => {
      const value = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(80_000) });
      const body = !value.ok ? null : as === 'json' ? await value.json() : Buffer.from(await value.arrayBuffer());
      // The API reports a busy search as a normal page with an error inside it.
      if (body?.error) return { value: { ok: false, retry: /busy|ratelimited|maxlag|timeout|unavailable/.test(body.error.code), status: body.error.code }, pause: 1500 * (i + 1) };
      if (body) return { value: { ok: true, body } };
      const retry = [429, 500, 502, 503].includes(value.status);
      return { value: { ok: false, retry, status: value.status }, pause: retry ? (Number(value.headers.get('retry-after')) || 2 ** Math.min(i + 1, 5)) * 1000 : gap };
    }, gap);
    if (res.ok) return res.body;
    if (!res.retry || i >= tries) throw new Error(`${res.status} ${url}`);
  }
}

const query = (params) =>
  get(`${API}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params })}`, 'json');

const INFO = { prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'LicenseShortName|License|Artist' };
const isFree = (info) => /^cc0|^cc-zero/i.test(info.extmetadata?.License?.value ?? info.extmetadata?.LicenseShortName?.value ?? '');
const plain = (html = '') => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

async function find(text, dir = '/tmp/photo-find', offset = '0') {
  const data = await query({
    ...INFO, generator: 'search', gsrnamespace: '6', gsrlimit: '18', gsroffset: offset,
    gsrsearch: `${text} filetype:bitmap incategory:"CC-Zero" filew:>1400`, iiurlwidth: '330',
  });
  const pages = (data.query?.pages ?? [])
    .sort((a, b) => a.index - b.index)
    .filter((p) => p.imageinfo && isFree(p.imageinfo[0]) && p.imageinfo[0].mime === 'image/jpeg');
  if (!pages.length) return console.log('no CC0 results');
  const W = 250, H = 250, COLS = 6;
  const tiles = [];
  const thumbs = await Promise.all(pages.map((page) => get(page.imageinfo[0].thumburl).catch(() => null)));
  for (const [i, page] of pages.entries()) {
    const raw = thumbs[i];
    if (!raw) continue;
    const left = (i % COLS) * W, top = Math.floor(i / COLS) * H;
    tiles.push({ input: await sharp(raw).resize(W - 8, H - 8, { fit: 'inside' }).toBuffer(), left, top });
    tiles.push({ input: Buffer.from(`<svg width="44" height="28"><rect width="44" height="28" fill="#000"/><text x="22" y="20" font-family="Arial" font-size="18" font-weight="700" fill="#fff" text-anchor="middle">${i + 1}</text></svg>`), left, top });
    console.log(`${i + 1} | ${page.title} | ${page.imageinfo[0].width}x${page.imageinfo[0].height}`);
  }
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${text.replace(/\W+/g, '-')}-${offset}.jpg`);
  await sharp({ create: { width: W * COLS, height: H * Math.ceil(pages.length / COLS), channels: 3, background: '#fff' } })
    .composite(tiles).jpeg({ quality: 78 }).toFile(file);
  console.log(`sheet: ${file}`);
}

/** The largest rectangle of the wanted shape that keeps the focus point in view. */
function cropBox(w, h, ratio, fx, fy) {
  const cw = Math.round(Math.min(w, h / ratio)), ch = Math.round(Math.min(h, w * ratio));
  const at = (size, crop, f) => Math.round(Math.min(size - crop, Math.max(0, size * f - crop / 2)));
  return { left: at(w, cw, fx), top: at(h, ch, fy), width: cw, height: ch };
}

const exists = (file) => access(file).then(() => true, () => false);

/** File records for many titles at once, fifty to a request. */
async function lookUp(titles) {
  const found = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const asked = titles.slice(i, i + 50), { query: answer } = await query({ ...INFO, titles: asked.join('|'), iiurlwidth: '1920' });
    const renamed = new Map((answer.normalized ?? []).map((n) => [n.from, n.to])), pages = new Map(answer.pages.map((p) => [p.title, p.imageinfo?.[0]]));
    for (const title of asked) found.set(title, pages.get(renamed.get(title) ?? title));
  }
  return found;
}

async function build(only) {
  await mkdir(path.join(OUT, 't'), { recursive: true });
  const files = (await readdir(SOURCES)).filter((f) => f.endsWith('.json')).sort();
  const catalogue = [];
  const before = new Map(JSON.parse(await readFile(path.join(ROOT, 'src/data/photos.json'), 'utf8').catch(() => '[]')).map((p) => [p.id, p]));
  for (const file of files) {
    const wants = JSON.parse(await readFile(path.join(SOURCES, file), 'utf8')), missing = [];
    if (!only || file === `${only}.json`) for (const want of wants) if (!(await exists(path.join(OUT, `${want.id}.webp`)))) missing.push(want.title);
    const found = await lookUp(missing);
    for (const want of wants) {
      const big = path.join(OUT, `${want.id}.webp`), small = path.join(OUT, 't', `${want.id}.webp`);
      const ratio = want.ratio ?? 1.25, fx = want.fx ?? 0.5, fy = want.fy ?? 0.5;
      if ((!only || file === `${only}.json`) && !(await exists(big))) {
        const info = found.get(want.title);
        if (!info) throw new Error(`${want.id}: not found: ${want.title}`);
        if (!isFree(info)) throw new Error(`${want.id}: not CC0: ${want.title}`);
        const raw = await get(info.width > 1920 ? info.thumburl : info.url);
        const { data, info: size } = await sharp(raw).rotate().toBuffer({ resolveWithObject: true });
        const cut = sharp(await sharp(data).extract(cropBox(size.width, size.height, ratio, fx, fy)).toBuffer());
        await cut.clone().resize({ width: LONG_SIDE, height: LONG_SIDE, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78, effort: 5 }).toFile(big);
        await cut.clone().resize({ width: THUMB_WIDTH, withoutEnlargement: true }).webp({ quality: 70, effort: 5 }).toFile(small);
        await writeFile(path.join(SOURCES, '.cache.' + want.id), JSON.stringify({ page: info.descriptionurl, by: plain(info.extmetadata?.Artist?.value) }));
        console.log(`built ${want.id}`);
      }
      if (!(await exists(big))) continue;
      const meta = await sharp(big).metadata();
      const { dominant: d } = await sharp(small).stats();
      const note = JSON.parse(await readFile(path.join(SOURCES, '.cache.' + want.id), 'utf8').catch(() => '{}'));
      catalogue.push({
        id: want.id, kind: want.kind, name: want.name, tags: want.tags,
        a: +(meta.height / meta.width).toFixed(4),
        tint: '#' + [d.r, d.g, d.b].map((v) => v.toString(16).padStart(2, '0')).join(''),
        page: note.page ?? before.get(want.id)?.page ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(want.title.replace(/ /g, '_'))}`,
        by: note.by || before.get(want.id)?.by || 'Unknown',
      });
    }
  }
  if (!only) {
    await mkdir(path.join(ROOT, 'src/data'), { recursive: true });
    await writeFile(path.join(ROOT, 'src/data/photos.json'), '[\n' + catalogue.map((p) => '  ' + JSON.stringify(p)).join(',\n') + '\n]\n');
    // The server function reads its own small copy, so it never depends on the browser bundle.
    await writeFile(path.join(ROOT, 'api/_lib/catalogue.js'), `// Written by scripts/photos.mjs. Do not edit.\nexport const PHOTOS = ${JSON.stringify(catalogue.map((p) => [p.id, p.kind, p.name, p.tags]), null, 0).replaceAll('],[', '],\n[')};\n`);
    await writeFile(path.join(ROOT, 'CREDITS.md'), `# Photo credits\n\nThe ${catalogue.length} photos in the library are in the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Each one was taken from Wikimedia Commons, where its own page carries that licence. Nobody asks for credit, and they all deserve it.\n\nThis file is written by \`scripts/photos.mjs\`.\n\n| Photo | Taken by | Source |\n| --- | --- | --- |\n${catalogue.map((p) => `| ${p.name} (\`${p.id}\`) | ${p.by.replaceAll('|', '/')} | [Commons page](${p.page.replaceAll('(', '%28').replaceAll(')', '%29')}) |`).join('\n')}\n`);
    console.log(`catalogue: ${catalogue.length} photos`);
  }
}

const [command, ...args] = process.argv.slice(2);
if (command === 'find') await find(...args);
else if (command === 'build') await build(args[0]);
else console.log('usage: photos.mjs find "<words>" [dir] [offset] | build [group]');
