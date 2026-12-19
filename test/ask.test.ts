import { describe, expect, it } from 'vitest';
import { SAMPLES } from '../src/ask/client';
import { match, stems, THEMES, themesIn } from '../src/ask/match';
import { clean, LIMITS } from '../src/ask/plan';
import { PHOTOS, photoById, searchPhotos } from '../src/data/photos';
import { fromTemplate, searchTemplates, TEMPLATES } from '../src/data/templates';
import { CARDS as NAMES, PAPERS as INKS, system } from '../api/_lib/prompt.js';
import { PAPERS } from '../src/data/papers';
import { CARDS } from '../src/paint/cards';

describe('the photo library', () => {
  it('has every photo the templates use, each once, with a source', () => {
    for (const t of TEMPLATES) expect(t.photos.filter((id) => !photoById(id)), t.id).toEqual([]);
    expect(new Set(PHOTOS.map((p) => p.id)).size).toBe(PHOTOS.length);
    for (const p of PHOTOS) expect(p.page).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
  });
  it('finds what people type', () => {
    for (const word of ['coffee', 'beach', 'dog', 'mountains', 'travel', 'book']) expect(searchPhotos(word).length, word).toBeGreaterThan(0);
  });
  it('has fitness, swimming, adventure and sport to choose from', () => {
    expect(searchPhotos('', 'sport').length).toBeGreaterThanOrEqual(30);
    for (const word of ['gym', 'swim', 'skydiving', 'paragliding', 'surfing', 'scuba', 'tennis', 'boxing', 'marathon', 'yoga']) expect(searchPhotos(word).length, word).toBeGreaterThan(0);
  });
});

describe('the templates', () => {
  it('has the twelve from the brief, with the right number of pictures', () => {
    expect(Object.fromEntries(TEMPLATES.map((t) => [t.name, [t.photos.length, t.opens, t.layout]]))).toEqual({
      'Everything board': [24, 'pin', 'grid'], 'Passport year': [17, 'story', 'grid'], 'City nights': [14, 'story', 'grid'], 'Go outside': [16, 'story', 'grid'], 'Slow living': [17, 'pin', 'journal'], 'Head down': [16, 'pin', 'journal'],
      'Booked and busy': [16, 'laptop', 'collage'], 'Out of office': [17, 'pin', 'collage'], 'Main character': [18, 'paper', 'collage'], 'Wild and free': [10, 'paper', 'polaroid'], 'Soft mornings': [10, 'laptop', 'polaroid'], 'After dark': [10, 'pin', 'polaroid'],
    });
  });
  it('puts every picture and card on the board', () => {
    for (const t of TEMPLATES) expect(fromTemplate(t).pieces).toHaveLength(t.photos.length + t.cards.length);
  });
  it('can be searched and filtered', () => {
    for (const word of ['travel', 'cosy', 'career', 'polaroid']) expect(searchTemplates(word, 'all', 'any').length, word).toBeGreaterThan(0);
    expect(searchTemplates('', 'travel', 'grid').map((t) => t.id)).toContain('passport');
  });
});

