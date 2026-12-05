// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const mfaStrings = {
  enrolTitle: 'Set up your authenticator',
  enrolIntro:
    'Open an authenticator app on your phone (Google Authenticator, Microsoft Authenticator or similar) and scan this picture.',
  qrAlt: 'QR code for your authenticator app',
  manualKey: 'Cannot scan? Type this key into the app instead:',
  secretNote: 'This key is shown only now. We do not show it again.',
  verifyTitle: 'Enter your code',
  verifyIntro: 'Open your authenticator app and type the 6-digit code for DebateRizz.',
  codeLabel: '6-digit code',
  codeInvalid: 'Please type the 6 numbers from your app.',
  codeWrong: 'That code did not work. Wait for a new one in your app and try again.',
  check: 'Check code',
  checking: 'Checking…',
  loading: 'Getting things ready…',
  enrolFailed: 'We could not start the setup. Please refresh the page and try again.',
  lostButton: 'Lost your authenticator?',
  recoveryIntro:
    'Type one of the 10 recovery codes you were given. It works once. Then you set up a new authenticator.',
  recoveryLabel: 'Recovery code',
  recoveryInvalid: 'That does not look like a recovery code.',
  recoveryWrong: 'That code did not work. Check it and try again, or ask the other adult.',
  recoveryUse: 'Use recovery code',
} as const;
