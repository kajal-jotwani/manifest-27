import { createStore, delMany, get, keys, set } from 'idb-keyval';
import { useEffect, useState } from 'react';
import { photoById } from '../data/photos';
import { newId } from '../engine/math';
import { until } from '../ask/commons';

/** Pictures come from two places: the built-in library, and the person's own device (`up:` ids, kept in IndexedDB). */
const pictures = createStore('manifest-2027-pictures', 'pictures');
const UPLOAD = 'up:';
export const isUpload = (src: string): boolean => src.startsWith(UPLOAD);

/** Where a picture came from, when it was found on Wikimedia Commons rather than added from the device. */
export interface Credit {
  page: string;
  title: string;
  licence: 'cc0' | 'pd';
  by: string;
}

export interface Upload {
  src: string;
  a: number;
  url: string;
  from?: Credit;
}
interface Stored {
  blob: Blob;
  a: number;
  at: number;
  from?: Credit;
}

const urls = new Map<string, string>();
/** Credits of pictures from Commons, learnt whenever one is read, so a picture can be called by its name. */
const credits = new Map<string, Credit>();
export const creditOf = (src: string): Credit | undefined => credits.get(src);

async function uploadUrl(src: string): Promise<string | null> {
  const known = urls.get(src);
  if (known) return known;
  const stored = await get<Stored>(src, pictures).catch(() => undefined);
  if (!stored) return null;
  if (stored.from) credits.set(src, stored.from);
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
export async function addUpload(file: Blob, from?: Credit): Promise<Upload> {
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
  if (from) credits.set(src, from);
  // Private windows can refuse storage, and disks fill up. The picture still works until the page is closed.
  await set(src, { blob, a, at: Date.now(), ...(from && { from }) } satisfies Stored, pictures).catch(() => unstored.add(src));
  if (bitmap instanceof ImageBitmap) bitmap.close();
  canvas.width = canvas.height = 0;
  return { src, a, url, ...(from && { from }) };
}

/** Pictures found this session, by their Commons page, so taking the same one twice keeps one copy. */
const fetched = new Map<string, Promise<Upload>>();

/**
 * Keep a picture found on Wikimedia Commons on this device, like one the person added. It then works
 * offline, in downloads and in prints, and the board does not depend on Commons staying the same.
 */
export function addFromWeb(url: string, from: Credit, signal?: AbortSignal): Promise<Upload> {
  const known = fetched.get(from.page);
  if (known) return until(known, signal);
  const job = (async () => {
    const kept = (await listUploads()).find((u) => u.from?.page === from.page);
    if (kept) return kept;
    // Not stopped with the asker: someone else may be waiting for the same picture.
    const res = await fetch(url, { credentials: 'omit' });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('image/')) throw new Error('That picture could not be fetched.');
    const upload = await addUpload(await res.blob(), from);
    window.dispatchEvent(new Event('uploads'));
    return upload;
  })();
  fetched.set(from.page, job);
  job.catch(() => fetched.delete(from.page));
  return until(job, signal);
}

/** Some formats only open through an <img>, such as SVG, or HEIC in Safari. */
async function decodeWithTag(file: Blob): Promise<HTMLImageElement> {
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
  for (const { src, stored } of found) if (stored.from) credits.set(src, stored.from);
  return Promise.all(found.map(async ({ src, stored }) => ({ src, a: stored.a, url: (await uploadUrl(src))!, ...(stored.from && { from: stored.from }) })));
}

export async function forgetUploads(srcs: string[]): Promise<void> {
  await delMany(srcs, pictures).catch(() => undefined);
  for (const [page, job] of fetched) if (srcs.includes((await job.catch(() => null))?.src ?? '')) fetched.delete(page);
  for (const src of srcs) {
    const url = urls.get(src);
    if (url) URL.revokeObjectURL(url);
    urls.delete(src);
  }
}
