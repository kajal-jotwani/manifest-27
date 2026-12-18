import { createStore, delMany, get, keys, set } from 'idb-keyval';
import { useEffect, useState } from 'react';
import { photoById } from '../data/photos';
import { newId } from '../engine/math';

/** Pictures come from two places: the built-in library, and the person's own device (`up:` ids, kept in IndexedDB). */
const pictures = createStore('manifest-2027-pictures', 'pictures');
const UPLOAD = 'up:';
export const isUpload = (src: string): boolean => src.startsWith(UPLOAD);

export interface Upload {
  src: string;
  a: number;
  url: string;
}
interface Stored {
  blob: Blob;
  a: number;
  at: number;
}

const urls = new Map<string, string>();

async function uploadUrl(src: string): Promise<string | null> {
  const known = urls.get(src);
  if (known) return known;
  const stored = await get<Stored>(src, pictures).catch(() => undefined);
  if (!stored) return null;
  const raced = urls.get(src);
  if (raced) return raced;
  const url = URL.createObjectURL(stored.blob);
  urls.set(src, url);
  return url;
}

export async function urlFor(src: string, small = false): Promise<string | null> {
  return isUpload(src) ? uploadUrl(src) : libraryUrl(src, small);
}
export const libraryUrl = (id: string, small = false): string | null => (photoById(id) ? `/photos/${small ? 't/' : ''}${id}.webp` : null);

/** Known at once for library photos and for uploads that have been seen; otherwise looked up. */
export function usePictureUrl(src: string, small = false): string | null {
  const now = isUpload(src) ? (urls.get(src) ?? null) : libraryUrl(src, small);
  const [found, setFound] = useState<{ src: string; url: string | null } | null>(null);
  useEffect(() => {
    if (now) return;
    let live = true;
    void urlFor(src, small).then((url) => live && setFound({ src, url }));
    return () => { live = false; };
  }, [src, small, now]);
  return now ?? (found?.src === src ? found.url : null);
}

const loaded = new Map<string, Promise<HTMLImageElement | null>>();
const KEEP = 220;

export function loadImage(url: string): Promise<HTMLImageElement | null> {
  const known = loaded.get(url);
  if (known) return known;
  const job = new Promise<HTMLImageElement | null>((done) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => done(img);
    img.onerror = () => { loaded.delete(url); done(null); };
    img.src = url;
  });
  loaded.set(url, job);
  if (loaded.size > KEEP) loaded.delete(loaded.keys().next().value!);
  return job;
}

/** Pictures this browser refused to store. They last until the page is closed, and people are told so. */
const unstored = new Set<string>();
export const isUnstored = (src: string): boolean => unstored.has(src);

const LONGEST = 2200;

/** Read a picture file: turn it the right way up, shrink it to a sane size, and keep it on this device. */
export async function addUpload(file: File): Promise<Upload> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => decodeWithTag(file));
  const k = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height)), canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  // Pictures that can be see-through stay see-through. Anything else is saved as a JPEG, which cannot,
  // so it goes onto white paper first rather than onto the black a browser would put behind it.
  const clear = /^image\/(png|webp|gif|avif|svg\+xml)$/.test(file.type), ctx = canvas.getContext('2d')!;
  if (!clear) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, clear ? 'image/webp' : 'image/jpeg', 0.9));
  if (!blob) throw new Error('That picture could not be read.');
  const src = UPLOAD + newId(), a = canvas.height / canvas.width, url = URL.createObjectURL(blob);
  urls.set(src, url);
  // Private windows can refuse storage, and disks fill up. The picture still works until the page is closed.
  await set(src, { blob, a, at: Date.now() } satisfies Stored, pictures).catch(() => unstored.add(src));
  if (bitmap instanceof ImageBitmap) bitmap.close();
  canvas.width = canvas.height = 0;
  return { src, a, url };
}

/** Some formats only open through an <img>, such as SVG, or HEIC in Safari. */
async function decodeWithTag(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url;
    await img.decode();
    if (!img.width) throw new Error('empty picture');
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

export async function listUploads(): Promise<Upload[]> {
  const ids = ((await keys(pictures).catch(() => [])) as string[]).filter((k) => typeof k === 'string' && isUpload(k));
  const all = await Promise.all(ids.map(async (src) => ({ src, stored: await get<Stored>(src, pictures).catch(() => undefined) })));
  const found = all.filter((x): x is { src: string; stored: Stored } => !!x.stored).sort((p, q) => q.stored.at - p.stored.at);
  return Promise.all(found.map(async ({ src, stored }) => ({ src, a: stored.a, url: (await uploadUrl(src))! })));
}

export async function forgetUploads(srcs: string[]): Promise<void> {
  await delMany(srcs, pictures).catch(() => undefined);
  for (const src of srcs) {
    const url = urls.get(src);
    if (url) URL.revokeObjectURL(url);
    urls.delete(src);
  }
}
