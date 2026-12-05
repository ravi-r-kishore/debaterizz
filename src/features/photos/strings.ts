// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const strings = {
  title: 'Profile photo',
  noConsent: 'Ask your parent to turn on profile photos in their settings. Until then you have a built-in avatar.',
  pending: 'A council member will look at your photo before anyone else sees it.',
  results: {
    ok: 'Photo saved. A council member will look at it before it shows.',
    not_allowed: 'Your parent has not turned on profile photos.',
    bad_type: 'Please choose a JPEG or WebP picture.',
    too_big: 'That picture is too large. Please choose a smaller one.',
    error: 'Something went wrong. Please try again.',
  },
  avatarAlt: 'Built-in avatar',
} as const;
