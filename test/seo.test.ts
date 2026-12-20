import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FAQ } from '../src/data/faq';
import { TEMPLATES } from '../src/data/templates';
import { crawlerHtml, fill, llms, PAGES, pageHtml, SITE, sitemap, structuredData } from '../src/seo/pages';

const INDEX = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const one = (html: string, pattern: RegExp) => {
  const found = [...html.matchAll(new RegExp(pattern.source, 'g'))];
  expect(found, pattern.source).toHaveLength(1);
  return found[0]![1]!;
};

describe('each page tells crawlers and link previews what it is', () => {
  for (const page of PAGES) {
    it(page.path, () => {
      const html = fill(INDEX, page), address = page.path === '/' ? `${SITE}/` : `${SITE}${page.path}`;
      expect(one(html, /<title>([^<]*)<\/title>/)).toBe(page.title);
      expect(one(html, /<link rel="canonical" href="([^"]*)"/)).toBe(address);
      expect(one(html, /<meta property="og:url" content="([^"]*)"/)).toBe(address);
      expect(one(html, /<meta name="robots" content="([^"]*)"/)).toBe(page.index ? 'index, follow, max-image-preview:large' : 'noindex, follow');
      expect(one(html, /<meta name="description" content="([^"]*)"/).length).toBeLessThanOrEqual(160);
      for (const tag of ['og:title', 'og:description']) expect(one(html, new RegExp(`<meta property="${tag}" content="([^"]+)"`))).toBeTruthy();
      for (const tag of ['twitter:title', 'twitter:description']) expect(one(html, new RegExp(`<meta name="${tag}" content="([^"]+)"`))).toBeTruthy();
      // The preview picture has to be an absolute https address, at the size every platform crops from.
      expect(one(html, /<meta property="og:image" content="([^"]*)"/)).toBe(`${SITE}/og.jpg`);
      expect(one(html, /<meta name="twitter:image" content="([^"]*)"/)).toBe(`${SITE}/og.jpg`);
      expect(one(html, /<meta property="og:image:width" content="([^"]*)"/)).toBe('1200');
      expect(one(html, /<meta property="og:image:height" content="([^"]*)"/)).toBe('630');
    });
  }

  it('a page that loses a tag stops the build instead of shipping without it', () => {
    expect(() => pageHtml(INDEX.replace(/<link rel="canonical"[^>]*>/, ''), PAGES[0]!)).toThrow(/canonical/);
  });

  it('quotes and ampersands cannot break out of a tag', () => {
    const html = pageHtml(INDEX, { ...PAGES[1]!, title: 'A "big" year & more <b>', description: 'x"><script>' });
    expect(html).toContain('<title>A &quot;big&quot; year &amp; more &lt;b&gt;</title>');
    expect(html).not.toContain('x"><script>');
  });
});

const ld = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!) as { '@graph': { '@type': string; [k: string]: unknown }[] });
const types = (html: string) => ld(html).flatMap((d) => d['@graph'].map((n) => n['@type']));
const byId = (id: string) => PAGES.find((p) => p.id === id)!;

describe('what crawlers that do not run JavaScript read', () => {
  it('each page has one h1, its own words, and one block of structured data', () => {
    for (const page of PAGES) {
      const html = fill(INDEX, page);
      expect(html.match(/<h1>/g), page.id).toHaveLength(1);
      expect(ld(html), page.id).toHaveLength(1);
      expect(html.match(/class="crawl"/g), page.id).toHaveLength(1);
    }
    expect(crawlerHtml(byId('home'))).toContain('<h1>Put your 2027 on the wall.</h1>');
    expect(crawlerHtml(byId('templates'))).toContain('<h1>Start with a board you already love.</h1>');
    expect(crawlerHtml(byId('board'))).toContain('<h1>Board editor</h1>');
  });

  it('the home page names every template and answers every question; the templates page names every template', () => {
    for (const t of TEMPLATES) for (const id of ['home', 'templates']) expect(crawlerHtml(byId(id))).toContain(t.name);
    for (const [q] of FAQ) expect(crawlerHtml(byId('home'))).toContain(q);
    for (const [q] of FAQ) expect(crawlerHtml(byId('templates'))).not.toContain(q);
  });

  it('the questions and answers are marked up only where people can read them, with the same words', () => {
    expect(types(fill(INDEX, byId('home')))).toEqual(['WebSite', 'WebApplication', 'FAQPage']);
    expect(types(fill(INDEX, byId('templates')))).toEqual(['WebSite', 'WebApplication', 'CollectionPage']);
    expect(types(fill(INDEX, byId('board')))).toEqual(['WebSite', 'WebApplication']);
    const graph = ld(structuredData(byId('home')))[0]!['@graph'];
    const faq = graph.find((n) => n['@type'] === 'FAQPage') as unknown as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
    expect(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(FAQ);
    expect((graph.find((n) => n['@type'] === 'WebApplication') as unknown as { offers: { price: string } }).offers.price).toBe('0');
    for (const page of PAGES) expect(structuredData(page).slice(0, -'</script>'.length)).not.toContain('</');
  });

  it('llms.txt and the sitemap cover the pages people should find', () => {
    const summary = llms();
    for (const t of TEMPLATES) expect(summary).toContain(t.name);
    const map = sitemap();
    expect(map).toContain(`<loc>${SITE}/</loc>`);
    expect(map).toContain(`<loc>${SITE}/templates</loc>`);
    expect(map).not.toContain('/board');
    expect(map).not.toContain('lastmod');
  });
});

describe('the server hands crawlers real files', () => {
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');

  it('only board addresses fall back to the app, so robots.txt, the sitemap and unknown pages are not the home page', () => {
    expect(vercel.cleanUrls).toBe(true);
    // With cleanUrls, board.html is served as /board, so that is where board addresses are sent.
    expect(vercel.rewrites).toEqual([{ source: '/board/:id+', destination: '/board' }]);
    for (const page of PAGES) expect(page.file).toMatch(/\.html$/);
  });

  it('robots.txt lets everyone in except the API and points at the sitemap', () => {
    expect(robots).toMatch(/User-agent: \*\nAllow: \/\nDisallow: \/api\//);
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });
});
