// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const settingsStrings = {
  title: 'Settings and filter lists',
  intro: 'Every change needs a reason and is kept in a history the council can read. Values must stay inside the allowed range.',
  failed: 'That did not work. Check you are signed in with the authenticator app, and try again.',
  done: 'Saved and logged.',
  none: 'Nothing here.',
  settingsTitle: 'Settings',
  range: (min: number, max: number, def: number) => `Allowed ${min} to ${max}. Default ${def}.`,
  valueLabel: (label: string) => `${label}: new value`,
  reasonLabel: (label: string) => `${label}: reason for the change`,
  save: (label: string) => `Save ${label}`,
  needReason: 'Write a reason of at least 5 characters.',
  outOfRange: (min: number, max: number) => `Use a whole number from ${min} to ${max}.`,
  lastChange: (who: string | null) => (who ? `Last changed by ${who}.` : 'Never changed, so the default is used.'),
  filtersTitle: 'Filtered words and blocked domains',
  filtersIntro: 'The council adds to these lists. Only you can remove an entry.',
  filterReasonLabel: (v: string) => `Reason for removing ${v}`,
  removeFilter: (v: string) => `Remove ${v}`,
  kindWord: 'Word',
  kindDomain: 'Domain',
} as const;
