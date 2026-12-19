import raw from './photos.json';

export type PhotoKind = 'travel' | 'home' | 'work' | 'food' | 'nature' | 'city' | 'sport' | 'play';

export interface Photo {
  id: string;
  kind: PhotoKind;
  name: string;
  tags: string;
  /** Height divided by width. */
  a: number;
  /** Main colour, shown while the picture loads. */
  tint: string;
  /** Where it came from. All of them are CC0. */
  page: string;
  by: string;
}

export const PHOTOS = raw as Photo[];
const BY_ID = new Map(PHOTOS.map((p) => [p.id, p]));
export const photoById = (id: string): Photo | undefined => BY_ID.get(id);

export const KINDS: [PhotoKind | 'all', string][] = [
  ['all', 'All'], ['travel', 'Travel'], ['home', 'Home'], ['work', 'Work'], ['food', 'Coffee and food'], ['nature', 'Nature'], ['city', 'City'], ['sport', 'Fitness and sport'], ['play', 'Pets and play'],
];

const haystack = new Map(PHOTOS.map((p) => [p.id, ` ${p.name} ${p.tags} ${p.kind} `.toLowerCase()]));

/** Every word typed has to match the start of some word on the photo. */
export function searchPhotos(text: string, kind: PhotoKind | 'all' = 'all'): Photo[] {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/(es|s)$/, '') : w));
  return PHOTOS.filter((p) => (kind === 'all' || p.kind === kind) && words.every((w) => haystack.get(p.id)!.includes(` ${w}`)));
}
