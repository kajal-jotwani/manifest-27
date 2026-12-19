import { FORMATS } from '../engine/formats';
import type { Board, FormatId, SheetId } from '../engine/types';
import { hush, say } from '../store/editor';
import { fileName, picture, save, Unreachable } from './image';
import { encode, leftBehind } from './link';
import { printFile, type PrintKind } from './print';

const failed = (error: unknown) => say(error instanceof Unreachable ? 'Some pictures did not load. Check your connection and try again.' : 'That did not work. Try again, or pick a smaller size.');

export async function download(board: Board): Promise<void> {
  try {
    save(await picture(board), fileName(board, FORMATS[board.format].name.toLowerCase(), 'jpg'));
    say(`Saved at ${FORMATS[board.format].dim}. Look in your downloads.`);
  } catch (error) { failed(error); }
}

const PRINTED: Record<PrintKind, string> = { board: 'poster', cuttings: 'pictures to cut out', empty: 'empty sheet' };
export async function print(board: Board, sheet: SheetId, kind: PrintKind): Promise<void> {
  try {
    save(await printFile(board, sheet, kind), fileName(board, `${PRINTED[kind]} ${sheet}`.replaceAll(' ', '-'), 'pdf'));
    say(`Your ${PRINTED[kind]} PDF is in your downloads. Print it at 100%, or “actual size”.`);
  } catch (error) { failed(error); }
}

/**
 * Phones can hand a picture straight to Instagram or Pinterest. Elsewhere it is saved as a file.
 * A browser only opens its share sheet soon after a tap, so a slow picture asks for one more.
 */
export async function share(board: Board, format: Extract<FormatId, 'story' | 'pin'>): Promise<void> {
  try {
    const file = new File([await picture(board, format)], fileName(board, format, 'jpg'), { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      const open = () => navigator.share({ files: [file], title: board.name });
      try {
        await open();
      } catch (error) {
        if ((error as Error).name === 'NotAllowedError') say('Your picture is ready.', { name: 'Share it', run: () => { hush(); void open().catch(() => undefined); } });
        else if ((error as Error).name !== 'AbortError') throw error;
      }
      return;
    }
    save(file, file.name);
    if (format === 'pin') say('Your pin is in your downloads.', { name: 'Open Pinterest', run: () => window.open('https://www.pinterest.com/pin-creation-tool/', '_blank', 'noopener') });
    else say('Your story is in your downloads. Send it to your phone to post it.');
  } catch (error) { failed(error); }
}

export async function copyLink(board: Board): Promise<void> {
  try {
    const link = `${location.origin}/board#b=${await encode(board)}`, missing = leftBehind(board);
    const left = missing ? ` ${missing === 1 ? 'One picture' : `${missing} pictures`} added on this device (your own, or found on Wikimedia Commons) will not show.` : '';
    try {
      await navigator.clipboard.writeText(link);
      say(`Link copied. Anyone who opens it gets their own copy of this board.${left}`);
    } catch {
      window.prompt(`Copy this link.${left}`, link);
    }
  } catch (error) { failed(error); }
}

export async function copyPicture(board: Board): Promise<void> {
  try {
    const blob = async () => {
      const bitmap = await createImageBitmap(await picture(board)), canvas = document.createElement('canvas'), k = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * k);
      canvas.height = Math.round(bitmap.height * k);
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('no picture'))), 'image/png'));
    };
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]);
    say('Picture copied. Paste it into a message or a document.');
  } catch (error) { if (error instanceof Unreachable) failed(error); else say('This browser would not copy the picture. Download it instead.'); }
}
