// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const saveStrings = {
  saving: 'Saving...',
  saved: (d: Date) => `Saved at ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`,
  waiting: 'Not saved yet. Your writing is kept in this browser and we will try again.',
  rejected: 'We could not save this. It may be too long, have a link that is not https, or you may have 10 drafts already.',
  restored: 'We found writing from this browser that was not saved. We have put it back.',
  startingPoint: 'Use as a starting point',
  versionsTitle: 'Earlier versions',
  versionAt: (n: number, when: string) => `Version ${n}, ${when}`,
};
