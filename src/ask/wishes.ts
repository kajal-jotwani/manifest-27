/**
 * Reading what someone wrote as separate wishes. A list of eight wishes should become a board with all
 * eight on it: pictures for each, the wish itself in their words, and the places and sights the library
 * cannot show, such as Mount Fuji, named so they can be looked up.
 *
 * Only places and sights are ever looked up. A search for `Sarah`, `Mom` or `Python` would put a stranger,
 * or something unrelated, on someone's board, so names of people, languages, brands and everyday words
 * are left to the library.
 */
export interface Wish {
  /** One line, or one part of a sentence, as it was written. */
  text: string;
  /** The same wish, short enough for a note on the board. */
  caption: string;
  /** The place or sight a photo should show, such as `Mount Fuji` or `northern lights`. */
  subject: string | null;
  /** Every place or sight named in the wish, `subject` first: `Santorini and Mykonos` is two. */
  subjects: string[];
}

/** `Mt. Fuji` is one thing, not the end of a sentence. */
const ABBREVIATED = /\b(Mt|Mtn|St|Ste|Dr|Mr|Mrs|Ms|Jr|Sr|Ft|Pt|vs)\./gi;
const prepare = (text: string): string => text.replace(/[’‘]/g, "'").replace(ABBREVIATED, '$1');
/** `My goals for 2027:` and `Bucket list` head a list. They are not wishes. */
const HEADING = /^(?:my\s+)?(?:20\d\d\s+)?(?:goals?|wish(?:es)?|wish list|resolutions?|vision(?: board)?|plans?|dreams?|bucket list|to ?do(?: list)?|intentions?|list)(?:\s+for\s+(?:20\d\d|the year|this year|next year))?$/i;

/** Lines, sentences, list items and commas each hold one wish. */
export function partsOf(text: string): string[] {
  return prepare(text)
    .split(/\n+|[.!?;]+(?=\s|$)|[。！？；，、]+|,\s+|:\s+|\s[-–—•·]\s/)
    .map((part) => part.replace(/^\s*(?:[-–—•*·▪●◦>]+|\d{1,2}[.)]|\(?[a-h]\))\s*/i, '').replace(/:$/, '').trim())
    .filter((part) => /\p{L}/u.test(part) && !HEADING.test(part));
}

const OPENING = new RegExp(
  '^(?:(?:and|also|then|plus|so|but|oh|ok|okay|finally|really|just|lastly|next)[,\\s]+)*' +
  "(?:(?:this year|in 2027|next year|in the new year|for 2027)[,\\s]+)?" +
  "(?:i\\s*(?:(?:really|also|finally|just|truly|definitely|still|seriously|actually)\\s+)*" +
  "(?:want(?:\\s+to)?|wanna|wish(?:\\s+to)?|hope(?:\\s+to)?|plan(?:\\s+to)?|need(?:\\s+to)?|intend\\s+to|aim\\s+to|would\\s+(?:like|love)\\s+to|'d\\s+(?:like|love)\\s+to|" +
  "am\\s+(?:going|gonna|ready)(?:\\s+to)?|'m\\s+(?:going|gonna|ready)(?:\\s+to)?|will|'ll|must|should|have\\s+to|get\\s+to|can)\\s+|" +
  '(?:want|wish|hope|plan|need|going|ready)\\s+to\\s+|to\\s+|my\\s+(?:goal|dream|wish|plan)\\s+is\\s+to\\s+)', 'i');
const CLOSING = /[\s,]*\b(?:this year|in 2027|by 2027|for 2027|next year|in the new year|this time)\s*$/i;
const LINKS = new Set('to the a an of in on at for with and or but my our your his her their this that from into by as so'.split(' '));
const LONGEST = 30;
/** Cut between whole characters, so an emoji is never left in halves. */
const cut = (text: string, length: number): string => Array.from(text).slice(0, length).join('');

