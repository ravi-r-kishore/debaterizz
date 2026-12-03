// T-054: logic for the send-weekly-invite function (Deno and Node safe; outside calls go through `deps`).
// Role mail goes out before invites. One batch per call, never past the daily limit. A failed send is not
// recorded, so it is tried again next run; three failures in a row stop the run. In log mode (dev, or
// before H-5 is done) nothing is sent or recorded and the log holds no address and no child name.

export type MailKind = 'invite' | 'role';

export type PendingMail = {
  recipientId: string;
  userId: string;
  email: string;
  debateId: string;
  motion: string;
  startsAt: string;
  roleLabel: string | null;
  subjectName: string | null;
};

export type OutgoingMail = { to: string; subject: string; text: string };

export type SendWeeklyInviteDeps = {
  /** True only when the caller sent the scheduler secret. */
  authorised: boolean;
  mode: 'send' | 'log';
  dailyLimit: number;
  batchSize: number;
  unsubscribeUrl: string;
  sentToday(): Promise<number>;
  pending(kind: MailKind, limit: number): Promise<PendingMail[]>;
  send(mail: OutgoingMail): Promise<boolean>;
  record(row: PendingMail, kind: MailKind): Promise<void>;
  log(line: string): void;
};

export type SendWeeklyInviteResult =
  | { status: 200; sent: number; failed: number; logged: number; limitReached: boolean }
  | { status: 401; error: string };

const MAX_FAILS_IN_A_ROW = 3;

function whenIst(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso));
}

export function buildMail(row: PendingMail, kind: MailKind, unsubscribeUrl: string): OutgoingMail {
  const when = whenIst(row.startsAt);
  if (kind === 'role') {
    const who = row.subjectName ?? 'You';
    return {
      to: row.email,
      subject: 'Your DebateRizz role is ready',
      text: [
        `${who} ${row.subjectName ? 'has' : 'have'} a place as ${row.roleLabel ?? 'a participant'} in this week's debate.`,
        '',
        `Motion: ${row.motion}`,
        `When: ${when} (India time)`,
        '',
        'Sign in to DebateRizz for the Meet link and the preparation notes.',
      ].join('\n'),
    };
  }
  return {
    to: row.email,
    subject: 'This week on DebateRizz',
    text: [
      "This week's debate is open for sign-up.",
      '',
      `Motion: ${row.motion}`,
      `When: ${when} (India time)`,
      '',
      'Sign in to DebateRizz to sign up or to watch.',
      '',
      `Stop these weekly emails: ${unsubscribeUrl}`,
    ].join('\n'),
  };
}

export async function sendWeeklyInvite(deps: SendWeeklyInviteDeps): Promise<SendWeeklyInviteResult> {
  if (!deps.authorised) return { status: 401, error: 'Not allowed.' };

  let budget = Math.min(deps.batchSize, deps.dailyLimit - (await deps.sentToday()));
  if (budget <= 0) return { status: 200, sent: 0, failed: 0, logged: 0, limitReached: true };

  let sent = 0;
  let failed = 0;
  let logged = 0;
  let inARow = 0;

  for (const kind of ['role', 'invite'] as const) {
    if (budget <= 0 || inARow >= MAX_FAILS_IN_A_ROW) break;
    const rows = await deps.pending(kind, budget);
    for (const row of rows) {
      if (budget <= 0 || inARow >= MAX_FAILS_IN_A_ROW) break;
      if (deps.mode === 'log') {
        deps.log(`[dev mail] ${kind} for debate ${row.debateId}`);
        logged += 1;
        budget -= 1;
        continue;
      }
      const ok = await deps.send(buildMail(row, kind, deps.unsubscribeUrl));
      if (ok) {
        await deps.record(row, kind);
        sent += 1;
        inARow = 0;
      } else {
        failed += 1;
        inARow += 1;
      }
      budget -= 1;
    }
  }
  return { status: 200, sent, failed, logged, limitReached: false };
}
