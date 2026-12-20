/**
 * Board geometry is measured in board units: every board is 1000 units wide and
 * 1000 / ratio units tall. Screen size, wallpaper size and paper size are only ever
 * a scale factor away, so the editor, the thumbnails and the exports all agree.
 */
export const UNIT = 1000;

export type FormatId = 'laptop' | 'phone' | 'story' | 'pin' | 'paper';
export type SheetId = 'a5' | 'a4' | 'a3' | 'letter';
export type LayoutId = 'grid' | 'journal' | 'collage' | 'polaroid';
export type PatternId = 'plain' | 'grid' | 'dots';
export type Edge = 'none' | 'print' | 'polaroid' | 'torn';
export type Lettering = 'serif' | 'italic' | 'label' | 'typed' | 'hand' | 'cutout';

/** Where a piece sits. x and y are its centre; r is degrees clockwise. */
export interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

interface PieceBase extends Place {
  id: string;
  flip?: boolean;
}

export interface PhotoPiece extends PieceBase {
  kind: 'photo';
  /** Library photo id, or `up:<key>` for a picture the person added. */
  src: string;
  /** Natural height divided by width. */
  a: number;
  edge: Edge;
}

export interface CardPiece extends PieceBase {
  kind: 'card';
  card: string;
}

export interface TextPiece extends PieceBase {
  kind: 'text';
  text: string;
  style: Lettering;
  /**
   * The photo these words are written on, such as `visit Mount Fuji` on the photo of Mount Fuji. They sit
   * along its bottom edge and go wherever it goes, until someone moves the words on their own.
   */
  on?: string;
}

export interface TapePiece extends PieceBase {
  kind: 'tape';
  tape: string;
}

export type Piece = PhotoPiece | CardPiece | TextPiece | TapePiece;
export type TopPiece = Exclude<Piece, PhotoPiece>;

export interface Board {
  id: string;
  name: string;
  format: FormatId;
  sheet: SheetId;
  layout: LayoutId;
  paper: string;
  pattern: PatternId;
  /** Snap to grid: photos pack edge to edge and re-flow when one is dropped. */
  snap: boolean;
  /** Space between packed photos. */
  gaps: boolean;
  /** True until someone arranges the pictures by hand. Until then they may be dealt again freely. */
  auto: boolean;
  seed: number;
  /** Back to front. */
  pieces: Piece[];
  /** Photo ids by column, so dropping one picture only disturbs its neighbours. */
  columns: string[][];
  /** Arrangements already made for other sizes, so going back to one restores it. */
  memory: Partial<Record<string, Arrangement>>;
}

export interface Arrangement {
  /** `look` is what the piece was showing, to tell when its old size no longer fits it. */
  places: Record<string, Place & { look: string }>;
  columns: string[][];
  snap: boolean;
}

export const isPhoto = (p: Piece): p is PhotoPiece => p.kind === 'photo';
export const isTop = (p: Piece): p is TopPiece => p.kind !== 'photo';
