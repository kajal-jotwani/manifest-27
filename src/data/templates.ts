import { compose, DRAFT_HEIGHT } from '../engine/ops';
import { UNIT, type Board, type FormatId, type LayoutId, type SheetId, type TopPiece } from '../engine/types';
import { cardById } from '../paint/cards';
import { photoById } from './photos';

export type Goal = 'travel' | 'home' | 'work' | 'city' | 'nature';
/** Card id, then centre and width as a share of the draft board, from 0 to 100. */
export type CardSpot = [card: string, x: number, y: number, w: number];

export interface Template {
  id: string;
  name: string;
  layout: LayoutId;
  goal: Goal | 'all';
  opens: FormatId;
  paper: string;
  seed: number;
  photos: string[];
  cards: CardSpot[];
  tags: string;
  alt: string;
}

const list = (ids: string) => ids.trim().split(/\s+/);

export const TEMPLATES: Template[] = [
  {
    id: 'everything', name: 'Everything board', layout: 'grid', goal: 'all', opens: 'pin', paper: '#f4efe9', seed: 3,
    photos: list('takeaway maldives room pug desk paris croissant seaside lilies palms kitchen canal cups peak flamingo packing cat laptop hibiscus sightsee bungalow wheel mistlake littlecar'),
    cards: [['anyway', 30, 40, 17], ['year', 62, 27, 14], ['yes', 67, 82, 27], ['paid', 88, 58, 13], ['slow', 14, 84, 20]],
    tags: 'a bit of everything mix coffee dog travel desk', alt: 'Tight grid of travel, coffee, a pug and a desk, with five quote cards',
  },
  {
    id: 'busy', name: 'Booked and busy', layout: 'collage', goal: 'work', opens: 'laptop', paper: '#e6d8c8', seed: 11,
    photos: list('desk laptop typing typewriter essentials stationery meeting notebook coins highrise takeaway pourover books neon gallery letters'),
    cards: [['time', 30, 30, 24], ['finish', 70, 76, 23], ['list', 88, 34, 13], ['her', 10, 62, 10]],
    tags: 'career job focus desk laptop coffee money', alt: 'Overlapping desk, laptop, notebook and tower pictures with a finish-time card',
  },
  {
    id: 'passport', name: 'Passport year', layout: 'grid', goal: 'travel', opens: 'story', paper: '#e6d8c8', seed: 5,
    photos: list('maldives packing bungalow canal paris palms castle valley sightsee littlecar coast wing whitetown lanterns desert train balloons'),
    cards: [['yes', 34, 30, 29], ['wait', 66, 78, 32], ['anyway', 84, 34, 16], ['year', 14, 70, 14]],
    tags: 'trip beach island europe holiday abroad', alt: 'Tight grid of islands, canals, deserts and city sights',
  },
  {
    id: 'wild', name: 'Wild and free', layout: 'polaroid', goal: 'nature', opens: 'paper', paper: '#c9d3c0', seed: 17,
    photos: list('deer mistlake valley hills greenvalley stars waterfall leaves meadow wildflowers'),
    cards: [['yes', 50, 50, 26], ['year', 88, 12, 12]],
    tags: 'outdoors animals dog hike mountains', alt: 'Instant photos of a deer, a misty lake, valleys and wildflowers on sage paper',
  },
  {
    id: 'slow', name: 'Slow living', layout: 'journal', goal: 'home', opens: 'pin', paper: '#f1d8da', seed: 7,
    photos: list('room kitchen plants lilies cups croissant greencup books letters roses tea candle reading vase bed cat lavender'),
    cards: [['slow', 30, 36, 22], ['home', 70, 70, 24], ['year', 80, 22, 14], ['paid', 13, 74, 13]],
    tags: 'cosy calm morning coffee flowers rest', alt: 'Pictures of a quiet room, a candle, coffee and flowers with pink gaps between them',
  },
  {
    id: 'nights', name: 'City nights', layout: 'grid', goal: 'city', opens: 'story', paper: '#1c1a19', seed: 13,
    photos: list('neon lights paris skyline disco concert taxi cafe friends gallery crossing riverdusk bridge lanterns'),
    cards: [['neon', 32, 34, 26], ['wait', 68, 80, 30], ['year', 84, 26, 14], ['anyway', 13, 72, 15]],
    tags: 'night neon party lights', alt: 'Dark grid of light trails, towers, a concert and yellow cabs',
  },
  {
    id: 'away', name: 'Out of office', layout: 'collage', goal: 'travel', opens: 'pin', paper: '#bccbd8', seed: 19,
    photos: list('sailboat whitetown roadtrip wing bungalow beachsand surf bridge pool citrus tea desert balloons seaside waterfall fjord maldives'),
    cards: [['pass', 34, 24, 30], ['yes', 62, 82, 28], ['year', 86, 50, 13]],
    tags: 'trip holiday beach road abroad', alt: 'Overlapping sea, road and sky pictures on dusty blue paper with a boarding pass',
  },
  {
    id: 'mornings', name: 'Soft mornings', layout: 'polaroid', goal: 'home', opens: 'laptop', paper: '#f4efe9', seed: 23,
    photos: list('bed pourover croissant window plants berries reading greencup vase room'),
    cards: [['slow', 50, 50, 19], ['home', 85, 86, 18]],
    tags: 'cosy calm kitchen coffee slow rest', alt: 'Instant photos of a bright bed, plants, berries and coffee on cream paper',
  },
  {
    id: 'glow', name: 'Main character', layout: 'collage', goal: 'all', opens: 'paper', paper: '#f1d8da', seed: 37,
    photos: list('flamingo disco citrus sunflower hibiscus balloons littlecar facade pool vinyl roses skate pug takeaway ferris berries clouds palms'),
    cards: [['neon', 30, 26, 23], ['her', 88, 58, 10], ['anyway', 60, 80, 16], ['year', 13, 68, 13]],
    tags: 'confidence fun mix bold', alt: 'Overlapping mix of bright pictures on blush paper with a neon card',
  },
  {
    id: 'outside', name: 'Go outside', layout: 'grid', goal: 'nature', opens: 'story', paper: '#c9d3c0', seed: 31,
    photos: list('deer valley hills greenvalley fjord fog leaves meadow coast ridges peak wave sunflower snow climb aurora'),
    cards: [['anyway', 28, 34, 16], ['yes', 66, 80, 28], ['her', 90, 42, 9]],
    tags: 'outdoors hike animals mountains', alt: 'Tight grid of meadows, mountains, sea and a climber on a summit',
  },
  {
    id: 'focus', name: 'Head down', layout: 'journal', goal: 'work', opens: 'pin', paper: '#d8c4b2', seed: 29,
    photos: list('desk notebook library graduation typewriter laptop essentials camera sketch studio workshop stationery books beans weights highrise'),
    cards: [['finish', 32, 28, 24], ['list', 85, 44, 14], ['time', 60, 82, 25]],
    tags: 'career study discipline desk', alt: 'Books, notebooks, paint and a pottery wheel with gaps on latte paper',
  },
  {
    id: 'dark', name: 'After dark', layout: 'polaroid', goal: 'city', opens: 'pin', paper: '#1c1a19', seed: 41,
    photos: list('neon lights concert disco skyline paris stars lanterns skate friends'),
    cards: [['neon', 50, 50, 23], ['wait', 30, 92, 26]],
    tags: 'night city neon', alt: 'Instant photos of city lights, a disco ball and a concert on black paper',
  },
];

