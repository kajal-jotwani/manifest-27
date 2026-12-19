import { afterEach, describe, expect, it, vi } from 'vitest';
import { judge } from '../src/ask/commons';
import { libraryShows, match } from '../src/ask/match';
import { boardFrom, clean } from '../src/ask/plan';
import { captionOf, partsOf, pictureAsk, subjectOf, wishesIn } from '../src/ask/wishes';
import { photoById } from '../src/data/photos';

const EIGHT = `I want to travel to Japan to visit Mount Fuji.
I want to lose weight and look fitter.
I want to start running this year.
I want to go to the Maldives this year.
I want to start swimming.
I want to have coffee with my friends.
I want to enjoy sunsets.
I want to work a lot.`;

const shows = (ids: string[], words: string) => ids.some((id) => { const p = photoById(id)!; return words.split(' ').some((w) => ` ${p.id} ${p.name} ${p.tags} `.includes(` ${w}`)); });

describe('a list of wishes', () => {
  it('reads every line as its own wish', () => {
    expect(wishesIn(EIGHT).map((w) => w.caption)).toEqual([
      'visit Mount Fuji', 'lose weight and look fitter', 'start running', 'go to the Maldives', 'start swimming', 'have coffee with my friends', 'enjoy sunsets', 'work a lot',
    ]);
  });
  it('gives every wish its own pictures', () => {
    const { photos } = match(EIGHT);
    expect(shows(photos, 'swim lap pool'), 'swimming').toBe(true);
    expect(shows(photos, 'running run'), 'running').toBe(true);
    expect(photos, 'the Maldives').toContain('maldives');
    expect(shows(photos, 'coffee'), 'coffee').toBe(true);
    expect(shows(photos, 'friends'), 'friends').toBe(true);
    expect(shows(photos, 'sunset'), 'sunsets').toBe(true);
    expect(shows(photos, 'laptop desk work'), 'work').toBe(true);
    expect(shows(photos, 'weights dumbbells gym squat'), 'getting fitter').toBe(true);
    expect(shows(photos, 'mountain mountains'), 'a mountain until Mount Fuji arrives').toBe(true);
  });
  it('puts the wishes on the board in their own words, and asks Commons for what the library lacks', () => {
    const plan = match(EIGHT);
    expect(plan.finds).toEqual(['Mount Fuji']);
    expect(plan.words.map((w) => w.text)).toEqual(expect.arrayContaining(['visit Mount Fuji', 'go to the Maldives']));
    expect(plan.words.length).toBe(5);
    expect(plan.words.length + plan.cards.length).toBeLessThanOrEqual(6);
    expect(clean(plan)).toEqual(plan);
  });
  it('splits lists however they are written', () => {
    expect(partsOf('- travel more\n- read 20 books\n• learn to cook')).toEqual(['travel more', 'read 20 books', 'learn to cook']);
    expect(partsOf('1. Run a 10k\n2. Visit Kyoto\n3) Save money')).toEqual(['Run a 10k', 'Visit Kyoto', 'Save money']);
    expect(partsOf('Climb Mt. Fuji. Then rest.')).toEqual(['Climb Mt Fuji', 'Then rest']);
    expect(partsOf('Travel alone, get stronger, finally move out')).toHaveLength(3);
    expect(partsOf('I ran 2.5 km today')).toEqual(['I ran 2.5 km today']);
  });
  it('writes a short note from each wish', () => {
    expect(captionOf("I'd love to learn Italian this year", null)).toBe('learn Italian');
    expect(captionOf("I'm going to finally adopt a dog", null)).toBe('finally adopt a dog');
    expect(captionOf('This year I really want to open my own bakery in my hometown', null).length).toBeLessThanOrEqual(30);
    expect(captionOf('Travel alone', null)).toBe('Travel alone');
    expect(captionOf('I want to climb to the top of Mount Kilimanjaro with my brother', 'Mount Kilimanjaro')).toBe('top of Mount Kilimanjaro');
  });
  it('finds the thing a photo should show', () => {
    expect(subjectOf('I want to see the northern lights')).toBe('northern lights');
    expect(subjectOf('Visit the Statue of Liberty')).toBe('Statue of Liberty');
    expect(subjectOf('climb kilimanjaro')).toBe('kilimanjaro');
    for (const s of ['visit my parents', 'go to the gym more', 'see more sunsets', 'Go to the beach', 'Travel More In 2027', 'I want to travel', 'Start running in January']) expect(subjectOf(s), s).toBeNull();
  });
  it('only looks up what the library cannot show', () => {
    expect(libraryShows('Maldives')?.id).toBe('maldives');
    expect(libraryShows('Paris')).toBeDefined();
    expect(libraryShows('Mount Fuji')).toBeUndefined();
    expect(match('Go to Paris and see the Eiffel Tower').finds).toEqual([]);
    expect(match('See the northern lights, climb Kilimanjaro').finds).toEqual(['Kilimanjaro']);
  });
});

