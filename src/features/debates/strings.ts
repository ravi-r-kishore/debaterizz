// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const strings = {
  scheduleTitle: 'Schedule a debate',
  submit: 'Schedule debate',
  noTopics: 'No approved topics yet. Approve a topic in the queue first.',
  scheduled: 'Debate scheduled.',
  viewIt: 'See the debate',
  presets: {
    standard: 'Standard (5 minute speeches, about 36 minutes of speaking)',
    short: 'Short (4 minute speeches, about 28 minutes of speaking)',
  },
  labels: { motion: 'Topic', preset: 'Length', when: 'Date and time (IST)', judges: 'Number of judges' },
  results: {
    ok: 'Saved.',
    not_allowed: 'Only council members can do this.',
    bad_input: 'Please check the topic, the time (it must be in the future) and the number of judges (1 to 5).',
    closed: 'This debate can no longer be changed.',
    error: 'Something went wrong. Please try again.',
  },
} as const;
