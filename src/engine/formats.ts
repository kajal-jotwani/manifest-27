import { UNIT, type Board, type FormatId, type SheetId } from './types';

export interface Format {
  name: string;
  /** Exact export size in pixels. Paper is measured in millimetres instead. */
  px: [number, number];
  dim: string;
  save: string;
}

export const FORMATS: Record<FormatId, Format> = {
  laptop: { name: 'Laptop', px: [2560, 1600], dim: '2560 × 1600 px', save: 'Download wallpaper' },
  phone: { name: 'Phone', px: [1440, 3120], dim: '1440 × 3120 px', save: 'Download wallpaper' },
  story: { name: 'Story', px: [1080, 1920], dim: '1080 × 1920 px', save: 'Download story' },
  pin: { name: 'Pin', px: [1000, 1500], dim: '1000 × 1500 px', save: 'Download pin' },
  paper: { name: 'Paper', px: [2480, 3508], dim: 'A5, A4, A3 or Letter', save: 'Print or save PDF' },
};

export interface Sheet {
  name: string;
  mm: [number, number];
  dim: string;
}

export const SHEETS: Record<SheetId, Sheet> = {
  a5: { name: 'A5', mm: [148, 210], dim: '14.8 × 21 cm' },
  a4: { name: 'A4', mm: [210, 297], dim: '21 × 29.7 cm' },
  a3: { name: 'A3', mm: [297, 420], dim: '29.7 × 42 cm' },
  letter: { name: 'Letter', mm: [215.9, 279.4], dim: '8.5 × 11 in' },
};

export const FORMAT_IDS = Object.keys(FORMATS) as FormatId[];
export const SHEET_IDS = Object.keys(SHEETS) as SheetId[];

type Sized = Pick<Board, 'format' | 'sheet'>;

/** Width divided by height. */
export function ratioOf({ format, sheet }: Sized): number {
  const [w, h] = format === 'paper' ? SHEETS[sheet].mm : FORMATS[format].px;
  return w / h;
}

export const heightOf = (board: Sized): number => UNIT / ratioOf(board);
export const sizeKey = ({ format, sheet }: Sized): string => (format === 'paper' ? `paper-${sheet}` : format);
export const dimOf = ({ format, sheet }: Sized): string => (format === 'paper' ? SHEETS[sheet].dim : FORMATS[format].dim);
