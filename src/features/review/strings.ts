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
  ownItem: 'This is your own item. Another council member has to review it.',
  stateLabels: {
    pending_review: 'In review',
    approved: 'Approved',
    changes_requested: 'Changes requested',
    rejected: 'Not accepted',
  },
} as const;
