/** Hours under two days, then whole days, so nobody reads "53 hours" (UX check 2026-12-05). */
function age(hours: number): string {
  if (hours < 1) return 'less than an hour';
  if (hours === 1) return '1 hour';
  if (hours < 48) return `${hours} hours`;
  return `${Math.floor(hours / 24)} days`;
}

export const inboxStrings = {
  title: 'Reports',
  intro: 'New reports first, oldest at the top. Open a report to read the case notes.',
  empty: 'No reports right now.',
  loading: 'Loading reports…',
  status: {
    open: 'New',
    in_review: 'Being looked at',
    actioned: 'Acted on',
    dismissed: 'Closed, no action',
  } as Record<string, string>,
  mustEscalate: 'Safety: the Operator decides',
  escalated: 'Sent to the Operator',
  waiting: (hours: number) => `Waiting ${age(hours)}`,
  /** A report someone already acted on is not waiting any more: say when it came in. */
  sent: (hours: number) => (hours < 1 ? 'Sent less than an hour ago' : `Sent ${age(hours)} ago`),
  reportedBy: (name: string) => `Reported by ${name}`,
  notes: (n: number) => (n === 1 ? '1 note' : `${n} notes`),
  showNotes: 'Show notes',
  hideNotes: 'Hide notes',
  noNotes: 'No notes yet.',
  noteWarning: 'Notes are private to the council. Do not write names or personal details.',
  noteLabel: 'Add a short note (up to 300 characters)',
  addNote: 'Add note',
  noteSaved: 'Note added.',
  noteError: 'The note could not be added. Please try again.',
  types: {
    motion: 'Motion',
    dossier: 'Dossier',
    dossier_link: 'Link in a dossier',
    resource: 'Resource',
    blog_post: 'Blog post',
    chat_message: 'Chat message',
    link: 'Link shared in a debate',
  } as Record<string, string>,
} as const;
