/**
 * Reading what someone wrote as separate wishes. A list of eight wishes should become a board with all
 * eight on it: pictures for each, the wish itself in their words, and anything the library cannot show,
 * such as Mount Fuji, named so it can be looked up.
 */
export interface Wish {
  /** One line, or one part of a sentence, as it was written. */
  text: string;
  /** The same wish, short enough for a note on the board. */
  caption: string;
  /** A named place or thing a photo could show, such as `Mount Fuji` or `northern lights`. */
  subject: string | null;
}

/** `Mt. Fuji` is one thing, not the end of a sentence. */
const ABBREVIATED = /\b(Mt|Mtn|St|Ste|Dr|Mr|Mrs|Ms|Jr|Sr|Ft|Pt|vs)\./g;

/** Lines, sentences, list items and commas each hold one wish. */
export function partsOf(text: string): string[] {
  return text.replace(/[’‘]/g, "'").replace(ABBREVIATED, '$1')
    .split(/\n+|[.!?;]+(?=\s|$)|,\s+|\s[-–—•·]\s/)
    .map((part) => part.replace(/^\s*(?:[-–—•*·▪●◦>]+|\d{1,2}[.)]|\(?[a-h]\))\s*/i, '').trim())
    .filter((part) => /\p{L}/u.test(part));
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

/** The wish without `I want to` and `this year`, which every wish has, cut down to fit a note. */
export function captionOf(text: string, subject: string | null): string {
  const said = text.replace(OPENING, '').replace(CLOSING, '').replace(/\s+/g, ' ').trim() || text.trim();
  if (said.length <= LONGEST) return said;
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
      return subject.slice(0, LONGEST);
    }
  }
  const clause = said.split(/\s+(?:and|but|so|because|while|then|since)\s+/i)[0]!;
  if (clause.length <= LONGEST) return clause;
  const words = said.slice(0, LONGEST + 1).split(/\s+/);
  if (said.length > LONGEST && said[LONGEST] !== ' ') words.pop();
  while (words.length > 1 && LINKS.has(words.at(-1)!.toLowerCase())) words.pop();
  return words.join(' ') || said.slice(0, LONGEST);
}

const JOINS = new Set('of de del della da di du la le el los las van von der den the'.split(' '));
const NOT_NAMES = new Set('I I\'m I\'d I\'ll I\'ve January February March April May June July August September October November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday God OK Okay'.split(' '));
/** Words that start a wish with a capital only because they start it: `Visit the Statue of Liberty`. */
const OPENERS = new Set('visit see climb go travel explore learn run start move live take make get find buy read write fly hike swim walk try eat cook spend have be become finally also more less stop quit save open launch join meet adopt plan book watch play enjoy keep build pay do drink sleep work study finish lose gain grow ride dance sing paint drive surf ski dive'.split(' '));
const bare = (token: string): string => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** Names written with capitals: `Mount Fuji`, `the Maldives`, `Statue of Liberty`. */
function capitalised(text: string): string[] {
  const tokens = text.split(/\s+/).filter(Boolean), words = tokens.map(bare), out: string[] = [];
  const isName = (w: string) => /^\p{Lu}/u.test(w) && !NOT_NAMES.has(w) && !/^I'/.test(w);
  // Some people Capitalise Every Word. Capitals say nothing then.
  if (words.filter(isName).length > Math.max(2, words.length * 0.6)) return out;
  for (let i = 0; i < words.length; i++) {
    if (!isName(words[i]!) || (i === 0 && OPENERS.has(words[0]!.toLowerCase()))) continue;
    let j = i;
    const phrase = [words[i]!];
    while (j + 1 < words.length && !/[,;:]$/.test(tokens[j]!)) {
      if (isName(words[j + 1]!)) { phrase.push(words[++j]!); continue; }
      if (JOINS.has(words[j + 1]!) && words[j + 2] && isName(words[j + 2]!)) { phrase.push(words[j + 1]!, words[j + 2]!); j += 2; continue; }
      break;
    }
    // A capital at the start of a wish is only a name when another name follows it: `Mount Fuji at dawn`.
    if (i > 0 || phrase.length > 1) out.push(phrase.join(' '));
    i = j;
  }
  return out;
}

