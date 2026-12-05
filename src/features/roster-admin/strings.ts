// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const rosterAdminStrings = {
  title: 'Manage the roster',
  placed: 'Placed',
  waiting: 'Waiting for a place',
  nobodyPlaced: 'Nobody is placed yet.',
  nobodyWaiting: 'Nobody is waiting.',
  wish: { prop: 'Prefers Proposition', opp: 'Prefers Opposition' },
  chooseSeat: 'Choose a seat',
  seatFor: (name: string) => `Seat for ${name}`,
  assign: (name: string) => `Assign ${name}`,
  assignAs: (name: string, role: string) => `Assign ${name} as ${role}`,
  assignShort: 'Assign',
  remove: (name: string) => `Remove ${name}`,
  removeShort: 'Remove',
} as const;