describe('the built-in matcher', () => {
  it('only deals photos that are in the library', () => {
    for (const t of THEMES) expect(t.photos.split(' ').filter((id) => !photoById(id)), t.id).toEqual([]);
  });
  it('makes fitness, adventure and sport boards from their own photos', () => {
    const first = (s: string) => themesIn(s)[0]?.theme.id;
    expect(first('Hit the gym, swim laps, box twice a week')).toBe('fitness');
    expect(first('Skydive, paraglide and learn to scuba dive')).toBe('thrill');
    expect(first('Learn tennis and golf')).toBe('sport');
    const sporty = (s: string) => match(s).photos.filter((id) => photoById(id)!.kind === 'sport').length;
    for (const s of ['Run a marathon and get strong at the gym', 'Skydive and surf', 'Play tennis every week']) expect(sporty(s), s).toBeGreaterThanOrEqual(5);
    expect(match('Skydive this year').photos).toContain('skydive');
    // `learn golf` is about golf: no books or graduation caps.
    for (const s of ['Play tennis every weekend, learn golf and go skiing', 'Learn to scuba dive and surf']) {
      expect(themesIn(s).map((t) => t.theme.id), s).not.toContain('study');
      expect(match(s).photos.filter((id) => 'books library graduation guitar studio'.split(' ').includes(id)), s).toEqual([]);
    }
    expect(themesIn('Learn Spanish and pass my exams')[0]?.theme.id).toBe('study');
    // Only the thing named right after counts: `learn and travel` still wants to learn.
    const heard = (s: string) => themesIn(s).map((t) => t.theme.id);
    for (const s of ['Learn and travel', 'I want to learn and travel', 'Keep learning, travel the world', 'Learn. Travel. Love.', 'Learn more, worry less, travel more', 'Read, learn, cook']) expect(heard(s), s).toContain('study');
    for (const s of ['Travel, play, rest', 'Play, travel, laugh']) expect(heard(s), s).toContain('joy');
    // ...and small words in between do not hide what is being learned or played.
    for (const s of ['Learning to be confident', 'Learn to really relax', 'Learn to not stress', 'Learn to get fit', 'Learn to finally rest']) expect(heard(s), s).not.toContain('study');
    for (const s of ['Play with my dog', 'Play with my kids']) expect(heard(s), s).not.toContain('joy');
    // A cut-down word must match a whole word: laps is not a laptop.
    expect(match('Swim laps every morning').photos).not.toContain('laptop');
  });
  it('hears every wish in a sentence', () => {
    const heard = (s: string) => themesIn(s).map((t) => t.theme.id);
    expect(heard(SAMPLES[0]!)).toEqual(expect.arrayContaining(['travel', 'alone', 'fitness', 'home']));
    expect(heard(SAMPLES[1]!).sort()).toEqual(['money', 'work']);
    expect(heard(SAMPLES[2]!)).toEqual(expect.arrayContaining(['calm', 'reading']));
    expect(heard('qwerty')).toEqual([]);
  });
  it('does not build a board around what someone wants less of', () => {
    const first = (s: string) => themesIn(s)[0]?.theme.id;
    expect(first('Less work, more time with my kids')).toBe('people');
    expect(first('no more travel, stay home with my family')).not.toBe('travel');
    expect(themesIn('Stop smoking, quit my job')).toEqual([]);
    expect(themesIn('quit drinking for good')).toEqual([]);
    expect(first('no more debt')).toBe('money');
    expect(first('less stress')).toBe('calm');
    expect(first('stop renting, buy a house')).toBe('home');
    expect(first('not only work, but travel')).toBeDefined();
    expect(themesIn('starting a business').map((t) => t.theme.id)).toEqual(['work']);
  });
  it('reads `work less` as less work, and `stress less` as calm', () => {
    const first = (s: string) => themesIn(s)[0]?.theme.id;
    expect(themesIn('work less')).toEqual([]);
    expect(themesIn('Travel more. Work less').map((t) => t.theme.id)).toEqual(['travel']);
    expect(themesIn('work less and travel more').map((t) => t.theme.id)).toEqual(['travel']);
    expect(themesIn('I want to work less')).toEqual([]);
    expect(first('Worry about money less')).toBe('money');
    expect(first('Doubt myself less')).toBe('alone');
    for (const s of ['Fewer than two coffees a day', 'Less than 3 drinks a week']) expect(themesIn(s), s).toEqual([]);
    expect(first('stress less')).toBe('calm');
    expect(first('Less work, more time with my kids')).toBe('people');
  });
  it('answers loneliness with people, not with time alone', () => {
    const first = (s: string) => themesIn(s)[0]?.theme.id;
    for (const s of ['never alone again', 'stop feeling alone', 'Less alone, more friends', 'less lonely', 'Be alone less', 'I feel lonely']) expect(first(s), s).toBe('people');
    // Being rid of the fear of being alone is a wish to be good at it.
    for (const s of ['Stop being afraid of being alone', 'Never be afraid to travel alone']) expect(first(s), s).toBe('alone');
    expect(match('never alone again').name).toBe('My people');
    expect(first('travel alone')).toBeDefined();
  });
  it('never puts on the board what someone named to be rid of', () => {
    const tagged = (s: string, word: string) => match(s).photos.filter((id) => ` ${photoById(id)!.name} ${photoById(id)!.tags} `.includes(word));
    expect(tagged('Less phone time', ' phone')).toEqual([]);
    expect(match('Fewer than two coffees a day').photos.filter((id) => 'pourover redcup greencup beans cups'.split(' ').includes(id))).toEqual([]);
  });
  it('finds pictures by the plain form of a word', () => {
    const has = (s: string, ids: string) => ids.split(' ').filter((id) => !match(s).photos.includes(id));
    expect(has('Swim in lakes', 'mistlake dusklake')).toEqual([]);
    expect(has('More cafes and long brunches', 'cafe')).toEqual([]);
    expect(has('Learn flying', 'wing')).toEqual([]);
    expect(stems('going')).toEqual(['going']);
    expect(stems('lakes')).toEqual(expect.arrayContaining(['lake']));
  });
  it('does not stem short words into everything', () => {
    // `going` once became `go`, and pulled in everything tagged golden or goal.
    const plan = match('I am going to run a marathon');
    expect(plan.photos.filter((id) => 'coast canal notebook stairs'.split(' ').includes(id))).toEqual([]);
    expect(plan.name).toBe('Stronger');
  });
  it('always makes a good plan, whatever it is given', () => {
    for (const s of [...SAMPLES, '', '   ', 'qwerty', '🌊🌊🌊', 'Quiero viajar más', 'a'.repeat(400), 'adopt a dog, run a marathon, marry my best friend, open a bakery in paris']) {
      const plan = match(s);
      expect(clean(plan), s).toEqual(plan);
      expect(plan.photos.length).toBeGreaterThanOrEqual(12);
      expect(plan.photos.length).toBeLessThanOrEqual(24);
      expect(match(s)).toEqual(plan);
    }
  });
});

