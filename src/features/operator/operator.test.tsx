import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { gaugeLevel, healthGauges, ageLabel, parseOperatorToday } from './today';
import { AccessLogView, KeysView, OperatorTodayView } from './OperatorViews';

afterEach(cleanup);
const wrap = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);
const MB = 1024 * 1024;
const NOW = new Date('2026-12-10T10:00:00Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3600_000).toISOString();

const raw = {
  pending_families: 2,
  pending_oldest_hours: 60,
  escalations: 1,
  escalations_oldest_hours: 3,
  hidden: 0,
  hidden_oldest_hours: 0,
  data_requests: null,
  mentor_applications: 1,
  reports_over_48h: 4,
  council_active: 3,
  council_total: 5,
  away: { me: null, other: '2026-12-20' },
  health: {
    db_bytes: 360 * MB,
    monthly_active: 45000,
    realtime_messages: null,
    emails_today: 10,
    builds: null,
    last_backup: hoursAgo(24 * 9),
    last_keepalive: hoursAgo(5),
  },
};

describe('gauges', () => {
  it('turns amber at 70% and red at 90%', () => {
    expect(gaugeLevel(0.69)).toBe('ok');
    expect(gaugeLevel(0.7)).toBe('amber');
    expect(gaugeLevel(0.89)).toBe('amber');
    expect(gaugeLevel(0.9)).toBe('red');
    expect(gaugeLevel(1.4)).toBe('red');
  });
  it('rates each free-plan number against its limit', () => {
    const g = Object.fromEntries(healthGauges(parseOperatorToday(raw).health, NOW).map((x) => [x.id, x]));
    expect(g.db!.level).toBe('amber'); // 360 of 500 MB
    expect(g.users!.level).toBe('red'); // 45,000 of 50,000
    expect(g.emails!.level).toBe('ok');
    expect(g.realtime!.level).toBe('unknown');
    expect(g.builds!.level).toBe('unknown');
  });
  it('backup is red after 8 days and keep-alive amber then red as the 7-day pause nears', () => {
    const g = (b: number | null, k: number | null) =>
      Object.fromEntries(
        healthGauges(
          parseOperatorToday({ ...raw, health: { ...raw.health, last_backup: b === null ? null : hoursAgo(b), last_keepalive: k === null ? null : hoursAgo(k) } }).health,
          NOW,
        ).map((x) => [x.id, x.level]),
      );
    expect(g(24 * 7, 24 * 2).backup).toBe('ok');
    expect(g(24 * 8 + 1, 24 * 2).backup).toBe('red');
    expect(g(24, 24 * 5).keepalive).toBe('amber');
    expect(g(24, 24 * 6.5).keepalive).toBe('red');
    expect(g(null, null).backup).toBe('red');
    expect(g(null, null).keepalive).toBe('red');
  });
  it('words ages', () => {
    expect([0, 5, 47, 60].map(ageLabel)).toEqual(['under an hour', '5 hours', '47 hours', '2 days']);
  });
  it('reads odd answers as empty, never as a crash', () => {
    const d = parseOperatorToday({ pending_families: 'x', health: 'no', away: null });
    expect(d.pendingFamilies).toBe(0);
    expect(d.dataRequests).toBeNull();
    expect(d.away.me).toBeNull();
  });
});

describe('Operator Today', () => {
  it('shows a card each with one button, and says what is not tracked', () => {
    wrap(<OperatorTodayView data={parseOperatorToday(raw)} now={NOW} onAway={vi.fn()} error={false} />);
    expect(screen.getAllByRole('link', { name: 'Open' }).length).toBeGreaterThanOrEqual(6);
    expect(screen.getByText('Oldest has waited 2 days')).toBeTruthy();
    expect(screen.getAllByText('Not tracked yet').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('3 of 5 council members are on cover')).toBeTruthy();
  });
  it('shows the days left on the soonest data request', () => {
    wrap(<OperatorTodayView data={parseOperatorToday({ ...raw, data_requests: 2, data_requests_due_days: 12 })} now={NOW} onAway={vi.fn()} error={false} />);
    expect(screen.getByText('The soonest is due in 12 days')).toBeTruthy();
    cleanup();
    wrap(<OperatorTodayView data={parseOperatorToday({ ...raw, data_requests: 1, data_requests_due_days: -2 })} now={NOW} onAway={vi.fn()} error={false} />);
    expect(screen.getByText('The soonest one is overdue')).toBeTruthy();
  });
  it('shows the health strip with amber and red labels', () => {
    wrap(<OperatorTodayView data={parseOperatorToday(raw)} now={NOW} onAway={vi.fn()} error={false} />);
    expect(screen.getByText('Database size').closest('li')?.textContent).toMatch(/Getting full/);
    expect(screen.getByText('Monthly users').closest('li')?.textContent).toMatch(/Act now/);
    expect(screen.getByText('Last backup').closest('li')?.textContent).toMatch(/Act now/);
  });
  it('tells you when the other adult is away and lets you set your own date', () => {
    const onAway = vi.fn();
    wrap(<OperatorTodayView data={parseOperatorToday(raw)} now={NOW} onAway={onAway} error={false} />);
    expect(screen.getByText(/The other adult is away until 2026-12-20/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Away until'), { target: { value: '2026-12-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set away' }));
    expect(onAway).toHaveBeenCalledWith('2026-12-15');
  });
});

describe('Admin access log', () => {
  it('needs a reason of 10 characters before it sends', () => {
    const onSave = vi.fn();
    wrap(<AccessLogView entries={[]} onSave={onSave} error={false} today="2026-12-10" />);
    fireEvent.change(screen.getByLabelText('Service'), { target: { value: 'Supabase dashboard' } });
    fireEvent.change(screen.getByLabelText('Why'), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Why'), { target: { value: 'Applied a reviewed migration' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(onSave).toHaveBeenCalledWith({ usedOn: '2026-12-10', service: 'Supabase dashboard', reason: 'Applied a reviewed migration', changed: '' });
  });
});

describe('Key rotation', () => {
  it('lists each service with how to rotate and its last date', () => {
    const onMark = vi.fn();
    wrap(
      <KeysView
        keys={[{ service: 'supabase_service_key', label: 'Supabase service key', howTo: 'Create a new key.', lastRotated: null }]}
        onMark={onMark}
        today="2026-12-10"
        error={false}
      />,
    );
    expect(screen.getByText('Supabase service key')).toBeTruthy();
    expect(screen.getByText('Never recorded')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Rotated today' }));
    expect(onMark).toHaveBeenCalledWith('supabase_service_key', '2026-12-10');
  });
});
