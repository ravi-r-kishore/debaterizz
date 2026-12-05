// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const reviewStrings = {
  typeLabels: {
    motion: 'Motion idea',
    dossier: 'Dossier',
    resource: 'Resource',
    blog_post: 'Blog post',
    photo: 'Profile photo',
    recap: 'Debate recap',
  },
  waitingSince: (when: string) => `Sent ${when}`,
  reasonLabel: 'Reason (one line)',
  reasonHint: 'Needed when you ask for changes or reject. Keep it kind and clear.',
  reasonNeeded: 'Please write a short reason first.',
  approve: 'Approve',
  requestChanges: 'Request changes',
  reject: 'Reject',
  cannedLabel: 'Quick reasons',
  cannedNone: 'Pick a quick reason or write your own',
  ownItem: 'This is your own item. Another council member has to review it.',
  stateLabels: {
    pending_review: 'In review',
    approved: 'Approved',
    changes_requested: 'Changes requested',
    rejected: 'Not accepted',
  },
} as const;
