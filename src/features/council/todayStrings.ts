// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const todayStrings = {
  title: 'Today',
  scheduleLink: 'Schedule a debate',
  cards: {
    queue: 'Items waiting',
    reports: 'Open reports',
    debates: 'Debates this week that need a roster',
    codes: 'Invite codes ending in 3 days',
  },
  open: 'Open',
  nothingWaiting: 'Nothing is waiting.',
  oldest: (age: string) => `Oldest has waited ${age}`,
  underHour: 'under an hour',
  hours: (n: number) => `${n} hours`,
  days: (n: number) => `${n} days`,
  overdue: (n: number) =>
    n === 1
      ? '1 item has waited more than 5 days. The Operator and Deputy have been told.'
      : `${n} items have waited more than 5 days. The Operator and Deputy have been told.`,
  cover: 'Who is on cover',
  activeNow: (names: string) => `Active now: ${names}`,
  noOneActive: 'Nobody is marked active right now.',
  awayUntil: (name: string, until: string) => `${name} is away until ${until}`,
  awayLabel: 'I am away until',
  setAway: 'Save my away date',
  clearAway: 'I am back',
  awayFailed: 'That did not save. Pick a date from today to 120 days ahead.',
  decisionsTitle: 'My decisions',
  decisionsNote: 'What you decided in the last 30 days. Only you can see this list.',
  noDecisions: 'You have not decided anything in the last 30 days.',
  noticesTitle: 'Notices',
  noNotices: 'No notices.',
  markRead: 'Mark all as read',
} as const;