describe('asking for one picture', () => {
  it('hears a request, and what it is for', () => {
    expect(pictureAsk("Okay I don't see any Mount Fuji image in the library. Can you get me a Mount Fuji image on my vision board?")).toEqual(['Mount Fuji']);
    expect(pictureAsk('add a picture of the northern lights')).toEqual(['northern lights']);
    expect(pictureAsk('Show me photos of golden retrievers and Machu Picchu')).toEqual(['golden retrievers', 'Machu Picchu']);
    expect(pictureAsk('put Santorini on my board please')).toEqual(['Santorini']);
    expect(pictureAsk('I need a pic of a red vespa')).toEqual(['red vespa']);
  });
  it('leaves wishes about photos alone', () => {
    for (const s of ['I want to take more photos this year', 'Get some great photos of my travels', 'Learn photography', 'Travel alone, get stronger, finally move out', EIGHT, `${EIGHT}\nAlso add a photo of Mount Fuji`]) expect(pictureAsk(s), s).toBeNull();
  });
});

const page = (title: string, licence: string, more: Partial<{ width: number; height: number; mime: string; index: number }> = {}) => ({
  title: `File:${title}.jpg`, index: more.index ?? 1,
  imageinfo: [{ thumburl: `https://upload.wikimedia.org/thumb/x/1280px-${title}.jpg?utm=1`, descriptionurl: `https://commons.wikimedia.org/wiki/File:${title}.jpg`, width: more.width ?? 4000, height: more.height ?? 3000, mime: more.mime ?? 'image/jpeg', extmetadata: { License: { value: licence }, Artist: { value: '<a href="x">Ann &amp; Bo</a>' } } }],
});

describe('photos from Wikimedia Commons', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
  it('keeps only free photos of the thing asked for', () => {
    const fuji = ['mount', 'fuji'];
    expect(judge(page('Mount Fuji at sunset', 'cc0'), fuji)).toMatchObject({ licence: 'cc0', by: 'Ann & Bo', a: 0.75, thumb: 'https://upload.wikimedia.org/thumb/x/330px-Mount Fuji at sunset.jpg' });
    expect(judge(page('Mount Fuji from Lake Kawaguchi', 'pd'), fuji)?.licence).toBe('pd');
    for (const licence of ['cc-by-sa-4.0', 'cc-by-2.0', '', 'gfdl']) expect(judge(page('Mount Fuji', licence), fuji), licence).toBeNull();
    expect(judge(page('Mount Fuji', 'cc0', { width: 400, height: 300 }), fuji), 'too small').toBeNull();
    expect(judge(page('Mount Fuji', 'cc0', { width: 4000, height: 900 }), fuji), 'a long panorama').toBeNull();
    expect(judge(page('Mount Fuji', 'cc0', { mime: 'image/tiff' }), fuji), 'a scan').toBeNull();
    expect(judge(page('Lake Kawaguchi in spring', 'cc0'), fuji), 'not named in the title').toBeNull();
    const photo = judge(page('Mount Fuji at sunset', 'cc0'), fuji)!.score;
    expect(judge(page('Hokusai print of Mount Fuji', 'pd'), fuji)!.score).toBeLessThan(photo - 5);
    expect(judge(page('Aircraft squadron passing Mount Fuji', 'pd'), fuji)!.score).toBeLessThan(photo - 5);
  });
  it('asks Commons twice at once, and shows each view once', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      urls.push(url);
      const pages = new URL(url).searchParams.get('gsrsearch')!.includes('CC-zero')
        ? [page('Mount Fuji at sunset 1', 'cc0', { index: 1 }), page('Mount Fuji at sunset 2', 'cc0', { index: 2 })]
        : [page('Mount Fuji third station', 'cc0', { index: 1 }), page('Mount Fuji', 'cc-by-sa-3.0', { index: 2 })];
      return new Response(JSON.stringify({ query: { pages } }));
    }));
    const { findPictures } = await import('../src/ask/commons');
    const found = await findPictures('Mount Fuji!');
    expect(urls).toHaveLength(2);
    for (const url of urls) expect(new URL(url).searchParams.get('origin')).toBe('*');
    expect(found.map((f) => f.title)).toEqual(['Mount Fuji at sunset 1', 'Mount Fuji third station']);
    await findPictures('mount fuji');
    expect(urls, 'asked once per search').toHaveLength(2);
  });
  it('still answers when one of the two searches fails, and fails when both do', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('CC-zero') ? new Response('busy', { status: 429 }) : new Response(JSON.stringify({ query: { pages: [page('Golden retriever', 'cc0')] } })))));
    const { findPictures } = await import('../src/ask/commons');
    expect(await findPictures('golden retriever')).toHaveLength(1);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('busy', { status: 429 })));
    await expect(findPictures('Machu Picchu')).rejects.toThrow('429');
  });
});

describe('a plan with pictures found elsewhere', () => {
  it('keeps what to find, tidied, and no more than three', () => {
    const plan = clean({ ...match('travel'), finds: ['Mount Fuji', 'mount fuji', '<b>Kyoto</b>', 'a', 'b', 'c', 7] })!;
    expect(plan.finds).toEqual(['Mount Fuji', 'b Kyoto /b', 'a']);
  });
  it('puts the found pictures on the board, near the top', () => {
    const plan = match(EIGHT), lay = () => ({ w: 3, h: 1 });
    const board = boardFrom(plan, { format: 'laptop', sheet: 'a4' }, lay, [{ src: 'up:fuji', a: 0.67 }]);
    const fuji = board.pieces.find((p) => p.kind === 'photo' && p.src === 'up:fuji');
    expect(fuji).toBeDefined();
    expect(board.pieces.filter((p) => p.kind === 'photo')).toHaveLength(plan.photos.length + 1);
    expect(Object.keys(fuji!).sort()).not.toContain('found');
  });
});
