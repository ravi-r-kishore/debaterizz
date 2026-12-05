import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Button, Card, StatusChip } from '../../components/ui';
import { readWeeklyInvite, setWeeklyInvite } from './weeklyInvite';

const t = {
  title: 'Weekly debate invite email',
  body: 'We email you once a week about debates coming up. Emails that tell you your child has a role in a debate are service messages and still arrive.',
  isOn: 'On',
  isOff: 'Stopped',
  stop: 'Stop the weekly invite',
  start: 'Start the weekly invite again',
  stopped: 'The weekly invite is stopped.',
  started: 'The weekly invite is back on.',
  failed: 'That did not work. Please try again.',
};

/** Shows the current state and one action (UX review: never both Stop and Start at once). */
export function WeeklyInviteCard({ db }: { db: Pick<SupabaseClient, 'rpc'> }) {
  const [on, setOn] = useState(true);
  const [msg, setMsg] = useState('');
  const [bad, setBad] = useState(false);
  useEffect(() => {
    let live = true;
    void readWeeklyInvite(db).then((state) => {
      if (live && state !== null) setOn(state);
    });
    return () => {
      live = false;
    };
  }, [db]);
  const run = async (next: boolean) => {
    const ok = await setWeeklyInvite(db, next);
    setBad(!ok);
    if (ok) setOn(next);
    setMsg(ok ? (next ? t.started : t.stopped) : t.failed);
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3>{t.title}</h3>
        <StatusChip status={on ? 'approved' : 'hidden'} label={on ? t.isOn : t.isOff} />
      </div>
      <p className="text-sm text-muted">{t.body}</p>
      <div className="mt-3">
        <Button variant="secondary" onClick={() => void run(!on)}>
          {on ? t.stop : t.start}
        </Button>
      </div>
      {msg ? <p role={bad ? 'alert' : 'status'}>{msg}</p> : null}
    </Card>
  );
}
