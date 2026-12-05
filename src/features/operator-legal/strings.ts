// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const legalStrings = {
  title: 'Legal documents',
  intro: 'Drafts need the other adult to publish them. A published version never changes.',
  draftNotice: 'The text on the public pages stays a marked draft until a human has finished it (HUMAN-TODO H-8).',
  failed: 'That did not work. Check you are signed in with the authenticator app, and try again.',
  done: 'Done and logged.',
  needText: 'Write the text first.',
  kinds: {
    privacy: 'Privacy notice',
    conduct: 'Code of conduct',
    parent_consent: 'Parent consent text',
    council_handbook: 'Council handbook',
  },
  kindLabel: 'Document',
  versionsTitle: 'Versions',
  noVersions: 'No version yet.',
  versionLine: (v: number, status: string, material: boolean) =>
    `Version ${v}, ${status === 'draft' ? 'draft' : 'published'}${material ? ', material change' : ''}`,
  bodyLabel: 'Text',
  materialLabel: 'Material change: parents must review and consent again',
  saveDraft: 'Save draft',
  discard: 'Discard draft',
  publish: 'Publish',
  waitForOther: 'You wrote this draft, so the other adult must publish it.',
  diffTitle: 'Changes since the published version',
  diffLine: (change: string, n: number, line: string) =>
    `${change === 'added' ? 'Added' : change === 'removed' ? 'Removed' : 'Same'}, line ${n}: ${line}`,
} as const;
