// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const seatStrings = {
  title: 'Operator and Deputy seats',
  intro: 'Handing over: add the new adult first, then remove the old one. At least two adults, an Operator and a Deputy, must always remain.',
  failed: 'That did not work. Check you are signed in with the authenticator app, and try again.',
  done: 'Done and logged.',
  bannerText: 'There is no Deputy yet. No new family can be approved until a Deputy has a seat.',
  seatsTitle: 'Current seats',
  seatLine: (name: string, seat: string, me: boolean) => `${name}: ${seat === 'deputy' ? 'Deputy' : 'Operator'}${me ? ' (you)' : ''}`,
  removeFor: (name: string) => `Remove ${name}`,
  confirmRemove: 'Yes, remove this seat',
  cancel: 'Cancel',
  addFirst: 'Add the new adult first. Remove stays off until three adults hold seats.',
  addTitle: 'Add an adult',
  pickAdult: 'Admin account',
  pickSeat: 'Seat',
  seatOperator: 'Operator',
  seatDeputy: 'Deputy',
  choose: 'Choose an account',
  add: 'Add this seat',
  noCandidates: 'No account is waiting for a seat. The new adult first needs their own admin account.',
  link: 'Operator and Deputy seats',
};