/** The wish without `I want to` and `this year`, which every wish has, cut down to fit a note. */
export function captionOf(text: string, subject: string | null): string {
  const said = text.replace(OPENING, '').replace(CLOSING, '').replace(/\s+/g, ' ').trim() || text.trim();
  if (Array.from(said).length <= LONGEST) return said;
  // `Travel to Japan to visit Mount Fuji`: the named thing, and the word that says what to do with it.
  if (subject) {
    const at = said.indexOf(subject);
    if (at >= 0) {
      const before = said.slice(0, at).trim().split(/\s+/).filter(Boolean), lead: string[] = [];
      while (before.length && lead.length < 3) {
        const word = before.pop()!;
        lead.unshift(word);
        if (!LINKS.has(word.toLowerCase())) break;
      }
      const short = [...lead, subject].join(' ');
      if (lead.length && !LINKS.has(lead[0]!.toLowerCase()) && short.length <= LONGEST) return short;
      return cut(subject, LONGEST);
    }
  }
  const clause = said.split(/\s+(?:and|but|so|because|while|then|since)\s+/i)[0]!;
  if (Array.from(clause).length <= LONGEST) return clause;
  const words = cut(said, LONGEST + 1).split(/\s+/);
  if (Array.from(said)[LONGEST] !== ' ') words.pop();
  while (words.length > 1 && LINKS.has(words.at(-1)!.toLowerCase())) words.pop();
  return words.join(' ') || cut(said, LONGEST);
}

/* ---------- places and sights ---------- */

const JOINS = new Set('of de del della da di du la le el los las van von der den the'.split(' '));
/** Capitalised, and never a place: months, days, brands, languages, titles of study. */
const NOT_PLACES = new Set(`i i'm i'd i'll i've january february march april may june july august september october november december
monday tuesday wednesday thursday friday saturday sunday mondays tuesdays wednesdays thursdays fridays saturdays sundays weekends
god ok okay christmas easter halloween diwali eid ramadan hanukkah thanksgiving new year's
google youtube netflix instagram tiktok amazon apple iphone ipad mac tesla spotify linkedin facebook twitter microsoft uber airbnb etsy shopify duolingo strava
english french spanish italian german japanese chinese mandarin cantonese korean portuguese arabic hindi russian dutch greek turkish swedish polish urdu bengali tamil
python javascript java excel photoshop figma react sql
phd mba bsc msc ba ma ielts toefl sat gre gmat cpa cfa bar
mom mum dad mother father grandma grandpa granny nana papa sister brother aunt uncle cousin wife husband partner boyfriend girlfriend fiance fiancee baby son daughter kids family friends
me myself us in on at to of and or the a an my more less this next every`.split(/\s+/));
/** First names that often follow `visit`, `with` or `see`: they are people, not destinations. */
const FIRST_NAMES = new Set(`james john robert michael william david richard joseph thomas charles chris christopher daniel matthew anthony mark paul steven andrew josh joshua kevin brian george tim timothy ryan jacob jake jack tom tommy sam ben ben alex max leo luke noah liam ethan oliver harry charlie adam nick nathan dan dave mike joe jim bob bill steve tony peter henry ali omar raj arjun rahul amit rohan
mary patricia jennifer linda elizabeth barbara susan jessica jess sarah sara karen lisa nancy betty sandra ashley emily emma olivia ava sophia sophie mia isabella chloe grace lily hannah anna amy kate katie laura rachel megan lucy ella zoe julia maria priya ananya neha pooja sana aisha fatima kajal meera riya
taylor oprah beyonce adele drake rihanna`.split(/\s+/));
/** Words before a name that make it a person: `with Sarah`, `marry Tom`, `meet Oprah`. */
const PERSONAL = new Set('with meet meeting marry marrying date dating call text hug see seeing visit visiting by for love thank invite and'.split(' '));
/** Words before a name that make it a place: `in London`, `to Bali`, `climb Kilimanjaro`. */
const PLACING = new Set('in to at from around across through near visit visiting explore exploring climb climbing hike hiking tour touring see seeing reach'.split(' '));
/** Words that make a phrase a sight whatever comes before it. */
const SIGHTS = /\b(mount|mt|mountains?|lake|loch|island|islands|isles?|beach|bay|tower|bridge|falls|canyon|park|temple|shrine|palace|castle|cathedral|wall|reef|lights|valley|desert|glacier|volcano|river|forest|national|old town|square|gate|pyramids?|alps|fjords?|coast|peninsula|cape|sea|ocean|city|museum|gardens?|marathon|ruins)\b/i;
/** Trailing words that say what to do at a place, not which place: `Japan trip`, `Bali holiday`. */
const DOING = /\s+(?:trip|trips|holiday|holidays|vacation|vacations|visit|tour|getaway|adventure|adventures|again|someday|soon|one day|regularly|often|daily|weekly)$/i;
/** Two-word places that start with a common word. */
const NEW_PLACES = /^new (zealand|york|orleans|delhi|mexico|england|jersey|hampshire|caledonia|south wales|brunswick)$/i;
const OPENERS = new Set('visit see climb go travel explore learn run start move live take make get find buy read write fly hike swim walk try eat cook spend have be become finally also more less stop quit save open launch join meet adopt plan book watch play enjoy keep build pay do drink sleep work study finish lose gain grow ride dance sing paint drive surf ski dive speak photograph sail kayak camp tour reach complete earn win marry'.split(' '));
const bare = (token: string): string => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
const isWordName = (w: string): boolean => /^\p{Lu}/u.test(w) && !NOT_PLACES.has(w.toLowerCase()) && !/^I'/.test(w) && !/^\p{Lu}{2,5}$/u.test(w);

