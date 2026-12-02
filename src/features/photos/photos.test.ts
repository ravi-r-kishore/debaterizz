import { describe, expect, it, vi } from 'vitest';
import { checkSourceFile, photoLink, squareCrop, uploadMyPhoto } from './photos';

function fakeDb(opts: { upload?: boolean; rpc?: { data?: unknown; error?: { code: string } | null } }) {
  const remove = vi.fn().mockResolvedValue({});
  const bucket = {
    upload: vi.fn().mockResolvedValue({ error: opts.upload === false ? { message: 'x' } : null }),
    remove,
    createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: 'https://example.invalid/s' } }),
  };
  const db = {
    rpc: vi.fn().mockResolvedValue({ data: opts.rpc?.data ?? null, error: opts.rpc?.error ?? null }),
    storage: { from: () => bucket },
  };
  return { db: db as never, bucket, rpc: db.rpc };
}

describe('photo rules', () => {
  it('accepts only JPEG or WebP, and not huge files', () => {
    expect(checkSourceFile({ type: 'image/gif', size: 10 })).toBe('bad_type');
    expect(checkSourceFile({ type: 'image/png', size: 10 })).toBe('bad_type');
    expect(checkSourceFile({ type: 'image/jpeg', size: 9 * 1024 * 1024 })).toBe('too_big');
    expect(checkSourceFile({ type: 'image/webp', size: 1000 })).toBeNull();
  });

  it('crops the centre square', () => {
    expect(squareCrop(400, 200)).toEqual({ sx: 100, sy: 0, side: 200 });
    expect(squareCrop(100, 300)).toEqual({ sx: 0, sy: 100, side: 100 });
  });

  it('refuses an oversized result before uploading', async () => {
    const { db, bucket } = fakeDb({});
    expect(await uploadMyPhoto(db, 'u1', new Blob([new Uint8Array(600 * 1024)]))).toBe('too_big');
    expect(bucket.upload).not.toHaveBeenCalled();
  });

  it('uploads into the own folder, then records it', async () => {
    const { db, bucket, rpc } = fakeDb({});
    expect(await uploadMyPhoto(db, 'u1', new Blob(['x']))).toBe('ok');
    expect(bucket.upload.mock.calls[0]?.[0]).toMatch(/^u1\/[a-z0-9]+\.webp$/);
    expect(rpc).toHaveBeenCalledWith('set_my_photo', expect.anything());
  });

  it('reports not allowed when the server refuses, and cleans up the file', async () => {
    const { db, bucket } = fakeDb({ rpc: { error: { code: '42501' } } });
    expect(await uploadMyPhoto(db, 'u1', new Blob(['x']))).toBe('not_allowed');
    expect(bucket.remove).toHaveBeenCalled();
  });

  it('reports not allowed when storage refuses the upload (no consent)', async () => {
    const { db, rpc } = fakeDb({ upload: false });
    expect(await uploadMyPhoto(db, 'u1', new Blob(['x']))).toBe('not_allowed');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('gives no link when the server returns no path', async () => {
    const { db, bucket } = fakeDb({ rpc: { data: null } });
    expect(await photoLink(db, 'u2')).toBeNull();
    expect(bucket.createSignedUrl).not.toHaveBeenCalled();
  });

  it('gives a link when the server returns a path', async () => {
    const { db } = fakeDb({ rpc: { data: 'u2/a.webp' } });
    expect(await photoLink(db, 'u2')).toBe('https://example.invalid/s');
  });
});
