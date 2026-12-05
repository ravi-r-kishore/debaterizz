// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const settingsStrings = {
  title: 'Settings',
  intro: 'You can change these values inside the limits shown. Every change is saved with your name in the log.',
  limits: (min: number, max: number) => `Allowed: ${min} to ${max}`,
  save: 'Save',
  saved: 'Saved.',
  failed: 'That did not save. Check the number is inside the limits and try again.',
  readOnly: 'You can look, but you need the authenticator app to change anything.',
  filterTitle: 'Word filter',
  filterHelp: 'Add a word or phrase that should be blocked in chat. Only the Operator can take one off.',
  wordLabel: 'Word to add',
  wordAdd: 'Add word',
  domainTitle: 'Blocked websites',
  domainHelp: 'Dossiers cannot link to these sites or their subdomains. Only the Operator can take one off.',
  domainLabel: 'Website to block (for example bad.example)',
  domainAdd: 'Block website',
  empty: 'Nothing here yet.',
  elsewhere: 'Retention periods, consent text and roles are set by the Operator.',
} as const;
