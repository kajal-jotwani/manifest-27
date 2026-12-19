/**
 * Pictures the library does not have, such as Mount Fuji, are looked up on Wikimedia Commons. Only free
 * ones are kept (CC0 or public domain, so nobody has to credit anyone), and only photos: Commons also holds
 * maps, woodblock prints and satellite pictures, which are scored down rather than shown.
 *
 * The browser asks Commons itself. Commons allows that for anonymous requests, and the search words are
 * all it is sent.
 */
export interface Found {
  /** The file's name on Commons, without `File:` or its extension. */
  title: string;
  /** Its page on Commons, which says who made it and under what terms. */
  page: string;
  /** A small copy for the tray. */
  thumb: string;
  /** A copy big enough for a board. */
  url: string;
  /** Natural height divided by width. */
  a: number;
  licence: 'cc0' | 'pd';
  by: string;
}

const API = 'https://commons.wikimedia.org/w/api.php';
const BIG = 1280, TILE = 330;

/** Words in a file name that say it is not a photo, or not a photo of the thing itself. */
const NOT_PHOTO = /\b(maps?|satellite|diagram|logo|flags?|coat of arms|stamps?|coins?|posters?|prints?|woodblock|ukiyo|hokusai|hiroshige|paintings?|painted|drawings?|illustrations?|engraving|lithograph|sketch|chart|scan|manuscript|document|newspaper|postcards?|emblem|seal|banknote|cartoon|screenshot|ticket|brochure|catalogue|leaflet|stereo|render|model)\b/i;
/** Public-domain photos are often from armed forces, which turn a mountain into a flypast. */
const UNIFORM = /\b(air force|air base|navy|army|usaf|usmc|uss|squadron|marines?|military|soldiers?|aircraft|vaw|cvw|nara|dod|hawkeyes?)\b/i;
/** What a vision board wants: places and views, not events. Commons has plenty of both. */
const VIEW = /\b(mount|mountains?|temples?|shrines?|castle|lakes?|beach|bay|gardens?|streets?|skyline|view|sunset|sunrise|dusk|landscape|river|island|coast|park|tower|bridge|falls|waterfall|valley|forest|snow|night|cityscape|harbou?r|old town|panorama|blossom|sakura|autumn|spring|summer|winter)\b/i;
const DULL = /\b(association|conference|meeting|simulation|disaster|accident|exhibition|exhibit|museum|prize|award|ceremony|press|protest|election|parliament|court|hospital|lecture|seminar|workshop|signage|menu|receipt|packaging|wikimania|wiki|editathon|chocolates?|kfc|fast food|store|shop front|interior)\b/i;
/** Names a camera gives a file say nothing about what is in it. */
const CAMERA = /^(img|dsc|dscn|dscf|p|pict|photo|image)[\s_-]?\d/i;

interface Page {
  title: string;
  index?: number;
  imageinfo?: { thumburl?: string; url?: string; descriptionurl?: string; width: number; height: number; thumbwidth?: number; thumbheight?: number; mime: string; extmetadata?: Record<string, { value?: string }> }[];
}

const plain = (html = ''): string => html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const words = (text: string): string[] => text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
/** The same view, numbered or dated differently, is shown once. */
const sameView = (title: string): string => words(title.replace(/\d+/g, ' ')).filter((w) => !/^(jpg|jpeg|png|webp|file)$/.test(w)).slice(0, 6).join(' ');

