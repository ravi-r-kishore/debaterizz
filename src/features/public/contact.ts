// Data side of the public contact form. The database rate-limits it.
import type { SupabaseClient } from '@supabase/supabase-js';
import { publicStrings } from './strings';

const c = publicStrings.contact;

export interface ContactInput {
  name: string;
  replyTo: string;
  message: string;
}

export type ContactErrors = Partial<Record<keyof ContactInput, string>>;

export function validateContact(input: ContactInput): ContactErrors {
  const errors: ContactErrors = {};
  const name = input.name.trim();
  if (!name || name.length > 80) errors.name = c.nameRequired;
  const email = input.replyTo.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120)
    errors.replyTo = c.emailInvalid;
  const message = input.message.trim();
  if (!message) errors.message = c.messageRequired;
  else if (message.length > 2000) errors.message = c.messageTooLong;
  return errors;
}

/** Returns a user-facing error string, or null on success. */
export async function sendContact(db: SupabaseClient, input: ContactInput): Promise<string | null> {
  const { error } = await db.from('contact_messages').insert({
    name: input.name.trim(),
    reply_to: input.replyTo.trim(),
    message: input.message.trim(),
  });
  if (!error) return null;
  return error.message.includes('contact_rate_limited') ? c.tooMany : c.failed;
}
