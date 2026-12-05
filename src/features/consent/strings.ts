// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const strings = {
  title: 'Your child’s consent',
  // DRAFT wording only. Final consent text is legal text and waits for HUMAN-TODO H-8.
  draftNote: 'Draft wording: not final legal text.',
  wordingVersion: 'draft-0',
  purposes: {
    account: {
      label: 'Account',
      help: 'Lets your child have a DebateRizz account and log in. Required. Nothing works without it.',
    },
    chat: { label: 'Chat in debates', help: 'Lets your child type in the debate chat. Messages are moderated. Off unless you turn it on.' },
    leaderboard: { label: 'Leaderboards', help: 'Shows your child’s display name on leaderboards. Off unless you turn it on.' },
    photo: { label: 'Profile photo', help: 'Lets your child add a photo, which a council member checks first. Off unless you turn it on.' },
    email_reminders: { label: 'Email reminders', help: 'Sends you reminders about debates. Off unless you turn it on.' },
    council: {
      label: 'Council service',
      help: 'Lets your child be asked to join the student council, which checks other students’ posts. The Operator decides, and only if this is on. Off unless you turn it on. You can turn it off at any time.',
    },
  },
  save: 'Save consent',
  revoke: 'Withdraw consent',
  revokeConfirm: 'Your child will be logged out and cannot log in until you give consent again. Withdraw consent?',
  results: {
    ok: 'Saved.',
    account_required: 'The account switch has to be on. To stop the account, use “Withdraw consent”.',
    invalid_scope: 'Something was wrong with those choices. Please try again.',
    error: 'Something went wrong. Please try again.',
  },
} as const;
