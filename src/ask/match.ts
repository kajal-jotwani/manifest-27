import { PHOTOS, type Photo } from '../data/photos';
import { hash, rng } from '../engine/math';
import type { LayoutId, Lettering } from '../engine/types';
import { LIMITS, tidy, type Plan } from './plan';
import { wishesIn } from './wishes';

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

export const THEMES: Theme[] = [
  { id: 'travel', title: 'Passport year', hears: 'travel trip abroad passport flight fly$ flying holiday vacation explor world country countries backpack adventur europe asia italy paris japan greece island wander road visit', photos: 'maldives packing canal paris sightsee littlecar castle wing whitetown lanterns desert roadtrip train valley coast sailboat', cards: 'pass yes wait', says: ['book the flight', 'window seat, always', 'somewhere new'], paper: '#e6d8c8', layout: 'grid' },
  { id: 'beach', title: 'Salt and sun', hears: 'beach sea$ ocean sun$ sunny summer swim tropic coast wave surf warm island', photos: 'maldives bungalow palms wave beachsand surf pool seaside flamingo sailboat', cards: 'sun yes', says: ['salt in my hair', 'more sea, please'], paper: '#bccbd8', layout: 'grid' },
  { id: 'alone', title: 'Table for one', hears: 'alone solo myself independen freedom free$ own$ single brave courage fear scared bold confiden', photos: 'seaside coast wing climb roadtrip reading peak takeaway', cards: 'goal anyway her', says: ['table for one, happily', 'braver than last year'], paper: '#e6d8c8', layout: 'grid' },
  { id: 'fitness', title: 'Stronger', hears: 'strong gym fit$ fitness run$ running runner marathon exercise workout health weight muscle train$ training yoga body lift half$ 5k 10k climb hike hiking swim swimming swimmer laps lap$ box$ boxing boxer pilates squat deadlift calisthenic stretch cardio sprint triathlon', photos: 'running weights squat laps marathon dips punch track pilates trailrun yoga laces stretch oceanpool climb citrus', cards: 'time goal finish', says: ['strong looks good on me', 'one more lap'], paper: '#c9d3c0', layout: 'grid' },
  { id: 'thrill', title: 'Bucket list', hears: 'skydiv parachut paraglid glid bungee scuba diving dive$ diver snorkel kayak paddl raft rafting thrill adrenalin extreme jump$ jumping cliff zipline surf surfing wakeboard bucket fearless', photos: 'skydive paraglide scuba sunsurf leap kayak rapids surf paddle ski snowboard climb', cards: 'goal sayyes', says: ['jump first, think later', 'say yes to the sky'], paper: '#bccbd8', layout: 'grid' },
  { id: 'sport', title: 'Game on', hears: 'sport$ sports tennis golf basketball hoops football soccer cycling cyclist bike$ biking ski$ skiing snowboard padel volleyball badminton cricket skate', photos: 'tennis golf hoops cycling ski snowboard hiking wheel skate running', cards: 'goal finish', says: ['game on', 'practice, then play'], paper: '#c9d3c0', layout: 'grid' },
  { id: 'home', title: 'Home, finally', hears: 'home house apartment flat$ move moving rent mortgage decorat kitchen garden nest place room plant cosy cozy', photos: 'room kitchen door keys shelf plants window vase bed stairs candle', cards: 'home', says: ['my own front door', 'keys in hand'], paper: '#f1d8da', layout: 'journal' },
  { id: 'calm', title: 'Slow living', hears: 'slow calm sleep rest$ resting peace quiet soft relax breathe mindful meditat less stress anxi balance gentle simple offline screen phone heal therapy burnout', photos: 'bed candle mistlake bath kitchen lilies tea clouds window cat sunrise lavender', cards: 'slow rest', says: ['nothing to prove', 'soft is strong'], paper: '#f1d8da', layout: 'journal' },
  { id: 'reading', title: 'One more chapter', hears: 'read$ reading reader book books novel librar stor', photos: 'reading books library shelf tea letters', cards: 'slow list', says: ['one more chapter'], paper: '#f4efe9', layout: 'journal' },
  { id: 'work', title: 'Booked and busy', hears: 'job work career promot business startup company boss office freelanc client launch project profession interview raise intern', photos: 'desk laptop typing essentials meeting notebook takeaway highrise skyline typewriter', cards: 'finish list wait', says: ['my name on the door', 'good work, loudly'], paper: '#d8c4b2', layout: 'collage' },
  { id: 'money', title: 'Paid in full', hears: 'money saving save$ savings debt rich wealth invest budget financ pay$ paid salary earn fund', photos: 'coins essentials notebook keys desk highrise', cards: 'paid receipt', says: ['enough, and then some', 'savings with commas'], paper: '#d8c4b2', layout: 'journal' },
  { id: 'study', title: 'Top of the class', hears: 'study studying student school exam degree universit college learn language course graduat class grade skill disciplin focus', photos: 'library graduation books notebook desk stationery typing reading', cards: 'finish list', says: ['first in, last out', 'learning out loud'], paper: '#f4efe9', layout: 'journal' },
  { id: 'create', title: 'Make things', hears: 'creat art$ artist paint draw design write writing writer music guitar sing$ photo film craft make$ making craft pottery blog content piano', photos: 'studio sketch camera guitar vinyl marble typewriter workshop stationery', cards: 'letters finish', says: ['made it myself', 'messy first drafts'], paper: '#f1d8da', layout: 'collage' },
  { id: 'nature', title: 'Go outside', hears: 'nature outside outdoor mountain forest hike hiking camp walk green tree lake sky star$ stars stargaz garden flower fresh', photos: 'valley fjord ridges meadow deer cabin tipis stars wildflowers waterfall greenvalley hills fog', cards: 'yes rest', says: ['go outside first', 'mud on my boots'], paper: '#c9d3c0', layout: 'polaroid' },
  { id: 'city', title: 'City nights', hears: 'city cities york london tokyo night party danc club concert music festival fun$ nightlife downtown', photos: 'neon lights skyline riverdusk taxi crossing ferris concert disco rooftops cafe', cards: 'neon year', says: ['out past midnight', 'dance about it'], paper: '#1c1a19', layout: 'grid' },
  { id: 'people', title: 'My people', hears: 'friend lonel family love$ loved relationship partner dating date$ wedding marry married marriage kid kids baby mum mom dad parent together people social connect', photos: 'friends hands table cups concert balloons ferris cafe', cards: 'sayyes receipt', says: ['my people, more often', 'long tables, loud laughs'], paper: '#f1d8da', layout: 'polaroid' },
  { id: 'pets', title: 'Good dog energy', hears: 'dog puppy cat$ cats kitten pet pug animal', photos: 'pug puppy cat deer', cards: 'sayyes', says: ['a dog, obviously'], paper: '#f4efe9', layout: 'polaroid' },
  { id: 'food', title: 'Good taste', hears: 'food cook cooking bake baking eat eating coffee breakfast dinner recipe restaurant wine vegan sugar drink water nutrition', photos: 'croissant table market pancakes citrus berries pourover cups greencup tea', cards: 'list sun', says: ['cook something new', 'breakfast, properly'], paper: '#f4efe9', layout: 'journal' },
  { id: 'joy', title: 'Main character', hears: 'happy happier happiness joy fun$ laugh play smile bright colour color glow yes main character', photos: 'flamingo balloons sunflower disco hibiscus skate pool citrus', cards: 'sayyes sun neon', says: ['more of this', 'loudly happy'], paper: '#f1d8da', layout: 'collage' },
];

