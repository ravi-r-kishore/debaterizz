import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { announcement, formatClock } from './announce';
import { QueuePanel } from './QueuePanel';
import { RoomLayout } from './RoomLayout';
import { SidePanel } from './SidePanel';
import { SpeakerStrip } from './SpeakerStrip';
import { ChatTab, LinksTab, PollTab } from './Tabs';
import { TimerCard } from './TimerCard';

afterEach(cleanup);

const sec = (n: number) => n * 1000;

describe('timer announcements', () => {
  it('speaks every minute, at 30 and at 10 seconds, and at zero', () => {
    expect(announcement(sec(242.5), sec(241.8))).toBeNull();
    expect(announcement(sec(240.2), sec(239.9))).toBe('4 minutes left');
    expect(announcement(sec(61), sec(59.5))).toBe('1 minute left');
    expect(announcement(sec(31), sec(29.7))).toBe('30 seconds left');
    expect(announcement(sec(11), sec(9.7))).toBe('10 seconds left');
    expect(announcement(sec(1), 0)).toBe('Time is up');
  });
  it('says nothing between marks, on the first tick, or when time goes up', () => {
    expect(announcement(sec(200), sec(199))).toBeNull();
    expect(announcement(null, sec(30))).toBeNull();
    expect(announcement(sec(10), sec(50))).toBeNull();
  });
  it('picks the nearest mark if a tick was missed', () => {
    expect(announcement(sec(35), sec(5))).toBe('10 seconds left');
  });
  it('formats the clock', () => {
    expect(formatClock(sec(300))).toBe('5:00');
    expect(formatClock(sec(59.2))).toBe('1:00');
  });
});

const view = { speech: { side: 'prop' as const, kind: 'substantive' as const, position: 1, durationMs: 300000 }, remainingMs: 61000, overrunMs: 0, phase: 'poi-open' as const, poiAllowed: true };
const noop = () => undefined;

function timer(remainingMs: number, status: 'running' | 'idle' = 'running') {
  return (
    <TimerCard view={{ ...view, remainingMs }} status={status} index={0} total={8} canControl callMessage={null} message={null} onControl={noop} />
  );
}

describe('timer card', () => {
  it('hides the digits from screen readers and announces only marks', () => {
    const { rerender } = render(timer(61000));
    expect(document.querySelector('.tabular[aria-hidden="true"]')?.textContent).toBe('1:01');
    const live = screen.getByRole('status');
    expect(live.textContent).toBe('');
    rerender(timer(59500));
    expect(screen.getByRole('status').textContent).toBe('1 minute left');
    rerender(timer(58500));
    expect(screen.getByRole('status').textContent).toBe('1 minute left');
  });
  it('shows controls only to the moderator', () => {
    const { rerender } = render(timer(61000));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    rerender(<TimerCard view={view} status="running" index={0} total={8} canControl={false} callMessage={null} message={null} onControl={noop} />);
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
  });
});

describe('side panel', () => {
  const panel = <SidePanel chat={<p>chat body</p>} links={<p>links body</p>} poll={<p>poll body</p>} />;
  it('moves between tabs with the arrow keys', () => {
    render(panel);
    const chat = screen.getByRole('tab', { name: 'Chat' });
    expect(chat.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(chat, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Links' }).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Links' }));
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Links' }), { key: 'ArrowLeft' });
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Chat' }), { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'Poll' }).getAttribute('aria-selected')).toBe('true');
  });
  it('the phone sheet opens, closes and closes on Escape', () => {
    render(panel);
    const toggle = screen.getByRole('button', { name: 'Open chat, links and poll' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Chat' }), { key: 'Escape' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('help dialog and shortcuts', () => {
  const layout = (onPoiKey = vi.fn()) => (
    <MemoryRouter>
      <RoomLayout debateId="d1" motion="This house tests" statusLabel="Live now" meet={null} timer={<p>t</p>} strip={<p>s</p>} queue={<p>q</p>} side={<p>side</p>} onPoiKey={onPoiKey} />
    </MemoryRouter>
  );
  it('opens with ? and the button, closes with Escape and gives focus back', () => {
    render(layout());
    const btn = screen.getByRole('button', { name: 'Keyboard help' });
    btn.focus();
    fireEvent.keyDown(window, { key: '?' });
    expect(screen.getByRole('dialog', { name: 'Keyboard help' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(btn);
  });
  it('P asks a POI but not while typing', () => {
    const onPoiKey = vi.fn();
    render(
      <>
        {layout(onPoiKey)}
        <input aria-label="x" />
      </>,
    );
    fireEvent.keyDown(window, { key: 'p' });
    expect(onPoiKey).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByLabelText('x'), { key: 'p' });
    expect(onPoiKey).toHaveBeenCalledTimes(1);
  });
});

describe('accessibility (axe)', () => {
  it('the assembled room has no violations', async () => {
    const msg = { id: 'm1', debate_id: 'd1', user_id: 'u1', name: 'Asha', text: 'Good point', at: '2027-01-01T00:00:00Z' };
    const link = { id: 'l1', debate_id: 'd1', user_id: 'u1', name: 'Asha', title: 'A source', url: 'https://example.org/a', at: '2027-01-01T00:00:00Z' };
    const queue = [{ id: 'q1', kind: 'poi' as const, status: 'waiting' as const, at: '', from_id: 'u2', from_name: 'Ravi', to_id: 'u1', to_name: 'Asha' }];
    render(
      <MemoryRouter>
        <RoomLayout
          debateId="d1"
          motion="This house tests"
          statusLabel="Live now"
          meet={null}
          timer={timer(61000)}
          strip={<SpeakerStrip preset="standard" index={0} names={{ prop1: 'Asha' }} />}
          queue={<QueuePanel queue={queue} myId="u1" isSpeaker isModerator={false} poiAllowed message={null} onAsk={noop} onAnswer={noop} />}
          side={
            <SidePanel
              chat={<ChatTab messages={[msg]} isModerator canPost message={null} onSend={() => Promise.resolve(true)} onDelete={noop} onMute={noop} />}
              links={<LinksTab links={[link]} isModerator canPost message={null} onAdd={() => Promise.resolve(true)} onRemove={noop} />}
              poll={<PollTab summary={{ closed: false, before: { prop: 5, opp: 3 }, after: null, shift: null, mine_before: null, mine_after: null }} phase="before" canVote canClose message={null} onVote={noop} onClose={noop} />}
            />
          }
        />
      </MemoryRouter>,
    );
    await act(async () => undefined);
    const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});
