// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const councilStrings = {
  stripCouncil: 'Council view',
  navToday: 'Today',
  navQueue: 'Queue',
  navDecisions: 'My decisions',
  navHandbook: 'Handbook',
  toStudent: 'Switch to student view',
  needsAuthenticatorTitle: 'Sign in with your authenticator app',
  needsAuthenticatorBody:
    'The council area needs the 6-digit code from your authenticator app. Sign in again and enter the code.',
  readOnly: 'You are in read-only mode. Finish the first-login steps to start reviewing.',
  startTitle: 'Council first-login steps',
  startIntro: 'Do these four things once. Until then you can look around but not decide anything.',
  steps: {
    conduct: { label: 'Read the Code of Conduct', action: 'I have read it', link: '/code-of-conduct', linkLabel: 'Open the Code of Conduct' },
    handbook: { label: 'Read the Council Handbook', action: 'I have read it', link: '/council/handbook', linkLabel: 'Open the Handbook' },
    quiz: { label: 'Try the practice items', action: '', link: '/council/practice', linkLabel: 'Open the practice queue' },
    pledge: { label: 'Accept the confidentiality pledge', action: 'I accept the pledge', link: '', linkLabel: '' },
  },
  done: 'Done',
  notDone: 'Not done yet',
  progress: (n: number, total: number) => `${n} of ${total} steps done`,
  pledgeText:
    'I will keep what I see as a council member to myself. I will not share names, photos or posts outside DebateRizz. I will ask the Operator when I am not sure.',
  stepFailed: 'That did not save. Please try again.',
  handbookTitle: 'Council Handbook',
  handbookDraft: 'Draft: a human reviews this before real students use it.',
  handbook: [
    {
      heading: 'How to review',
      body: 'Read the whole item. Check it against the list on the review screen. Be kind: the author is a student. Give a short, clear reason whenever you ask for changes or reject.',
    },
    {
      heading: 'Approve, change or reject',
      body: 'Approve when it follows the rules. Ask for changes when the idea is good but something can be fixed. Reject only for clear rule breaks.',
    },
    {
      heading: 'Always escalate',
      body: 'If an item names a real person, a real school, a live case, or shows personal details, do not decide alone. Escalate to the Operator and Deputy.',
    },
    {
      heading: 'Never review your own work',
      body: 'The system will not let you decide your own item or one you co-wrote. Another member will do it.',
    },
    { heading: 'Who to ask', body: 'Ask the Operator or the Deputy. They are listed on the Contact page.' },
  ],
  practiceTitle: 'Practice queue',
  practiceIntro: 'These items are made up. Nothing here is real and nothing you choose is saved against anyone.',
  practiceDecisions: { approve: 'Approve', request_changes: 'Request changes', reject: 'Reject', escalate: 'Escalate' },
  practiceRight: 'Matches the usual answer.',
  practiceDifferent: 'The usual answer is different.',
  practiceFinish: 'I have tried them all',
  practiceCount: (n: number, total: number) => `${n} of ${total} tried`,
  practiceFailed: 'We could not load the practice items.',
} as const;