/** Names written with capitals: `Mount Fuji`, `the Maldives`, `Statue of Liberty`, each with the word before it. */
function capitalised(text: string): { name: string; before: string }[] {
  const tokens = text.split(/\s+/).filter(Boolean), words = tokens.map(bare), out: { name: string; before: string }[] = [];
  // When Every Word Has A Capital, capitals say nothing about names. Only sights still count then.
  const shouting = words.length >= 3 && words.filter((w) => /^\p{Lu}/u.test(w)).length > words.length * 0.6;
  for (let i = 0; i < words.length; i++) {
    if (!isWordName(words[i]!)) continue;
    // A capital at the start of a wish is a name only when it is not a verb and a name goes on after it.
    if (i === 0 && (OPENERS.has(words[0]!.toLowerCase()) || JOINS.has(words[1]?.toLowerCase() ?? ''))) continue;
    let j = i;
    const phrase = [words[i]!];
    while (j + 1 < words.length && !/[,;:]$/.test(tokens[j]!)) {
      if (isWordName(words[j + 1]!)) { phrase.push(words[++j]!); continue; }
      if (JOINS.has(words[j + 1]!) && words[j + 2] && isWordName(words[j + 2]!)) { phrase.push(words[j + 1]!, words[j + 2]!); j += 2; continue; }
      break;
    }
    const name = phrase.join(' ');
    // `Santorini and Mykonos`: a name after `and` is the same kind of thing as the one before it.
    let before = (words[i - 1] ?? '').toLowerCase();
    if (before === 'and' && out.length) before = out.at(-1)!.before;
    if ((i > 0 || phrase.length > 1 || words.length === 1) && (!shouting || SIGHTS.test(name) || PLACING.has(before))) out.push({ name, before });
    i = j;
  }
  return out;
}

/** Places and sights named in lower case: `see the northern lights`, `climb kilimanjaro`, `go to bali`. */
const GOING = /\b(visit(?:ing)?|see(?:ing)?|climb(?:ing)?|hike|hiking|explore|exploring|tour(?:ing)?|(?:travel(?:l?ing)?|go(?:ing)?|fly(?:ing)?|mov(?:e|ing)|trip|holiday|vacation|honeymoon|road ?trip|backpack(?:ing)?)\s+(?:to|in|around|through|across)|live in|stand (?:on|at|in)|swim (?:with|in))\s+(?:the\s+)?([\p{L}'-]+(?:\s+[\p{L}'-]+){0,3})/giu;
const ENDS = new Set('to in and with this next for on at by before after every again more less of or but while when so this'.split(' '));
/** Words that follow `go to` and `see` without naming anything a search could find. */
const PLAIN = new Set(`my our your his her their some more a an old places place world country countries city cities town things people friends friend home work school gym beach sea ocean mountains mountain lake office doctor doctors dentist therapist therapy bed church class classes lessons college university uni store shops shop market supermarket park parents grandparents kids sunset sunsets sunrise sunrises concerts concert show shows movies movie cinema theatre it them there here somewhere everywhere abroad overseas new
mom mum dad mother father grandma grandpa granny nana sister brother aunt uncle cousin wife husband partner boyfriend girlfriend family baby wedding party parties events event bar bars pub club clubs restaurant restaurants cafe cafes hospital vet library meetings work job interview interviews`.split(/\s+/));

function lowercase(text: string): { name: string; before: string }[] {
  const out: { name: string; before: string }[] = [];
  for (const m of text.matchAll(GOING)) {
    const words: string[] = [];
    for (const word of m[2]!.split(/\s+/)) {
      if (ENDS.has(word.toLowerCase()) || /\d/.test(word)) break;
      words.push(word);
    }
    const name = words.join(' ');
    const ok = words.length && !OPENERS.has(words[0]!.toLowerCase()) && (NEW_PLACES.test(name) || (!PLAIN.has(words[0]!.toLowerCase()) && words.some((w) => !PLAIN.has(w.toLowerCase()))));
    if (ok) out.push({ name, before: m[1]!.toLowerCase().split(/\s+/).at(-1)! });
  }
  return out;
}