const STOP = new Set('a an and the to of for in on at my me i want wants more less no not stop finally get getting be being have with this that year 2027 really just start again would like going doing over under three times once twice every week weekend weekends day days month first look looks looking feel feeling become lot lots new'.split(' '));

/** `Less work` is not a wish for work, so what follows one of these is skipped until the thought ends. */
const AWAY = new Set('less fewer no stop quit without never'.split(' '));
/** Except for what people only ever name to be rid of. Their themes already show the relief. */
const RELIEF = /^(stress|anxi|burnout|screen|phone|fear|scared|debt|rent|mortgage)/;
/** Less alone is not more time alone. It is more people. */
const LONELY = /^(alone|lonel)/;
/** Words that can sit between `never` and `alone` and still leave `alone` as the thing to be rid of. */
const LINK = new Set('feel feeling felt be being so ever too as'.split(' '));
/** `Work less` puts the word first. After one of these the thought goes on, so `less` there points back. */
const ONWARD = new Set('and but more'.split(' '));
const FILLER = 'sunrise takeaway lilies palms peak window croissant roses tulips seaside meadow clouds facade'.split(' ');

const wordsOf = (text: string): string[] => text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ’']/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const hears = (theme: Theme, word: string): boolean => theme.hears.split(' ').some((h) => (h.endsWith('$') ? word === h.slice(0, -1) : h.length > 2 && word.startsWith(h)));

