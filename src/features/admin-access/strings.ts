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
} as const;
