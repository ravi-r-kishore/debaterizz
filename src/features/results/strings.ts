export const resultsStrings = {
  title: 'Result and recap',
  winner: (side: 'prop' | 'opp') => (side === 'prop' ? 'The Proposition won.' : 'The Opposition won.'),
  noWinner: 'No winner was recorded.',
  feedbackLink: 'See your feedback',
} as const;
