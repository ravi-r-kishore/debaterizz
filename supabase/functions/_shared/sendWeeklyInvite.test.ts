import { describe, expect, it } from 'vitest';
import { sendWeeklyInvite, type PendingMail, type SendWeeklyInviteDeps } from './sendWeeklyInvite';

const row = (n: number, kind: 'invite' | 'role'): PendingMail => ({
  recipientId: `r${n}`,
  userId: kind === 'role' ? `u${n}` : `r${n}`,
  email: `parent${n}@example.invalid`,
  debateId: 'd1',
  motion: 'This house tests fake mail',
  startsAt: '2026-12-10T12:30:00Z',
  roleLabel: kind === 'role' ? 'speaker' : null,
  subjectName: kind === 'role' ? 'Student One' : null,
});

type Over = Partial<SendWeeklyInviteDeps> & { invites?: number; roles?: number };

function make(over: Over = {}) {
  const sent: { to: string; subject: string; text: string }[] = [];
  const recorded: string[] = [];
  const logs: string[] = [];
  const { invites = 0, roles = 0, ...rest } = over;
  const deps: SendWeeklyInviteDeps = {
    authorised: true,
    mode: 'send',
    dailyLimit: 100,
    batchSize: 20,
    unsubscribeUrl: 'https://example.invalid/unsubscribe',
    sentToday: async () => 0,
    pending: async (kind, limit) =>
      Array.from({ length: Math.min(limit, kind === 'invite' ? invites : roles) }, (_, i) => row(i + 1, kind)),
    send: async (m) => {
      sent.push(m);
      return true;
    },
    record: async (r, kind) => {
      recorded.push(`${kind}:${r.recipientId}`);
    },
    log: (l) => logs.push(l),
    ...rest,
  };
  return { deps, sent, recorded, logs };
}

describe('sendWeeklyInvite', () => {
  it('refuses a caller without the secret and does nothing', async () => {
    const t = make({ authorised: false, invites: 3 });
    expect(await sendWeeklyInvite(t.deps)).toEqual({ status: 401, error: 'Not allowed.' });
    expect(t.sent).toHaveLength(0);
  });

  it('sends roles first, then invites, and records each send', async () => {
    const t = make({ invites: 2, roles: 1 });
    const r = await sendWeeklyInvite(t.deps);
    expect(r).toMatchObject({ status: 200, sent: 3, failed: 0 });
    expect(t.recorded).toEqual(['role:r1', 'invite:r1', 'invite:r2']);
  });

  it('stays under the daily limit, counting what was already sent', async () => {
    const t = make({ invites: 10, dailyLimit: 5, sentToday: async () => 3 });
    const r = await sendWeeklyInvite(t.deps);
    expect(r).toMatchObject({ status: 200, sent: 2 });
    expect(t.sent).toHaveLength(2);
  });

  it('sends nothing when the daily limit is already used', async () => {
    const t = make({ invites: 10, dailyLimit: 5, sentToday: async () => 5 });
    expect(await sendWeeklyInvite(t.deps)).toMatchObject({ status: 200, sent: 0, limitReached: true });
    expect(t.sent).toHaveLength(0);
  });

  it('never sends more than one batch per call', async () => {
    const t = make({ invites: 50, batchSize: 4 });
    expect(await sendWeeklyInvite(t.deps)).toMatchObject({ sent: 4 });
  });

  it('does not record a failed send, and stops after 3 failures in a row', async () => {
    const t = make({ invites: 10, send: async () => false });
    const r = await sendWeeklyInvite(t.deps);
    expect(r).toMatchObject({ status: 200, sent: 0, failed: 3 });
    expect(t.recorded).toHaveLength(0);
  });

  it('in log mode sends and records nothing, and the log holds no address or child name', async () => {
    const t = make({ mode: 'log', invites: 1, roles: 1 });
    const r = await sendWeeklyInvite(t.deps);
    expect(r).toMatchObject({ status: 200, sent: 0, logged: 2 });
    expect(t.sent).toHaveLength(0);
    expect(t.recorded).toHaveLength(0);
    const all = t.logs.join('\n');
    expect(all).not.toContain('example.invalid');
    expect(all).not.toContain('Student One');
  });

  it('invite mail has an unsubscribe link; role mail names the role and is plain text', async () => {
    const t = make({ invites: 1, roles: 1 });
    await sendWeeklyInvite(t.deps);
    const role = t.sent[0]!;
    const invite = t.sent[1]!;
    expect(role.text).toContain('speaker');
    expect(role.text).toContain('Student One');
    expect(invite.text).toContain('https://example.invalid/unsubscribe');
    expect(invite.text).toContain('This house tests fake mail');
    expect(role.text).not.toMatch(/<[a-z]/i);
  });

  it('times are shown in India time', async () => {
    const t = make({ invites: 1 });
    await sendWeeklyInvite(t.deps);
    expect(t.sent[0]!.text).toContain('6:00 pm');
  });
});
