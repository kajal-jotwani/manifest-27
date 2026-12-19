import { afterEach, describe, expect, it, vi } from 'vitest';
import { judge } from '../src/ask/commons';
import { libraryShows, match } from '../src/ask/match';
import { boardFrom, clean } from '../src/ask/plan';
import { captionOf, partsOf, pictureAsk, subjectOf, subjectsOf, wishesIn } from '../src/ask/wishes';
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
    // A generic word shared with the name is not enough: `Mountain view` is not Mount Fuji, `Lake Garda` is not Lake Como.
    expect(judge(page('Mountain view', 'cc0'), fuji)).toBeNull();
    expect(judge(page('Lake Garda at dusk', 'cc0'), ['lake', 'como'])).toBeNull();
    expect(judge(page('Mt Fuji from Hakone', 'cc0'), fuji)).not.toBeNull();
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
  it('lets a second asker have a search the first one stopped waiting for', async () => {
    const waiting: (() => void)[] = [], answer = () => waiting.forEach((go) => go());
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
      expect(init?.signal, 'the shared search has no asker’s signal').toBeUndefined();
      return new Promise<Response>((resolve) => { waiting.push(() => resolve(new Response(JSON.stringify({ query: { pages: [page('Sydney Opera House', 'cc0')] } })))); });
    }));
    const { findPictures } = await import('../src/ask/commons');
    const first = new AbortController(), early = findPictures('Sydney Opera House', first.signal);
    first.abort();
    await expect(early).rejects.toThrow();
    const late = findPictures('sydney opera house', new AbortController().signal);
    answer();
    expect(await late).toHaveLength(1);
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

describe('wishes the first version misread', () => {
  const finds = (text: string) => match(text).finds;
  it('treats a place written on its own as a place', () => {
    expect(finds('Bali, yoga, books')).toEqual(['Bali']);
    expect(finds('Kyoto, Bali')).toEqual(['Kyoto', 'Bali']);
    expect(finds('Go to Santorini and Mykonos')).toEqual(['Mykonos']); // the library already shows Santorini
    expect(match('Bali').name).toBe('Bali');
  });
  it('gives a trip to anywhere travel photos', () => {
    for (const text of ['I want to go to Bali', 'go to Thailand']) expect(match(text).photos, text).toContain('maldives');
  });
  it('never looks up people, languages, brands or everyday places', () => {
    expect(finds('Visit Sarah in London. Meet Oprah. Take Jake to Paris.')).toEqual(['London']);
    expect(finds('visit Mom in Chicago')).toEqual(['Chicago']);
    for (const text of ['Visit Grandma', 'buy a house with my fiancé Tom', 'go to therapy', 'go to the dentist regularly', 'go to college', 'Learn French', 'Speak Italian', 'Get my PhD',
      'farmers market on Saturdays', 'Get an internship at Google', 'start a YouTube channel', 'Have coffee with Sarah and Jess', 'learn to code in Python', 'less Netflix, more books']) {
      expect(finds(text), text).toEqual([]);
    }
  });
  it('does not fill the board with what someone wants less of', () => {
    for (const text of ['give up coffee', 'cut back on coffee', 'drink less coffee']) {
      expect(match(text).photos.filter((id) => / coffee /.test(` ${photoById(id)!.tags} `)), text).toEqual([]);
    }
    expect(match('I have been burnt out at work').photos).not.toContain('laptop');
  });
  it('matches whole words, not the start of longer ones', () => {
    expect(match('Buy a car').photos).not.toContain('highrise');
    expect(match('Drink more tea').photos).not.toContain('meeting');
    expect(match('see a therapist').name).not.toBe('Passport year');
  });
  it('knows a city from a photo that happens to be tagged with it', () => {
    expect(libraryShows('Berlin')).toBeUndefined();
    expect(finds('visit Berlin')).toEqual(['Berlin']);
  });
  it('reads Title Case, new places, headings and Mt.', () => {
    expect(subjectsOf('Walk The Great Wall Of China')).toContain('Great Wall');
    expect(subjectOf('Travel More In 2027')).toBeNull();
    expect(subjectOf('visit new zealand')).toBe('new zealand');
    expect(match('My goals for 2027: get fit').words.map((w) => w.text)).toContain('get fit');
    expect(partsOf('I want to visit mt. fuji this year')).toHaveLength(1);
    expect(subjectOf('I am going to run a marathon')).toBeNull();
  });
  it('keeps a wish with no picture as a line of words', () => {
    expect(match('Become a lawyer').words.map((w) => w.text)).toEqual(['Become a lawyer']);
    expect(match('Me gustaría correr un maratón').words.map((w) => w.text)).toEqual(['Me gustaría correr un maratón']);
  });
  it('makes plans that clean() leaves alone', () => {
    for (const text of ['climb mount fuji, see Mount Fuji at dawn', 'Visit kyoto. Visit Kyoto', 'dance', 'go to concerts and dance more']) {
      const plan = match(text);
      expect(clean(plan), text).toEqual(plan);
    }
  });
  it('hears a picture request however it is put', () => {
    for (const text of ['can you add mount fuji', 'Mount Fuji please', 'I want Mount Fuji on my board', 'Add Mount Fuji', 'Please add Mount Fuji', 'Show me Mount Fuji',
      "I'd like a Mount Fuji photo", 'Mount Fuji picture please', "There's no Mount Fuji image. Can you get me one?", "I don't see Mount Fuji in the library. Can you add it?",
      'find pictures of Mount Fuji for my board']) {
      expect(pictureAsk(text)?.map((t) => t.toLowerCase()), text).toEqual(['mount fuji']);
    }
    expect(pictureAsk('add pictures of Bali, Tokyo and New York')).toEqual(['Bali', 'Tokyo', 'New York']);
    expect(pictureAsk('add a cat photo and a dog photo')).toEqual(['cat', 'dog']);
    expect(pictureAsk('add a pic of mt. fuji')).toEqual(['mt fuji']);
    for (const text of ['add a photo of me', 'add a picture of something', 'more travel please', 'I want to get photos of the northern lights', 'I need to take a picture with Taylor Swift']) {
      expect(pictureAsk(text), text).toBeNull();
    }
  });
});
