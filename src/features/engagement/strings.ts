// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const engagementStrings = {
  loadError: 'We could not load this just now. Please try again in a moment.',
  badges: {
    title: 'Your badges',
    intro: 'Badges come from debating. Locked ones are waiting for you.',
    earned: 'Earned',
    locked: 'Not yet',
    none: 'No badges to show yet. Join a debate to get started.',
  },
  board: {
    title: 'Leaderboard',
    intro: 'Shows display names only. A parent chooses whether a student appears here.',
    global: 'Global',
    week: 'This week',
    empty: 'Nobody is on this board yet. Join a debate to be the first.',
    name: 'Name',
    xp: 'XP',
    badges: 'Badges',
    caption: (scope: string) => `Leaderboard: ${scope}`,
  },
  freeze: {
    title: 'Exam week?',
    text: 'Tap once and this week will not count against your streak. You keep every week you have already built.',
    button: 'Pause my streak this week',
    done: 'Done. Focus on your exams. Your streak is safe.',
    failed: 'That did not work. Please try again.',
  },
  streakLine: (n: number) =>
    n <= 0 ? 'Join a debate to start your streak.' : n === 1 ? '1 week in a row' : `${n} weeks in a row`,
  links: { badges: 'See all badges', leaderboard: 'Leaderboard' },
} as const;