/**
 * `learn golf`, `learn to scuba dive` and `play tennis` are wishes for golf, diving and tennis, not for school or fun
 * in general. Only the thing named straight after counts: `learn and travel` still wants to learn.
 */
const LEADS = /^(learn|learning|play|playing|try|trying)$/, SMALL = new Set(['to', 'the', 'a', 'an', 'how', 'some', 'my']);
function leadsOn(words: string[], i: number): boolean {
  if (!LEADS.test(words[i]!)) return false;
  // Small words (to, be, really, with, my, not...) are skipped; `and`, `but` and `more` start the next wish.
  let j = i + 1;
  while (words[j] && !ONWARD.has(words[j]!) && (STOP.has(words[j]!) || SMALL.has(words[j]!) || AWAY.has(words[j]!))) j++;
  const object = words[j];
  return !!object && !ONWARD.has(object) && THEMES.some((t) => hears(t, object) && !hears(t, words[i]!));
}

/** Ways of saying `quit` that take more than one word. */
const GIVING_UP = /\b(?:give up|giving up|gave up|cut back on|cut back|cut down on|cut down|cut out|get rid of|getting rid of|break up with|burnt out (?:at|from|by|on)|burned out (?:at|from|by|on)|burnt out|burned out|tired of|sick of|fed up with|done with|avoid|avoiding)\b/gi;
/** `Drink less coffee`: the verb before `less` goes with what is being cut down. */
const CONSUMING = new Set('drink drinking eat eating spend spending use using buy buying smoke smoking watch watching scroll scrolling order ordering'.split(' '));

/** The words someone used for what they do want. */
export function wanted(sentence: string): string[] {
  const out: string[] = [];
  for (const thought of sentence.replace(GIVING_UP, ' quit ').split(/[,.;:!?\n。！？；，、]+/)) {
    const words = wordsOf(thought);
    // `away`: inside `less ...` or `never ...`. `near`: nothing but linking words since that word.
    // `bare`: the last word kept had only small words before it. In `worry about money less` it is not bare,
    // and the thing to have less of is the worry, which is not a picture anyway.
    let away = false, near = false, opening = true, bare = false, kept = -1;
    words.forEach((word, i) => {
      const next = words[i + 1], last = words[i - 1] ?? '';
      if ((word === 'less' || word === 'fewer') && (!next || ONWARD.has(next))) {
        // `Work less`, `be alone less`: the one word before is what to have less of. `Stress less` still means calm.
        if (kept === i - 1 && bare && !RELIEF.test(last)) { out.pop(); if (LONELY.test(last)) out.push('lonely'); }
      } else if (AWAY.has(word)) {
        if (kept === i - 1 && CONSUMING.has(last)) out.pop();
        away = true; near = true;
      }
      else if (word === 'and' || word === 'but' || (word === 'more' && last !== 'no')) { away = false; opening = true; }
      else if (away && near && LONELY.test(word)) { out.push('lonely'); kept = i; bare = false; near = false; }
      else if (!STOP.has(word) && (!away || RELIEF.test(word) || LONELY.test(word)) && !leadsOn(words, i)) { out.push(word); kept = i; bare = opening; }
      // `Stop being afraid of being alone` is not loneliness: something else came between.
      if (near && !AWAY.has(word) && !LINK.has(word)) near = false;
      if (!STOP.has(word) && !AWAY.has(word)) opening = false;
    });
  }
  return out;
}

