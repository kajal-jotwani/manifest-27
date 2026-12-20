/**
 * What search engines, answer engines and link previews read. Only the build uses this file: it writes a page
 * for each address with its own head, plain-HTML copy and structured data, plus the sitemap and llms.txt.
 * Everything is made from the same data the app shows, so the two never drift apart.
 */
import { FAQ } from '../data/faq';
import { LAYOUT_NAMES, TEMPLATES } from '../data/templates';
import { FORMATS, SHEET_IDS, SHEETS } from '../engine/formats';

export const SITE = 'https://manifests.live';
const NAME = 'Manifest 2027';
const CREDITS = 'https://github.com/kajal-jotwani/manifest-27/blob/main/CREDITS.md';

export interface Page {
  id: 'home' | 'templates' | 'board';
  /** The address people visit, and the file the build writes for it. */
  path: string;
  file: string;
  title: string;
  description: string;
  /** What a link preview says, when it should differ from the page's own title and description. */
  share?: { title: string; description: string };
  index: boolean;
}

export const PAGES: Page[] = [
  {
    id: 'home', path: '/', file: 'index.html', index: true,
    title: `${NAME}: make a free vision board for 2027`,
    description: 'Make a free 2027 vision board. Pick a template or describe your year, add your photos, and save it as a phone wallpaper, a story or a printable poster.',
    share: { title: `${NAME}: put your year on the wall`, description: 'Make a free 2027 vision board in your browser. Pick a template, add your photos, and save it as a wallpaper, a story or a poster you can print.' },
  },
  {
    id: 'templates', path: '/templates', file: 'templates.html', index: true,
    title: `Vision board templates for 2027 · ${NAME}`,
    description: `${TEMPLATES.length} free 2027 vision board templates, from travel and slow living to career and city nights. Pick one, swap in your own photos and save it.`,
  },
  {
    // Shared boards open here, and so does every board's own address, which on someone else's device opens a fresh board.
    // So the preview invites people in without promising a particular board.
    id: 'board', path: '/board', file: 'board.html', index: false,
    title: `Board editor · ${NAME}`,
    description: 'Arrange your 2027 vision board: move, resize and swap every picture and word, then save it as a wallpaper, a story or a poster.',
    share: { title: `A 2027 vision board, made on ${NAME}`, description: 'Make your own in a few minutes: pick a template, add your photos, and save it as a wallpaper or a poster. Free, no sign-up.' },
  },
];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const url = (path: string) => (path === '/' ? `${SITE}/` : `${SITE}${path}`);
const SIZES = (['phone', 'laptop', 'story', 'pin'] as const).map((f) => `${FORMATS[f].name} (${FORMATS[f].dim})`);
const PAPER = SHEET_IDS.map((s) => SHEETS[s].name).join(', ').replace(/, ([^,]+)$/, ' or $1');

/** Swaps one tag's content in the head. Each tag must be there exactly once, or the build stops. */
function swap(html: string, pattern: RegExp, value: string): string {
  const found = html.match(new RegExp(pattern.source, 'g'));
  if (found?.length !== 1) throw new Error(`seo: expected one ${pattern.source} in index.html, found ${found?.length ?? 0}`);
  return html.replace(pattern, (_, before: string, after: string) => `${before}${esc(value)}${after}`);
}