describe('checking a plan from the server', () => {
  const good = () => match(SAMPLES[0]!);
  it('throws out what does not exist and keeps the rest', () => {
    const plan = clean({ ...good(), photos: [...good().photos, 'nope', good().photos[0], 7], cards: ['yes', 'made-up', 'yes'], paper: 'javascript:alert(1)', layout: 'spiral', name: '<b>Hi</b>'.repeat(20), words: [{ text: '  go\n now ', style: 'comic' }, { text: '' }, null] })!;
    expect(plan.photos).toEqual(good().photos);
    expect(plan).toMatchObject({ cards: ['yes'], paper: '#f4efe9', layout: 'grid', words: [{ text: 'go now', style: 'serif' }] });
    expect(plan.name.length).toBeLessThanOrEqual(LIMITS.name);
    expect(plan.name).not.toContain('<');
  });
  it('cuts a long line between words, and never through an emoji', () => {
    const said = (text: string) => clean({ ...good(), words: [{ text, style: 'serif' }] })!.words[0]!.text;
    expect(said('Mit Selbstvertrauen alleine durch Griechenland wandern')).toBe('Mit Selbstvertrauen alleine durch Griechenland');
    expect(said('🌊'.repeat(60))).toMatch(/^(🌊)+$/u);
  });
  it('gives up on nonsense', () => {
    for (const bad of [null, 'text', [], {}, { photos: ['nope'] }, { photos: 'all' }]) expect(clean(bad)).toBeNull();
  });
  it('offers Claude exactly the cards, papers and photos the app has', () => {
    expect(Object.keys(NAMES).sort()).toEqual(CARDS.map((c) => c.id).sort());
    expect(Object.keys(INKS).sort()).toEqual(PAPERS.map(([hex]) => hex).sort());
    for (const p of PHOTOS) expect(system()).toContain(`\n${p.id} | ${p.kind} | `);
  });
});