/** Scores one search result, or returns null when it must not be used. Exported for the tests. */
export function judge(page: Page, asked: string[]): (Found & { score: number }) | null {
  const info = page.imageinfo?.[0];
  if (!info?.thumburl || !info.descriptionurl) return null;
  const licence = (info.extmetadata?.License?.value ?? '').toLowerCase();
  const free = licence === 'cc0' ? 'cc0' : /^pd(-|$)/.test(licence) ? 'pd' : null;
  if (!free || !/^image\/(jpeg|png|webp)$/.test(info.mime)) return null;
  const a = info.height / info.width;
  if (Math.min(info.width, info.height) < 600 || a < 0.5 || a > 2) return null;
  const title = page.title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ').trim();
  // Whole words only: `mount` is not `mountain`. Plurals and `Mt` for `Mount` count.
  const said = words(title), has = (w: string) => said.some((s) => s === w || s === `${w}s` || s === `${w}es` || (w === 'mount' && s === 'mt') || (w === 'mt' && s === 'mount'));
  const hits = asked.filter(has).length, distinct = asked.filter((w) => !GENERIC.test(w));
  // Search also matches a file's description, which is often a list of everything near it. The name must say it,
  // and say the part of it that is not shared with other places.
  if (asked.length && (!hits || (distinct.length && !distinct.some(has)))) return null;
  let score = -(page.index ?? 0) * 0.15 + hits * 2 + (asked.length && hits === asked.length ? 3 : 0);
  if (free === 'cc0') score += 2;
  if (info.mime !== 'image/jpeg') score -= 3;
  if (NOT_PHOTO.test(title)) score -= 9;
  if (UNIFORM.test(title)) score -= 5;
  if (CAMERA.test(title)) score -= 1;
  // The library's own photos came from Unsplash by way of Commons. Those uploads are made to be looked at.
  if (/\bunsplash\b/i.test(title)) score += 3;
  if (VIEW.test(title)) score += 2;
  if (DULL.test(title)) score -= 4;
  // Commons sizes its copies in fixed steps, and a picture smaller than the step is served as it is.
  const url = info.thumburl.split('?')[0]!, thumb = url.includes(`/${BIG}px-`) ? url.replace(`/${BIG}px-`, `/${TILE}px-`) : url;
  return { title, page: info.descriptionurl, url, thumb, a, licence: free, by: plain(info.extmetadata?.Artist?.value).slice(0, 120), score };
}

const asked = new Map<string, Promise<Found[]>>();

/** Wait for a job that others may share, giving up when this caller stops, without stopping the job. */
export function until<T>(job: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return job;
  if (signal.aborted) return Promise.reject(new DOMException('Stopped', 'AbortError'));
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(new DOMException('Stopped', 'AbortError'));
    signal.addEventListener('abort', stop, { once: true });
    job.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}
/** Words a name can share with any number of other places. `Lake Como` must say Como. */
const GENERIC = /^(mount|mt|mountains?|lake|loch|island|islands|beach|bay|river|city|park|tower|bridge|falls|national|great|old|new|north|northern|south|southern|east|west|lights|sea|ocean|temple|castle|palace|valley|desert|forest|coast)$/;
const FILLER = new Set('the and for with from into onto pictures picture photos photo images image'.split(' '));

/** Free photos of `query`, best first. Fails when Commons cannot be reached; finding nothing is an empty list. */
export function findPictures(query: string, signal?: AbortSignal): Promise<Found[]> {
  const text = query.replace(/[^\p{L}\p{N}\s'’-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!text) return Promise.resolve([]);
  const key = text.toLowerCase(), known = asked.get(key);
  if (known) return until(known, signal);
  // Two searches at once: one among files marked CC0, where the free photos are, and one among everything,
  // for public-domain photos that only the licence check below can tell apart.
  const search = (extra: string) => {
    const params = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', origin: '*',
      generator: 'search', gsrnamespace: '6', gsrlimit: '50', gsrsearch: `${text} filetype:bitmap${extra}`,
      prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'License|Artist', iiurlwidth: String(BIG),
    });
    return fetch(`${API}?${params}`, { credentials: 'omit' })
      .then((res) => { if (!res.ok) throw new Error(`Commons answered ${res.status}`); return res.json() as Promise<{ query?: { pages?: Page[] } }>; })
      .then((data) => data.query?.pages ?? []);
  };
  const job = Promise.allSettled([search(' incategory:CC-zero'), search('')]).then((both) => {
    if (both.every((r) => r.status === 'rejected')) throw (both[0] as PromiseRejectedResult).reason;
    const want = words(text).filter((w) => w.length > 2 && !FILLER.has(w)), seen = new Set<string>();
    return both.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])).flatMap((p) => judge(p, want) ?? []).sort((x, y) => y.score - x.score)
      .filter((f) => !seen.has(sameView(f.title)) && !!seen.add(sameView(f.title)))
      .map(({ score: _, ...found }) => found);
  });
  asked.set(key, job);
  // A failure is not remembered, so the next try asks again.
  job.catch(() => asked.delete(key));
  if (asked.size > 60) asked.delete(asked.keys().next().value!);
  return until(job, signal);
}
