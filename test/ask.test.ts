import { describe, expect, it } from 'vitest';
import { SAMPLES } from '../src/ask/client';
import { match, themesIn } from '../src/ask/match';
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
