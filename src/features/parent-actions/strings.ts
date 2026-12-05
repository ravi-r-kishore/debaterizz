// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const strings = {
  rename: {
    ok: 'Name changed.',
    name_invalid: 'Please enter a name of 1 to 40 characters.',
    error: 'Something went wrong. Please try again.',
  },
  reset: {
    ok: 'Password changed. Your child will need to log in again.',
    password_rules: 'The new password must be 8 to 72 characters.',
    error: 'Could not change the password. Please try again.',
  },
} as const;
