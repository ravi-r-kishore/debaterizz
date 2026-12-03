// T-054: send-weekly-invite Edge Function (Deno). Deploying it and setting its secrets is a human step (H-5).
// Called by a scheduler with the header x-scheduler-secret. Secrets come from the function's own
// environment only. With no SMTP password set it runs in log mode and sends nothing.
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';
import { sendWeeklyInvite, type PendingMail, type SendWeeklyInviteDeps } from '../_shared/sendWeeklyInvite.ts';

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed.' }), { status: 405 });

  const secret = Deno.env.get('SCHEDULER_SECRET') ?? '';
  const given = req.headers.get('x-scheduler-secret') ?? '';
  const smtpPass = Deno.env.get('SMTP_PASS') ?? '';

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const transport = smtpPass
    ? nodemailer.createTransport({
        host: Deno.env.get('SMTP_HOST') ?? 'smtp.gmail.com',
        port: Number(Deno.env.get('SMTP_PORT') ?? '587'),
        auth: { user: Deno.env.get('SMTP_USER') ?? '', pass: smtpPass },
      })
    : null;

  const deps: SendWeeklyInviteDeps = {
    authorised: secret.length >= 16 && sameText(secret, given),
    mode: transport ? 'send' : 'log',
    dailyLimit: Number(Deno.env.get('MAIL_DAILY_LIMIT') ?? '400'),
    batchSize: Number(Deno.env.get('MAIL_BATCH_SIZE') ?? '50'),
    unsubscribeUrl: `${Deno.env.get('SITE_URL') ?? ''}/settings/email`,
    async sentToday() {
      const { data } = await admin.rpc('mail_sent_today');
      return typeof data === 'number' ? data : Number.MAX_SAFE_INTEGER; // unknown: send nothing
    },
    async pending(kind, limit) {
      const { data } = await admin.rpc('pending_mail', { p_kind: kind, p_limit: limit });
      return ((data ?? []) as Record<string, string | null>[]).map(
        (r): PendingMail => ({
          recipientId: r.recipient_id!,
          userId: r.user_id!,
          email: r.email!,
          debateId: r.debate_id!,
          motion: r.motion!,
          startsAt: r.starts_at!,
          roleLabel: r.role_label ?? null,
          subjectName: r.subject_name ?? null,
        }),
      );
    },
    async send(mail) {
      try {
        await transport!.sendMail({ from: Deno.env.get('MAIL_FROM') ?? '', ...mail });
        return true;
      } catch {
        return false; // never log the address or the error body
      }
    },
    async record(row, kind) {
      await admin.rpc('record_mail_sent', {
        p_recipient: row.recipientId,
        p_kind: kind,
        p_debate: row.debateId,
        p_subject: row.userId,
      });
    },
    log: (line) => console.log(line),
  };

  const result = await sendWeeklyInvite(deps);
  return new Response(JSON.stringify(result), { status: result.status, headers: { 'Content-Type': 'application/json' } });
});
