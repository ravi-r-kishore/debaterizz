// T-090: every parent-area string in one place (so Hindi or Telugu can be added later).
export const parentStrings = {
  title: 'Your children',
  pendingTitle: 'Waiting for your consent',
  pendingBody:
    'Your child cannot log in yet. Give consent to turn on their account. Chat, photo and leaderboard stay off until you turn them on below.',
  giveConsent: 'Give consent',
  noChildren: 'No children are linked to your account yet. Add your child to get started.',
  addChild: 'Add a child',
  switches: {
    photo: 'Show a profile photo after the council has checked it.',
    chat: 'Allow chat messages during debates. The council can mute or remove them.',
    leaderboard: "Show your child's display name and points on the leaderboard.",
  },
  xpTitle: 'Points history',
  xpNote: 'Only points are shown here: what earned them and when.',
  exportButton: "Download my child's data",
  switchNames: { photo: 'Profile photo', chat: 'Chat', leaderboard: 'Leaderboard' },
  deleteConfirmButton: 'Yes, delete everything',
  deleteTypeLabel: 'Type DELETE to confirm',
  deleteCancel: 'Keep my child’s data',
  deleteButton: "Delete my child's data",
  deleteExplain:
    "This removes your child's login and everything we hold about them. It cannot be undone. Type DELETE to confirm.",
  results: {
    ok: 'Done.',
    not_allowed: 'This is not available for your account.',
    confirm: 'Type DELETE exactly to confirm.',
    error: 'Something went wrong. Please try again.',
  },
} as const;