/** Places and sights named in lower case: `see the northern lights`, `climb kilimanjaro`. */
const GOING = /\b(?:visit(?:ing)?|see(?:ing)?|climb(?:ing)?|hike|hiking|explore|exploring|tour(?:ing)?|(?:travel(?:l?ing)?|go(?:ing)?|fly(?:ing)?|mov(?:e|ing)|trip|holiday|vacation|honeymoon|road ?trip|backpack(?:ing)?)\s+(?:to|in|around|through|across)|live in|stand (?:on|at|in)|swim with)\s+(?:the\s+)?([\p{L}'-]+(?:\s+[\p{L}'-]+){0,2})/giu;
const ENDS = new Set('to in and with this next for on at by before after every again more less of or but while when so'.split(' '));
/** Words that follow `go to` and `see` without naming anything a search could find. */
const PLAIN = new Set('my our your his her their some more a an new old places place world country countries city cities town things people family friends friend home work school gym beach sea ocean mountains mountain lake office doctor bed church class store shops shop park parents grandparents kids sunset sunsets sunrise sunrises concerts concert shows show movies movie it them there here somewhere everywhere abroad'.split(' '));

function lowercase(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(GOING)) {
    const words: string[] = [];
    for (const word of m[1]!.split(/\s+/)) {
      if (ENDS.has(word.toLowerCase()) || /\d/.test(word)) break;
      words.push(word);
    }
    if (words.length && !PLAIN.has(words[0]!.toLowerCase()) && words.some((w) => !PLAIN.has(w.toLowerCase()))) out.push(words.join(' '));
  }
  return out;
}

/** The one thing in a wish most worth a photo of its own: the most specific name, and of those the last. */
export function subjectOf(text: string): string | null {
  const said = text.replace(/[’‘]/g, "'").replace(ABBREVIATED, '$1');
  const names = [...capitalised(said), ...lowercase(said)].map((n) => n.replace(/^the\s+/i, '').trim()).filter((n) => n.length > 2 && n.length <= 40);
  if (!names.length) return null;
  return names.reduce((best, n) => (n.split(' ').length >= best.split(' ').length ? n : best));
}

export function wishesIn(text: string): Wish[] {
  return partsOf(text).slice(0, 12).map((part) => {
    const subject = subjectOf(part);
    return { text: part, subject, caption: captionOf(part, subject) };
  });
}

const PICTURE = '(?:pictures?|photos?|photographs?|images?|pics?|snaps?|shots?)';
const ASKING = /\b(?:add|get|find|put|show|give|bring|include|stick|insert|fetch|grab|pull|search|look|place|pin|paste|want|need|can|could|would|please)\b/i;
const OF_THING = new RegExp(`\\b${PICTURE}\\s+(?:of|with|showing)\\s+(.+)`, 'iu');
const THING_PICTURE = new RegExp(`\\b(?:a|an|some|the|me|us|any|few|couple of|add|get|find|put|show|give|bring|include|fetch|grab)\\s+((?:[\\p{L}\\p{N}'-]+\\s+){1,4}?)${PICTURE}\\b`, 'iu');
const ONTO_BOARD = /\b(?:add|put|stick|pin|place|include|get)\s+(.+?)\s+(?:on|to|onto|in|into)\s+(?:my|the|this|our)\s+(?:vision\s+)?board\b/i;
const TRAILING = /\s+(?:(?:on|to|onto|in|into)\s+(?:my|the|this|our)\s+(?:vision\s+)?board|please|pls|for me|from (?:the )?(?:library|commons|wikimedia|internet|web)|too|as well)\b.*$/i;
const LEADING = /^(?:(?:a|an|the|some|any|me|us|more|few|nice|good|great|beautiful|lovely|pretty|real|proper|new|another|one|couple of)\s+)+/i;

/**
 * `Can you get me a Mount Fuji image on my vision board?` asks for a picture, not for a new board. Returns
 * what to find, or null when the words are a wish for the year. Only short messages count: a long list that
 * mentions photos is still a list of wishes.
 */
export function pictureAsk(text: string): string[] | null {
  const said = text.replace(/[’‘]/g, "'").replace(ABBREVIATED, '$1').trim();
  const sentences = said.split(/\n+|[.!?]+(?=\s|$)/).map((s) => s.trim()).filter(Boolean);
  if (!said || said.length > 280 || sentences.length > 3) return null;
  for (const sentence of sentences.reverse()) {
    if (!ASKING.test(sentence)) continue;
    const found = sentence.match(OF_THING)?.[1] ?? sentence.match(THING_PICTURE)?.[1] ?? sentence.match(ONTO_BOARD)?.[1];
    if (!found) continue;
    const things = found.replace(TRAILING, '').split(/\s*(?:,|&|\band\b)\s*/i)
      .map((t) => t.replace(LEADING, '').replace(/[^\p{L}\p{N}'\s-]+/gu, ' ').replace(/\s+/g, ' ').trim())
      // `photos of my travels` is a wish to take photos, not a request for one of something.
      .filter((t) => /\p{L}/u.test(t) && t.length <= 40 && !/^(my|our|your|his|her|their|it|them|this|that|one|those|these)\b/i.test(t));
    if (things.length) return [...new Set(things)].slice(0, 3);
  }
  return null;
}
