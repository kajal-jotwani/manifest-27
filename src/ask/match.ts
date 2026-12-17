import { PHOTOS, type Photo } from '../data/photos';
import { hash, rng } from '../engine/math';
import type { LayoutId, Lettering } from '../engine/types';
import { LIMITS, type Plan } from './plan';

/**
 * The built-in matcher. It reads a sentence for what someone wants more of, picks real photos for
 * each of those things in proportion, and writes a couple of quote cards to go with them. It runs
 * in the browser, so it can redraw the preview on every keystroke, and it is what answers when the
 * server has no key or cannot be reached.
 */
interface Theme {
  id: string;
  /** Word beginnings. `job` also hears `jobs`. A trailing $ means the whole word. */
  hears: string;
  photos: string;
  cards: string;
  says: string[];
  paper: string;
  layout: LayoutId;
  title: string;
}

const THEMES: Theme[] = [
  { id: 'travel', title: 'Passport year', hears: 'travel trip abroad passport flight fly$ flying holiday vacation explor world country countries backpack adventur europe asia italy paris japan greece island wander road visit see$', photos: 'maldives packing canal paris sightsee littlecar castle wing whitetown lanterns desert roadtrip train valley coast sailboat', cards: 'pass yes wait', says: ['book the flight', 'window seat, always', 'somewhere new'], paper: '#e6d8c8', layout: 'grid' },
  { id: 'beach', title: 'Salt and sun', hears: 'beach sea$ ocean sun$ sunny summer swim tropic coast wave surf warm island', photos: 'maldives bungalow palms wave beachsand surf pool seaside flamingo sailboat', cards: 'sun yes', says: ['salt in my hair', 'more sea, please'], paper: '#bccbd8', layout: 'grid' },
  { id: 'alone', title: 'Table for one', hears: 'alone solo myself independen freedom free$ own$ single brave courage fear scared bold confiden', photos: 'seaside coast wing climb roadtrip reading peak takeaway', cards: 'goal anyway her', says: ['table for one, happily', 'braver than last year'], paper: '#e6d8c8', layout: 'grid' },
  { id: 'fitness', title: 'Stronger', hears: 'strong gym fit$ fitness run$ running runner marathon exercise workout health weight muscle train$ training yoga body lift half$ 5k 10k climb hike hiking', photos: 'running weights yoga climb wheel surf peak citrus berries sunrise', cards: 'time goal finish', says: ['strong looks good on me', 'one more lap'], paper: '#c9d3c0', layout: 'grid' },
  { id: 'home', title: 'Home, finally', hears: 'home house apartment flat$ move moving rent mortgage decorat kitchen garden nest place room plant cosy cozy', photos: 'room kitchen door keys shelf plants window vase bed stairs candle', cards: 'home', says: ['my own front door', 'keys in hand'], paper: '#f1d8da', layout: 'journal' },
  { id: 'calm', title: 'Slow living', hears: 'slow calm sleep rest$ resting peace quiet soft relax breathe mindful meditat less stress anxi balance gentle simple offline screen phone heal therapy burnout', photos: 'bed candle mistlake bath kitchen lilies tea clouds window cat sunrise lavender', cards: 'slow rest', says: ['nothing to prove', 'soft is strong'], paper: '#f1d8da', layout: 'journal' },
  { id: 'reading', title: 'One more chapter', hears: 'read$ reading reader book books novel librar stor', photos: 'reading books library shelf tea letters', cards: 'slow list', says: ['one more chapter'], paper: '#f4efe9', layout: 'journal' },
  { id: 'work', title: 'Booked and busy', hears: 'job work career promot business startup company boss office freelanc client launch project profession interview raise intern', photos: 'desk laptop typing essentials meeting notebook takeaway highrise skyline typewriter', cards: 'finish list wait', says: ['my name on the door', 'good work, loudly'], paper: '#d8c4b2', layout: 'collage' },
  { id: 'money', title: 'Paid in full', hears: 'money saving save$ savings debt rich wealth invest budget financ pay$ paid salary earn fund', photos: 'coins essentials notebook keys desk highrise', cards: 'paid receipt', says: ['enough, and then some', 'savings with commas'], paper: '#d8c4b2', layout: 'journal' },
  { id: 'study', title: 'Top of the class', hears: 'study studying student school exam degree universit college learn language course graduat class grade skill disciplin focus', photos: 'library graduation books notebook desk stationery typing reading', cards: 'finish list', says: ['first in, last out', 'learning out loud'], paper: '#f4efe9', layout: 'journal' },
  { id: 'create', title: 'Make things', hears: 'creat art$ artist paint draw design write writing writer music guitar sing$ photo film craft make$ making craft pottery blog content piano', photos: 'studio sketch camera guitar vinyl marble typewriter workshop stationery', cards: 'letters finish', says: ['made it myself', 'messy first drafts'], paper: '#f1d8da', layout: 'collage' },
  { id: 'nature', title: 'Go outside', hears: 'nature outside outdoor mountain forest hike hiking camp walk green tree lake sky star$ stars stargaz garden flower fresh', photos: 'valley fjord ridges meadow deer cabin tipis stars wildflowers waterfall greenvalley hills fog', cards: 'yes rest', says: ['go outside first', 'mud on my boots'], paper: '#c9d3c0', layout: 'polaroid' },
  { id: 'city', title: 'City nights', hears: 'city cities york london tokyo night party danc club concert music festival fun$ nightlife downtown', photos: 'neon lights skyline riverdusk taxi crossing ferris concert disco rooftops cafe', cards: 'neon year', says: ['out past midnight', 'dance about it'], paper: '#1c1a19', layout: 'grid' },
  { id: 'people', title: 'My people', hears: 'friend family love$ loved relationship partner dating date$ wedding marry married marriage kid kids baby mum mom dad parent together people social connect', photos: 'friends hands table cups concert balloons ferris cafe', cards: 'sayyes receipt', says: ['my people, more often', 'long tables, loud laughs'], paper: '#f1d8da', layout: 'polaroid' },
  { id: 'pets', title: 'Good dog energy', hears: 'dog puppy cat$ cats kitten pet pug animal', photos: 'pug puppy cat deer', cards: 'sayyes', says: ['a dog, obviously'], paper: '#f4efe9', layout: 'polaroid' },
  { id: 'food', title: 'Good taste', hears: 'food cook cooking bake baking eat eating coffee breakfast dinner recipe restaurant wine vegan sugar drink water nutrition', photos: 'croissant table market pancakes citrus berries pourover cups greencup tea', cards: 'list sun', says: ['cook something new', 'breakfast, properly'], paper: '#f4efe9', layout: 'journal' },
  { id: 'joy', title: 'Main character', hears: 'happy happier happiness joy fun$ laugh play smile bright colour color glow yes main character', photos: 'flamingo balloons sunflower disco hibiscus skate pool citrus', cards: 'sayyes sun neon', says: ['more of this', 'loudly happy'], paper: '#f1d8da', layout: 'collage' },
];