export function themesIn(sentence: string): { theme: Theme; weight: number }[] {
  const words = wanted(sentence);
  return THEMES.map((theme) => ({ theme, weight: new Set(words.filter((w) => hears(theme, w))).size }))
    .filter((t) => t.weight > 0)
    .sort((a, b) => b.weight - a.weight);
}

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordIn = new Map<string, RegExp>();
/**
 * Does `text` hold `word`, or one of its own longer forms? `surf` finds surfing and `swim` finds swimming,
 * but `car` is not career, `ski` is not skill and `tea` is not team.
 */
function holds(text: string, word: string): boolean {
  let test = wordIn.get(word);
  if (!test) {
    test = new RegExp(` ${escape(word)}(?:${escape(word.at(-1)!)}?(?:ing|er|ers|ed)|s|es)? `);
    wordIn.set(word, test);
  }
  return test.test(text);
}

/** A photo whose name or tags hold the words someone used, by how many of them. The id counts: `maldives` is one. */
function named(p: Photo, words: string[]): number {
  const text = ` ${p.id} ${p.name} ${p.tags} `;
  return words.filter((w) => holds(text, w) || stems(w).some((stem) => stem !== w && text.includes(` ${stem} `))).length;
}

/**
 * The library photo that shows a named thing, if there is one: `Maldives`, `Eiffel Tower`, `Paris`. The place
 * must be what the photo is of, not where it happened to be taken: the running track tagged `berlin` is not Berlin.
 */
export function libraryShows(subject: string): Photo | undefined {
  const words = wordsOf(ALSO[subject.toLowerCase().trim()] ?? subject).filter((w) => w.length > 2 && !STOP.has(w));
  return words.length ? PHOTOS.find((p) => named({ ...p, tags: p.tags.split(' ').slice(0, 4).join(' ') }, words) === words.length) : undefined;
}

/** Other names for what the library already shows. */
const ALSO: Record<string, string> = { sakura: 'cherry blossom', 'cherry blossoms': 'cherry blossom', aurora: 'northern lights', 'aurora borealis': 'northern lights', 'eiffel': 'eiffel tower' };
const MOUNTAIN = /\b(?:mount|mt|peak|volcano|summit|alps|everest|kilimanjaro|matterhorn|himalayas?|andes|rockies|dolomites)\b/i;
const CLIMB = /^(?:climb|hike|trek|summit)/;

/**
 * How well a photo shows the words: a word in its name counts most, then one of its first few tags, and a
 * word deep in its tags hardly at all. `pour-over coffee` is tagged `learn`, but it is no picture of learning.
 */
function weighed(p: Photo, words: string[]): number {
  const tags = p.tags.split(' '), head = ` ${p.id} ${p.name} `, near = ` ${tags.slice(0, 4).join(' ')} `, far = ` ${tags.slice(4).join(' ')} `;
  const has = (text: string, w: string) => holds(text, w) || stems(w).some((stem) => stem !== w && text.includes(` ${stem} `));
  return words.reduce((n, w) => n + (has(head, w) ? 3 : has(near, w) ? 2 : has(far, w) ? 1 : 0), 0);
}

/**
 * The photos for one wish, best first: the one that shows it, those it names, then its themes' photos taken
 * in turn. The first one is the photo the wish's words are written on.
 */