/** The head of index.html, rewritten for one page. */
export function pageHtml(html: string, page: Page): string {
  const share = page.share ?? page;
  const tags: [RegExp, string][] = [
    [/(<title>)[^<]*(<\/title>)/, page.title],
    [/(<meta name="description" content=")[^"]*(" \/>)/, page.description],
    [/(<meta name="robots" content=")[^"]*(" \/>)/, page.index ? 'index, follow, max-image-preview:large' : 'noindex, follow'],
    [/(<link rel="canonical" href=")[^"]*(" \/>)/, url(page.path)],
    [/(<meta property="og:url" content=")[^"]*(" \/>)/, url(page.path)],
    [/(<meta property="og:title" content=")[^"]*(" \/>)/, share.title],
    [/(<meta property="og:description" content=")[^"]*(" \/>)/, share.description],
    [/(<meta name="twitter:title" content=")[^"]*(" \/>)/, share.title],
    [/(<meta name="twitter:description" content=")[^"]*(" \/>)/, share.description],
  ];
  return tags.reduce((h, [pattern, value]) => swap(h, pattern, value), html);
}

const ROOT = '<div id="root"></div>';

/** index.html as the build serves it for one page: its head, its plain-HTML copy and its structured data. */
export function fill(html: string, page: Page): string {
  if (!html.includes(ROOT) || !html.includes('</head>')) throw new Error('seo: index.html lost its <div id="root"></div> or </head>');
  return pageHtml(html, page).replace('</head>', `  ${structuredData(page)}\n  </head>`).replace(ROOT, `<div id="root">\n    ${crawlerHtml(page)}\n    </div>`);
}

const templateList = () => `<ul>${TEMPLATES.map((t) => `<li><strong>${esc(t.name)}</strong>: ${esc(t.alt)}. ${esc(LAYOUT_NAMES[t.layout])}, ${t.photos.length} pictures.</li>`).join('')}</ul>`;

/** What each page says, as plain HTML: the same words the app shows on that screen. */
const BODIES: Record<Page['id'], () => string> = {
  home: () => `<h1>Put your 2027 on the wall.</h1>
        <p>${NAME} is a free vision board maker that works in your browser. Pick a template, drag in your own pictures, and save it as a wallpaper, a story or a poster you can print. No account, no sign-up.</p>
        <h2>No idea yet? Start with one sentence.</h2>
        <p>Tell the AI how you want the year to feel, for example “Travel alone, get stronger, finally move out”. It finds a picture for each wish, writes your words on top, and arranges the whole board. You can still move every piece.</p>
        <h2>Pick one, then wreck it.</h2>
        <p>Swap the pictures, peel off the words, change the paper. <a href="/templates">See all ${TEMPLATES.length} templates</a>.</p>
        ${templateList()}
        <h2>See it every time you unlock.</h2>
        <p>Make the board once. It rearranges to fit each size, so nothing important gets cropped: ${esc(SIZES.join(', '))}.</p>
        <h2>Or do it with real scissors.</h2>
        <p>Print your finished board at exact ${esc(PAPER)} size as a PDF, or print an empty sheet and fill it with your own cuttings.</p>
        <h2>Questions people ask</h2>
        ${FAQ.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}`,
  templates: () => `<h1>Start with a board you already love.</h1>
        <p>Pick a template, swap in your own pictures and words, and keep what feels like your year.</p>
        <h2>${TEMPLATES.length} vision board templates</h2>
        ${templateList()}
        <h2>Or start with an empty board.</h2>
        <p>Choose where it will live: ${esc(SIZES.join(', '))}, or a ${esc(PAPER)} sheet to print. You can change the size later and the board re-fits.</p>`,
  board: () => `<h1>Board editor</h1>
        <p>Move, resize and turn every picture and word, add your own photos, change the paper, then save your board as a wallpaper, a story, a pin or a PDF poster.</p>
        <p><a href="/templates">Start from a template</a> or <a href="/">describe your year in one sentence</a>.</p>`,
};

/**
 * The page as plain HTML, for crawlers and answer engines that do not run JavaScript. It sits inside #root,
 * out of sight, and React replaces it as soon as the app starts.
 */
export function crawlerHtml(page: Page): string {
  return `<div class="crawl">
      <header><a href="/">${NAME}</a> · <a href="/templates">Templates</a> · <a href="/board">Open the editor</a></header>
      <main>
        ${BODIES[page.id]()}
      </main>
      <footer><p>Photos are public domain (CC0), from Wikimedia Commons. <a href="${CREDITS}">See who took them</a>.</p></footer>
    </div>`;
}

const WEBSITE = { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: NAME, description: PAGES[0]!.description, inLanguage: 'en' };
const APP = {
  '@type': 'WebApplication', '@id': `${SITE}/#app`, name: NAME, url: `${SITE}/`, description: PAGES[0]!.description,
  applicationCategory: 'DesignApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript', inLanguage: 'en',
  isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  image: `${SITE}/og.jpg`, screenshot: `${SITE}/og.jpg`,
  featureList: [`${TEMPLATES.length} vision board templates`, 'Build a board from one sentence with AI', 'Add your own photos, kept on your device', ...SIZES.map((s) => `Save as ${s}`), `Print as a PDF at ${PAPER} size`],
};

/** Structured data for one page. The questions and answers go only on the home page, where people can read them. */
export function structuredData(page: Page): string {
  const graph: object[] = [WEBSITE, APP];
  if (page.id === 'home') graph.push({ '@type': 'FAQPage', '@id': `${SITE}/#faq`, url: `${SITE}/`, mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  if (page.id === 'templates') {
    graph.push({
      '@type': 'CollectionPage', '@id': `${SITE}/templates#page`, url: url(page.path), name: page.title, description: page.description, isPartOf: { '@id': `${SITE}/#website` }, inLanguage: 'en',
      mainEntity: { '@type': 'ItemList', numberOfItems: TEMPLATES.length, itemListElement: TEMPLATES.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, description: t.alt })) },
    });
  }
  // "<" is escaped so no text can close the script tag early.
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;
}

/** No <lastmod>: a build date would claim every page changed on every deploy, and search engines learn to ignore it. */
export function sitemap(): string {
  const urls = PAGES.filter((p) => p.index).map((p) => `  <url><loc>${url(p.path)}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** A plain-text summary for AI assistants, following llmstxt.org. */
export function llms(): string {
  const templates = TEMPLATES.map((t) => `- ${t.name}: ${t.alt}. ${LAYOUT_NAMES[t.layout]}, ${t.photos.length} pictures.`).join('\n');
  const faq = FAQ.map(([q, a]) => `### ${q}\n\n${a}`).join('\n\n');
  return `# ${NAME}

> ${NAME} (${SITE}) is a free vision board maker for 2027 that works in the browser, with no account. Pick a template or describe your year in one sentence, add your own photos, and save the board as a phone or laptop wallpaper, a story, a pin, or a PDF poster to print.

## Pages

- [Home](${SITE}/): make a board from a template or from one sentence, and see every size it can be saved at.
- [Templates](${SITE}/templates): all ${TEMPLATES.length} vision board templates, to filter and open.
- [Editor](${SITE}/board): move, resize and swap every picture and word, then save or share the board.

## Templates

${templates}

## Sizes

${SIZES.map((s) => `- ${s}`).join('\n')}
- Print: a PDF at exact ${PAPER} size

## Questions people ask

${faq}

## Credits

Every library picture is public domain (CC0), from Wikimedia Commons: ${CREDITS}
`;
}
