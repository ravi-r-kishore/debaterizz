// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const strings = {
  title: 'Register as a parent or guardian',
  intro: 'A parent or guardian registers first, then adds their child. Your child never needs an email address.',
  inviteLabel: 'Invite code',
  inviteHelp: 'Ten letters and numbers from the DebateRizz council.',
  nameLabel: 'Your name',
  // DRAFT wording only. The final declaration is legal text and waits for HUMAN-TODO H-8.
  declarationDraftNote: 'Draft wording: not final legal text.',
  declaration: 'I am an adult and the parent or guardian of the child I will add.',
  declarationVersion: 'draft-0',
  submit: 'Register',
  googleButton: 'Continue with Google',
  emailDisabled: 'Sign-up with email is not open yet. Please use Google.',
  results: {
    ok: 'You are registered. The team will check your family before your child can start.',
    invalid: 'That invite code did not work. Check it and try again.',
    locked: 'Too many tries. Please wait 15 minutes and try again.',
    declaration_required: 'Please tick the box to confirm you are the parent or guardian.',
    name_required: 'Please enter your name (up to 40 characters).',
    already_registered: 'You are already registered.',
    error: 'Something went wrong. Please try again.',
  },
} as const;
