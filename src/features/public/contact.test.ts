import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sendContact, validateContact } from './contact';

const ok = { name: 'Asha', replyTo: 'asha@example.test', message: 'Hello' };

describe('validateContact', () => {
  it('accepts a good message', () => expect(validateContact(ok)).toEqual({}));
  it('flags each bad field', () => {
    const e = validateContact({ name: ' ', replyTo: 'nope', message: '' });
    expect(Object.keys(e).sort()).toEqual(['message', 'name', 'replyTo']);
  });
  it('rejects over-long messages', () => {
    expect(validateContact({ ...ok, message: 'x'.repeat(2001) }).message).toBeDefined();
  });
});

function fakeDb(error: { message: string } | null) {
  const insert = vi.fn().mockResolvedValue({ error });
  return { db: { from: vi.fn(() => ({ insert })) } as unknown as SupabaseClient, insert };
}

describe('sendContact', () => {
  it('returns null on success and trims', async () => {
    const { db, insert } = fakeDb(null);
    expect(await sendContact(db, { ...ok, name: ' Asha ' })).toBeNull();
    expect(insert).toHaveBeenCalledWith({ name: 'Asha', reply_to: ok.replyTo, message: 'Hello' });
  });
  it('shows the rate-limit message', async () => {
    const { db } = fakeDb({ message: 'contact_rate_limited' });
    expect(await sendContact(db, ok)).toMatch(/try again in an hour/);
  });
  it('shows a generic message for other errors', async () => {
    const { db } = fakeDb({ message: 'boom' });
    expect(await sendContact(db, ok)).toMatch(/could not send/);
  });
});
