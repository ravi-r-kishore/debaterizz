// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const voteStrings = {
  voteTitle: 'Debate this next?',
  voteButton: 'Vote for this topic',
  voted: 'You voted for this topic',
  withdraw: 'Take back my vote',
  votes: (n: number) => (n === 1 ? '1 student wants this next' : `${n} students want this next`),
  voteError: 'We could not save your vote. Please try again.',

  pollTitle: 'Quick poll',
  pollQuestion: 'Do you agree with this motion?',
  agree: 'Agree',
  disagree: 'Disagree',
  beforeLabel: 'Before the debate',
  afterLabel: 'After the debate',
  yourAnswer: (side: string) => `Your answer: ${side}`,
  agreePercent: (p: number) => `${p}% agree`,
  waitingForVotes: 'Results show once 3 students have voted.',
  pollError: 'We could not save your answer. Please try again.',
  needBefore: 'Answer the first question before the debate to unlock the second.',
};