const STOP = new Set('a an and the to of for in on at my me i want wants more less no not stop finally get getting be being have with this that year 2027 really just start again would like'.split(' '));

/** `Less work` is not a wish for work, so what follows one of these is skipped until the thought ends. */
const AWAY = new Set('less fewer no stop quit without never'.split(' '));
/** Except for what people only ever name to be rid of. Their themes already show the relief. */
const RELIEF = /^(stress|anxi|burnout|screen|phone|fear|scared|debt|rent|mortgage|alone|lonel)/;
const FILLER = 'sunrise takeaway lilies palms peak window croissant roses tulips seaside meadow clouds facade'.split(' ');

const wordsOf = (text: string): string[] => text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ’']/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const hears = (theme: Theme, word: string): boolean => theme.hears.split(' ').some((h) => (h.endsWith('$') ? word === h.slice(0, -1) : h.length > 2 && word.startsWith(h)));

/** The words someone used for what they do want. */
function wanted(sentence: string): string[] {
  const out: string[] = [];
  for (const thought of sentence.split(/[,.;:!?\n]+/)) {
    let away = false, last = '';
    for (const word of wordsOf(thought)) {
      if (AWAY.has(word)) away = true;
      else if (word === 'and' || word === 'but' || (word === 'more' && last !== 'no')) away = false;
      else if (!STOP.has(word) && (!away || RELIEF.test(word))) out.push(word);
      last = word;
    }
  }
  return out;
}

export function themesIn(sentence: string): { theme: Theme; weight: number }[] {
  const words = wanted(sentence);
  return THEMES.map((theme) => ({ theme, weight: new Set(words.filter((w) => hears(theme, w))).size }))
    .filter((t) => t.weight > 0)
    .sort((a, b) => b.weight - a.weight);
}

export function match(sentence: string): Plan {
  const found = themesIn(sentence), main = found[0]?.theme, random = rng(hash(wordsOf(sentence).join(' ')));
  const library = new Map(PHOTOS.map((p) => [p.id, p])), picked: string[] = [];
  const take = (id: string | undefined) => { if (id && library.has(id) && !picked.includes(id)) picked.push(id); };
  const words = wanted(sentence).filter((w) => w.length > 2);

  // Photos that match the sentence's own words come first: "tulips" should put tulips on the board.
  const named = (p: Photo) => words.filter((w) => ` ${p.name} ${p.tags}`.includes(` ${w.length > 4 ? w.replace(/(ing|es|s)$/, '') : w}`)).length;
  PHOTOS.map((p) => ({ p, hits: named(p) })).filter((x) => x.hits).sort((a, b) => b.hits - a.hits).slice(0, 6).forEach((x) => take(x.p.id));

  // Then deal from each theme in turn, so three wishes get three shares of the board.
  const hands = found.slice(0, 5).map(({ theme }) => theme.photos.split(' '));
  for (let round = 0; picked.length < 18 && hands.some((h) => h.length > round); round++) for (const hand of hands) if (picked.length < 18) take(hand[round]);
  for (const id of FILLER) if (picked.length < (hands.length ? 15 : 18)) take(id);
  for (const p of PHOTOS) if (picked.length < LIMITS.photos[0]) take(p.id);

  const themes = found.slice(0, 3).map((f) => f.theme), cards = [...new Set(themes.flatMap((t) => t.cards.split(' ').slice(0, 2)))].slice(0, 2);
  const styles: Lettering[] = ['serif', 'hand', 'label', 'typed', 'italic'], first = Math.floor(random() * styles.length);
  const said = themes.slice(0, 2).map((t, i) => ({ text: t.says[Math.floor(random() * t.says.length)]!, style: styles[(first + i * 2) % styles.length]! }));
  return {
    name: main?.title ?? 'My 2027',
    layout: main?.layout ?? 'grid',
    paper: main?.paper ?? '#f4efe9',
    photos: mix(picked, random),
    cards: [...cards, 'year'].slice(0, 3),
    words: said.map((w) => (w.style === 'hand' ? { ...w, style: 'italic' as const } : w)).slice(0, 2).concat(themes.length ? [] : [{ text: 'this is my year', style: 'serif' }]),
  };
}

/** Shuffle lightly, so neighbouring photos are not all from the same theme. */
function mix<T>(items: T[], random: () => number): T[] {
  return items.map((item, i) => ({ item, at: i + random() * 7 })).sort((a, b) => a.at - b.at).map((x) => x.item);
}
