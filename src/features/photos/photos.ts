// Data side of profile photos: check, crop and shrink in the browser, upload to the person's folder
// in the private bucket, then register it with set_my_photo. The council approves it before others see
// it, and the database refuses all of this unless the parent's photo consent is on.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { strings } from './strings';

export type PhotoResult = keyof typeof strings.results;

export const PHOTO_BUCKET = 'profile-photos';
export const PHOTO_SIZE = 256; // pixels, square
export const MAX_SOURCE_BYTES = 8 * 1024 * 1024; // what we accept before shrinking
export const MAX_UPLOAD_BYTES = 512 * 1024; // matches the bucket limit

const accepted = ['image/jpeg', 'image/webp'];

export function checkSourceFile(file: { type: string; size: number }): PhotoResult | null {
  if (!accepted.includes(file.type)) return 'bad_type';
  if (file.size > MAX_SOURCE_BYTES) return 'too_big';
  return null;
}

/** Centre square crop of a w x h picture, as source rectangle. */
export function squareCrop(w: number, h: number): { sx: number; sy: number; side: number } {
  const side = Math.min(w, h);
  return { sx: Math.floor((w - side) / 2), sy: Math.floor((h - side) / 2), side };
}

/** Shrink to a small square WebP in the browser. Re-encoding also drops EXIF (location) data. */
export async function shrinkToSquare(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const { sx, sy, side } = squareCrop(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.drawImage(bmp, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  bmp.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/webp', 0.85),
  );
}

type Db = Pick<SupabaseClient, 'rpc' | 'storage'>;

/** Upload to my own folder, then record it. The server re-checks consent, folder and type. */
export async function uploadMyPhoto(db: Db, userId: string, small: Blob): Promise<PhotoResult> {
  if (small.size > MAX_UPLOAD_BYTES) return 'too_big';
  const path = `${userId}/${Date.now().toString(36)}.webp`;
  const up = await db.storage.from(PHOTO_BUCKET).upload(path, small, { contentType: 'image/webp' });
  if (up.error) return 'not_allowed';
  const { error } = await db.rpc('set_my_photo', { p_path: path });
  if (error) {
    await db.storage.from(PHOTO_BUCKET).remove([path]);
    return error.code === '42501' ? 'not_allowed' : 'error';
  }
  return 'ok';
}

/** A short-lived link, only if the server says this person may see that photo; otherwise null (use the avatar). */
export async function photoLink(db: Db, profileId: string): Promise<string | null> {
  const { data, error } = await db.rpc('get_photo_path', { p_id: profileId });
  if (error || typeof data !== 'string') return null;
  const signed = await db.storage.from(PHOTO_BUCKET).createSignedUrl(data, 300);
  return signed.data?.signedUrl ?? null;
}
