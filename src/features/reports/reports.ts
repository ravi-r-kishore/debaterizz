// T-091: the report button's data side. Every user-written item uses submitReport; the server checks the rest.
import type { SupabaseClient } from '@supabase/supabase-js';

type Db = Pick<SupabaseClient, 'rpc'>;

export const reportItemTypes = ['motion', 'dossier', 'dossier_link', 'resource', 'blog_post', 'chat_message', 'link'] as const;
export type ReportItemType = (typeof reportItemTypes)[number];

/** Plain labels. The last five go straight to the Operator. */
export const reportStrings = {
  button: 'Report',
  title: 'Tell us what is wrong',
  noteLabel: 'Anything else we should know? (optional)',
  send: 'Send report',
  reportedButton: 'Reported',
  normalGroup: 'What is the problem?',
  seriousGroup: 'Something more serious',
  cancel: 'Cancel',
  categories: {
    rude: 'It is unkind or rude',
    spam: 'It is spam or an advert',
    off_topic: 'It is off topic',
    other: 'Something else',
    safety: 'Someone may be unsafe',
    personal_data: 'It shares personal details',
    bullying: 'It is bullying',
    contact_child: 'Someone is trying to contact a student privately',
    self_harm: 'Someone may hurt themselves',
    unlawful: 'It may be against the law',
  },
  results: {
    ok: 'Thank you. The council will look at this.',
    own: 'You cannot report your own work.',
    already: 'You already reported this.',
    tooMany: 'You have sent a lot of reports. Please try again later.',
    gone: 'This is no longer available.',
    error: 'Something went wrong. Please try again.',
  },
} as const;

export type ReportCategory = keyof typeof reportStrings.categories;
export type ReportResult = keyof typeof reportStrings.results;

export const categoryOrder = Object.keys(reportStrings.categories) as ReportCategory[];
/** The first four are everyday; the rest go straight to the Operator. */
export const everydayCategories = categoryOrder.slice(0, 4);
export const seriousCategories = categoryOrder.slice(4);

export async function submitReport(
  db: Db,
  type: ReportItemType,
  id: string,
  category: ReportCategory,
  note: string,
): Promise<ReportResult> {
  const { error } = await db.rpc('submit_report', {
    p_type: type,
    p_id: id,
    p_category: category,
    p_reason: note.trim().slice(0, 500) || null,
  });
  if (!error) return 'ok';
  if (error.code === '42501') return /own/.test(error.message ?? '') ? 'own' : 'error';
  if (error.code === 'P0002') return 'gone';
  if (error.code === 'P0001') return /already/.test(error.message ?? '') ? 'already' : 'tooMany';
  return 'error';
}
