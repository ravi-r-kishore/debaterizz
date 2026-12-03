export const dashboardStrings = {
  title: 'Your dashboard',
  nextDebate: 'Next debate',
  noDebate: 'No debate is scheduled yet. Check back soon.',
  browse: 'Browse debates',
  seeDebate: 'See details',
  motionTbc: 'Motion to be announced',
  progress: 'Your progress',
  xp: 'XP',
  streak: 'Weekly streak',
  streakNone: 'Join a debate to start your streak.',
  streakWeeks: (n: number) => (n === 1 ? '1 week' : `${n} weeks`),
  todo: 'Things for you to do',
  todoItems: [
    { to: '/debates', label: 'Sign up for a debate' },
    { to: '/topics', label: 'Write a dossier' },
    { to: '/topics', label: 'Vote on a topic' },
  ],
} as const;
