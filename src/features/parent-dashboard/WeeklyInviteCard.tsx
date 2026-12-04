import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Card } from '../../components/ui';
import { setWeeklyInvite } from './weeklyInvite';

const t = {
  title: 'Weekly debate invite email',
  body: 'We email you once a week about debates coming up. Emails that tell you your child has a role in a debate are service messages and still arrive.',
  stop: 'Stop the weekly invite',
  start: 'Start the weekly invite again',
  stopped: 'The weekly invite is stopped.',
  started: 'The weekly invite is back on.',
  failed: 'That did not work. Please try again.',
};

export function WeeklyInviteCard({ db }: { db: Pick<SupabaseClient, 'rpc'> }) {
  const [msg, setMsg] = useState('');
  const [bad, setBad] = useState(false);
  const run = async (on: boolean) => {
    const ok = await setWeeklyInvite(db, on);
    setBad(!ok);
    setMsg(ok ? (on ? t.started : t.stopped) : t.failed);
  };
  return (
    <Card>
      <h3>{t.title}</h3>
      <p className="text-sm text-muted">{t.body}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => void run(false)}>
          {t.stop}
        </button>
        <button type="button" onClick={() => void run(true)}>
          {t.start}
        </button>
      </div>
      {msg ? <p role={bad ? 'alert' : 'status'}>{msg}</p> : null}
    </Card>
  );
}