function handFor(text: string, subjects: string[]): string[] {
  // Only what someone wants more of picks pictures by name: `less phone` must not put phones on the board.
  // A place the library lacks is one thing, not its words: the Grand Canyon is no grand library, Niagara Falls no falling leaves.
  const missing = new Set(subjects.filter((s) => !libraryShows(s)).flatMap((s) => wordsOf(s)));
  const words = wanted(text).filter((w) => w.length > 2 && !RELIEF.test(w) && !missing.has(w));
  // Until a photo of the peak itself arrives, a mountain stands in for it.
  const peak = (s: string) => MOUNTAIN.test(s) || words.some((w) => CLIMB.test(w));
  if (subjects.some(peak)) words.push('mountain');
  const own = subjects.flatMap((s) => libraryShows(s)?.id ?? []);
  // Something the library has another name for comes first: `Sakura in Japan` shows the blossom, not Tokyo.
  const also = words.flatMap((w) => (ALSO[w] ? libraryShows(ALSO[w])?.id ?? [] : []));
  // The main place may be one the library lacks, like Mount Fuji: then a mountain shows it, not Tokyo.
  const main = subjects[0], shown = main ? libraryShows(main)?.id : undefined;
  const standIn = main && !shown && peak(main) ? PHOTOS.find((p) => named(p, ['mountain'])  && words.some((w) => w !== 'mountain' && named(p, [w])))?.id ?? PHOTOS.find((p) => named(p, ['mountain']))?.id : undefined;
  const scored = PHOTOS.map((p) => ({ id: p.id, hits: weighed(p, words) })).filter((x) => x.hits).sort((a, b) => b.hits - a.hits);
  // A word deep in a photo's tags only counts after the photos of the wish's themes.
  const byName = scored.filter((x) => x.hits >= 2).slice(0, 6).map((x) => x.id), faint = scored.filter((x) => x.hits < 2).slice(0, 3).map((x) => x.id);
  const themes = themesIn(text).slice(0, 3).map(({ theme }) => theme);
  // `Go to Bali` names a place, so it is a trip, even though no travel word was used.
  const travel = THEMES.find((t) => t.id === 'travel')!;
  if (subjects.length && !themes.includes(travel)) themes.push(travel);
  const decks = themes.map((theme) => theme.photos.split(' ')), dealt: string[] = [];
  for (let round = 0; decks.some((d) => d.length > round); round++) for (const deck of decks) if (deck[round]) dealt.push(deck[round]!);
  return [...new Set([...also, ...(shown ? [shown] : []), ...(standIn ? [standIn] : []), ...own, ...byName, ...dealt, ...faint])];
}