/** Is this a place or sight, rather than a person, a language or an everyday thing? */
function placeLike({ name, before }: { name: string; before: string }): boolean {
  const words = name.toLowerCase().split(/\s+/);
  if (words.every((w) => NOT_PLACES.has(w) || PLAIN.has(w))) return false;
  if (SIGHTS.test(name) || NEW_PLACES.test(name)) return true;
  // `Sarah`, `Jake`, `Taylor Swift`: a first name is a person unless something says it is a place.
  if (FIRST_NAMES.has(words[0]!)) return false;
  // A single capitalised word after `with` or `marry` is a person; after `in` or `to` it is a place.
  if (words.length === 1 && PERSONAL.has(before) && !PLACING.has(before)) return false;
  return true;
}

/** The places and sights in a wish, most specific first. `Visit Mom in Chicago` gives Chicago, never Mom. */
export function subjectsOf(text: string): string[] {
  const said = prepare(text), found: string[] = [];
  for (const candidate of [...capitalised(said), ...lowercase(said)]) {
    if (!placeLike(candidate)) continue;
    const name = candidate.name.replace(/^the\s+/i, '').replace(DOING, '').trim();
    if (name.length > 2 && name.length <= 40 && !found.some((f) => f.toLowerCase().includes(name.toLowerCase()))) {
      for (let i = found.length - 1; i >= 0; i--) if (name.toLowerCase().includes(found[i]!.toLowerCase())) found.splice(i, 1);
      found.push(name);
    }
  }
  return found.sort((a, b) => b.split(' ').length - a.split(' ').length);
}

export const subjectOf = (text: string): string | null => subjectsOf(text)[0] ?? null;

export function wishesIn(text: string): Wish[] {
  return partsOf(text).slice(0, 12).map((part) => {
    const subjects = subjectsOf(part), subject = subjects[0] ?? null;
    return { text: part, subject, subjects, caption: captionOf(part, subject) };
  });
}

/* ---------- asking for a picture ---------- */

const PICTURE = '(?:pictures?|photos?|photographs?|images?|pics?|snaps?|shots?)';
/** The app is being asked: `can you`, `please`, `add`, or the board or library is named. */
const ADDRESSED = /\b(?:can|could|would|will) you\b|\bplease\b|\bpls\b|\bboard\b|\blibrary\b|^\s*(?:(?:ok|okay|hey|hi|so|now|also|and)[,\s]+)*(?:please\s+)?(?:add|put|get|find|show|give|bring|include|stick|insert|fetch|grab|search|look|place|pin|swap|use)\b/i;
/** Wishes about photos: taking them, printing them, being in them. */
const PHOTOGRAPHER = /\b(?:take|taking|took|shoot|shooting|capture|capturing|print|printing|post|posting|frame|framing|edit|editing|learn|learning|photograph|photographing|better at|selfie|with my|with me|of me|of us|of myself|in a magazine|camera)\b/i;
const OF_THING = new RegExp(`\\b${PICTURE}\\s+(?:of|with|showing)\\s+(.+)`, 'iu');
const THING_PICTURE = new RegExp(`(?:^|\\b(?:a|an|some|the|me|us|any|few|couple of|add|get|find|put|show|give|bring|include|fetch|grab|more|another)\\s+)((?:[\\p{L}\\p{N}'-]+\\s+){1,4}?)${PICTURE}\\b`, 'giu');
const ONTO_BOARD = /\b(?:add|put|stick|pin|place|include|get|want|need|like)\s+(.+?)\s+(?:on|to|onto|in|into)\s+(?:my|the|this|our)\s+(?:vision\s+)?board\b/i;
/** `Can you get me Mount Fuji?`: asked politely, any of these verbs asks for a picture. */
const POLITE_THING = /\b(?:(?:can|could|would|will) you|please)\s+(?:please\s+)?(?:add|show|find|get|fetch|grab|include|put|bring|give|pull up)(?:\s+(?:me|us))?\s+(.+)$/i;
/** `Add Mount Fuji`, `Show me sunsets`: only these verbs, said to the app, and only about a few words. */
const ADD_THING = /^\s*(?:(?:ok|okay|hey|hi|so|now|also|and)[,\s]+)*(?:add|show|include|fetch|grab|insert|stick|pin)(?:\s+(?:me|us))?\s+((?:\S+\s*){1,5})$/i;
const MISSING = new RegExp(`\\b(?:(?:don't|do not|can't|cannot|couldn't|didn't|did not)\\s+(?:see|find|spot)|(?:there's|there is|there are|there's)\\s+no|no|missing)\\s+(?:any\\s+|a\\s+|an\\s+)?(.+?)(?:\\s+${PICTURE}|\\s+in\\s+(?:the|your)\\s+library|$)`, 'iu');
const PLEASE = /^\s*(.+?)\s+(?:please|pls)\s*$/i;
const TRAILING = new RegExp(`\\s+(?:(?:on|to|onto|in|into|for)\\s+(?:my|the|this|our)\\s+(?:vision\\s+)?board|please|pls|for me|for us|from (?:the )?(?:library|commons|wikimedia|internet|web)|too|as well|instead|there|here|${PICTURE})\\b.*$`, 'i');
const LEADING = /^(?:(?:get|add|find|show|put|give|bring|include|fetch|grab|a|an|the|some|any|me|us|more|few|nice|good|great|beautiful|lovely|pretty|real|proper|another|one|couple of|of|in|at|from|on)\s+)+/i;
/** Words that point back to a thing named before: `Can you get me one?` */
const POINTING = /^(?:one|it|that|this|them|those|these|some|any)$/i;
const NOTHING = /^(?:a|an|the|some|any|me|us|myself|ourselves|something|anything|everything|stuff|things?|it|them|this|that|one|those|these|my|our|your|his|her|their)\b/i;