const BY_ID = new Map(TEMPLATES.map((t) => [t.id, t]));
export const templateById = (id: string): Template => BY_ID.get(id) ?? TEMPLATES[0]!;

export const LAYOUT_NAMES: Record<LayoutId, string> = { grid: 'Tight grid', journal: 'Journal', collage: 'Collage', polaroid: 'Polaroids' };
export const GOALS: [Goal | 'all', string][] = [['all', 'All'], ['travel', 'Travel'], ['home', 'Home and rest'], ['work', 'Work and money'], ['city', 'City'], ['nature', 'Nature']];

export const topsFrom = (cards: CardSpot[]): TopPiece[] =>
  cards.map(([card, x, y, w], i) => {
    const width = (w / 100) * UNIT;
    return { kind: 'card', id: `card-${i}`, card, x: (x / 100) * UNIT, y: (y / 100) * DRAFT_HEIGHT, w: width, h: width * cardById(card).a, r: 0 };
  });

export const photosFrom = (ids: string[]) =>
  ids.flatMap((id) => {
    const photo = photoById(id);
    return photo ? [{ src: id, a: photo.a }] : [];
  });

export function fromTemplate(t: Template, size: { format: FormatId; sheet: SheetId } = { format: t.opens, sheet: 'a4' }): Board {
  return compose({ name: t.name, layout: t.layout, paper: t.paper, seed: t.seed, photos: photosFrom(t.photos), tops: topsFrom(t.cards) }, size);
}

export function searchTemplates(text: string, goal: Goal | 'all', layout: LayoutId | 'any'): Template[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return TEMPLATES.filter((t) => {
    const about = `${t.name} ${t.tags} ${t.goal} ${LAYOUT_NAMES[t.layout]}`.toLowerCase();
    return (goal === 'all' || t.goal === goal || t.goal === 'all') && (layout === 'any' || t.layout === layout) && words.every((w) => about.includes(w));
  });
}