export function match(sentence: string): Plan {
  const found = themesIn(sentence), main = found[0]?.theme, random = rng(hash(wordsOf(sentence).join(' ')));
  const library = new Map(PHOTOS.map((p) => [p.id, p])), picked: string[] = [];
  const take = (id: string | undefined) => { if (id && library.has(id) && !picked.includes(id)) picked.push(id); };

  // Each wish is dealt its own pictures in turn, so eight wishes get eight shares of the board.
  // Places are only looked up when they are wanted: `less Netflix` and `never go back to Paris` are not wishes for them.
  const wishes = wishesIn(sentence).map((w) => {
    const want = wanted(w.text), subjects = w.subjects.filter((s) => wordsOf(s).some((word) => want.includes(word)));
    return { ...w, subjects, hand: handFor(w.text, subjects), want };
  });
  const finds: string[] = [];
  for (const w of wishes) for (const s of w.subjects) {
    const find = tidy(s, LIMITS.find);
    if (find && !libraryShows(s) && !finds.some((f) => f.toLowerCase() === find.toLowerCase())) finds.push(find);
  }
  finds.splice(LIMITS.finds);
  // Fewer, bigger pictures for a few wishes; two or so each for a long list.
  const hands = wishes.map((w) => w.hand).filter((h) => h.length), most = Math.min(18, Math.max(12, hands.length * 2 + 6)) - finds.length;
  for (let round = 0; picked.length < most && hands.some((h) => h.length > round); round++) for (const hand of hands) if (picked.length < most) take(hand[round]);
  // Filling up never brings back what someone wants less of: `give up coffee` gets no coffee cup.
  const want = wanted(sentence), unwanted = wordsOf(sentence).filter((w) => w.length > 2 && !STOP.has(w) && !want.includes(w));
  const fine = (id: string) => !unwanted.length || !named(library.get(id)!, unwanted);
  for (const id of FILLER) if (picked.length < (hands.length || finds.length ? most : 18) && fine(id)) take(id);
  for (const p of PHOTOS) if (picked.length < LIMITS.photos[0] && fine(p.id)) take(p.id);
  for (const p of PHOTOS) if (picked.length < LIMITS.photos[0]) take(p.id);

  // The wishes go on the board in the person's own words. Wishes that only repeat a theme make room for the rest.
  // A wish with no picture to go with it (`Become a lawyer`) still belongs on the board, in words.
  const heard = wishes.filter((w) => w.hand.length || w.subjects.length || w.want.some((word) => word.length > 2 && word.length < 20 && /\p{L}/u.test(word)));
  const shown: typeof heard = [], themesShown = new Set<string>();
  for (const w of heard) {
    const theme = themesIn(w.text)[0]?.theme.id ?? w.text;
    if (w.subjects.length || !themesShown.has(theme)) { shown.push(w); themesShown.add(theme); }
  }
  for (const w of heard) if (!shown.includes(w)) shown.push(w);
  const said = shown.slice(0, 5).sort((a, b) => heard.indexOf(a) - heard.indexOf(b)).map((w) => ({ w, text: tidy(w.caption, LIMITS.wordLength) })).filter((l) => l.text);
  // Each wish's words go on the photo that shows it: the one found for it, or its own best photo in the library.
  const used = new Set<string>();
  const lines: { text: string; photo?: string; find?: string }[] = said.map(({ w, text }) => {
    const find = w.subjects.map((s) => finds.find((f) => f.toLowerCase() === tidy(s, LIMITS.find).toLowerCase())).find((f) => f && !used.has(`find:${f.toLowerCase()}`));
    const photo = w.hand.slice(0, 6).find((id) => picked.includes(id) && !used.has(id));
    if (find) used.add(`find:${find.toLowerCase()}`);
    if (photo) used.add(photo);
    return { text, ...(photo ? { photo } : {}), ...(find ? { find } : {}) };
  });
  // A wish with no photo of its own (`Become a lawyer`, or words the library cannot read) is still written on
  // a photo, one no other wish is on, rather than left floating over somebody else's.
  for (const line of lines) if (!line.photo && !line.find) {
    const spare = picked.find((id) => !used.has(id) && !lines.some((l) => l.photo === id));
    if (spare) { line.photo = spare; used.add(spare); }
  }
  // One wish on its own also gets a line from its theme, like a friend's note beside it.
  if (lines.length === 1 && main) lines.push({ text: main.says[Math.floor(random() * main.says.length)]! });

  const themes = found.slice(0, 3).map((f) => f.theme), cards = [...new Set(themes.flatMap((t) => t.cards.split(' ').slice(0, 2)))].slice(0, 2);
  const styles: Lettering[] = ['serif', 'italic', 'label', 'typed'], first = Math.floor(random() * styles.length);
  const words = lines.length ? lines.map((line, i) => ({ ...line, style: styles[(first + i) % styles.length]! })) : [{ text: 'this is my year', style: 'serif' as Lettering }];
  return {
    name: main?.title ?? tidy(finds[0] ?? wishes.find((w) => w.subjects.length)?.subjects[0] ?? 'My 2027', LIMITS.name),
    layout: main?.layout ?? 'grid',
    paper: main?.paper ?? '#f4efe9',
    photos: mix(picked, random),
    // Several wishes already fill the board with words. Cards are for boards with few.
    cards: [...new Set([...cards, 'year'])].slice(0, Math.max(0, 3 - words.length)),
    words,
    finds,
  };
}

/**
 * The word and its plain forms: `lakes` finds lake, `flying` finds fly. A stem must be three letters with a vowel
 * in it, so `going` does not become `go` and match every golden and goal on the shelf.
 */
export function stems(word: string): string[] {
  const out = [word];
  for (const end of ['s', 'es', 'ing']) if (word.endsWith(end)) out.push(word.slice(0, -end.length));
  return [...new Set(out)].filter((s) => s.length >= 3 && /[aeiouy]/.test(s));
}

/** Shuffle lightly, so neighbouring photos are not all from the same theme. */
function mix<T>(items: T[], random: () => number): T[] {
  return items.map((item, i) => ({ item, at: i + random() * 7 })).sort((a, b) => a.at - b.at).map((x) => x.item);
}