function thingsIn(found: string): string[] {
  return found.replace(TRAILING, '').split(/\s*(?:,|&|\band\b)\s*/i)
    .map((t) => t.replace(LEADING, '').replace(/[^\p{L}\p{N}'\s-]+/gu, ' ').replace(/\s+/g, ' ').trim())
    .filter((t) => /\p{L}/u.test(t) && t.length <= 40);
}

/**
 * `Can you get me a Mount Fuji image on my vision board?` asks for a picture, not for a new board. Returns
 * what to find, or null when the words are a wish for the year. Only short messages that speak to the app
 * count: a long list that mentions photos, or `take better photos of birds`, is a list of wishes.
 */
export function pictureAsk(text: string): string[] | null {
  const said = prepare(text).trim();
  const sentences = said.split(/\n+|[.!?]+(?=\s|$)/).map((s) => s.trim()).filter(Boolean);
  if (!said || said.length > 280 || sentences.length > 3) return null;
  // What earlier sentences said was missing: `I don't see Kilimanjaro in the library. Can you get it for me?`
  const named: string[] = [];
  for (const sentence of sentences) {
    const missing = sentence.match(MISSING)?.[1];
    if (missing) named.push(...thingsIn(missing).filter((t) => !NOTHING.test(t)));
  }
  for (const sentence of [...sentences].reverse()) {
    if (PHOTOGRAPHER.test(sentence)) continue;
    const pictured = [...sentence.matchAll(THING_PICTURE)].map((m) => m[1]!);
    // `I need a pic of a red vespa` asks; `I want to get photos of the northern lights` is a wish.
    const asked = ADDRESSED.test(sentence) || ((!!pictured.length || OF_THING.test(sentence)) && /^\s*(?:i\s*(?:need|want|'d like|would like)|need|want)\s+(?!to\b)/i.test(sentence));
    if (!asked) continue;
    // `Mount Fuji please` asks for Mount Fuji; `more travel please` is still a wish.
    const please = sentence.match(PLEASE)?.[1], sight = (t?: string) => !!t && (SIGHTS.test(t) || subjectsOf(t).length > 0);
    const found = [sentence.match(OF_THING)?.[1], ...pictured, sentence.match(ONTO_BOARD)?.[1], sentence.match(POLITE_THING)?.[1], sentence.match(ADD_THING)?.[1], sight(please) ? please : undefined].filter((f): f is string => !!f);
    for (const candidate of found) {
      const things = thingsIn(candidate);
      if (things.length && things.every((t) => POINTING.test(t)) && named.length) return [...new Set(named)].slice(0, 3);
      const real = things.filter((t) => !NOTHING.test(t) && !POINTING.test(t));
      if (real.length) return [...new Set([...real, ...(pictured.length > 1 ? pictured.flatMap(thingsIn).filter((t) => !NOTHING.test(t)) : [])])].slice(0, 3);
    }
    if (named.length) return [...new Set(named)].slice(0, 3);
  }
  return null;
}
