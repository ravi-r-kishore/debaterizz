// T-137: debate page visual pass. Layout, timer look, side badge, focus rules.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { QueuePanel } from './QueuePanel';
import { RoomLayout } from './RoomLayout';
import { SidePanel } from './SidePanel';
import { SpeakerStrip } from './SpeakerStrip';
import { ChatTab, PollTab } from './Tabs';
import { TimerCard } from './TimerCard';

afterEach(cleanup);
const noop = () => undefined;
const view = { speech: { side: 'opp' as const, kind: 'substantive' as const, position: 1, durationMs: 300000 }, remainingMs: 61000, overrunMs: 0, phase: 'poi-open' as const, poiAllowed: true };
const src = (f: string) => readFileSync(`src/features/debate-room/${f}`, 'utf8');

describe('timer card look', () => {
  it('names the side with its word and a shape, not colour alone', () => {
    const { container } = render(<TimerCard view={view} status="running" index={1} total={8} canControl={false} callMessage={null} message={null} onControl={noop} />);
    expect(screen.getByText('Opposition')).toBeTruthy();
    expect(container.querySelector('svg')).toBeTruthy();
  });
  it('digits use tabular numbers, 48 px on phones, 72 px on desktop, and never animate', () => {
    const { container } = render(<TimerCard view={view} status="running" index={0} total={8} canControl callMessage={null} message={null} onControl={noop} />);
    const digits = container.querySelector('[aria-hidden="true"].tabular') as HTMLElement;
    expect(digits).toBeTruthy();
    expect(digits.className).toContain('text-5xl');
    expect(digits.className).toContain('lg:text-7xl');
    expect(digits.className).not.toMatch(/animate|transition|duration/);
  });
  it('controls use the 44 px kit buttons', () => {
    render(<TimerCard view={view} status="idle" index={0} total={8} canControl callMessage={null} message={null} onControl={noop} />);
    expect(screen.getByRole('button', { name: 'Start speech' }).className).toContain('min-h-11');
    expect(src('TimerCard.tsx')).toContain('components/ui');
  });
});

describe('room header', () => {
  it('shows a decorative motion cover above the motion title', () => {
    const { container } = render(
      <MemoryRouter>
        <RoomLayout debateId="d" motion="This house bans homework" statusLabel="Live" meet={null} timer={null} strip={null} queue={null} side={null} />
      </MemoryRouter>,
    );
    const img = container.querySelector('img');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('src')).toContain('motion-homework');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This house bans homework');
  });
});

describe('layout switches at 1024 px', () => {
  it('uses lg breakpoints for two columns, sticky timer and the always-visible side panel', () => {
    const { container } = render(
      <MemoryRouter>
        <RoomLayout debateId="d" motion="m" statusLabel="Live" meet={null} timer={<p>t</p>} strip={<p>s</p>} queue={<p>q</p>} side={<SidePanel chat={<p>c</p>} links={<p>l</p>} poll={<p>p</p>} />} />
      </MemoryRouter>,
    );
    expect(container.innerHTML).toContain('lg:grid-cols');
    expect(container.innerHTML).toContain('lg:sticky');
    const aside = container.querySelector('aside') as HTMLElement;
    expect(aside.className).toContain('lg:flex');
    expect(aside.className).not.toMatch(/\bmd:/);
    expect(screen.getByRole('button', { name: /Open chat/ }).className).toContain('lg:hidden');
  });
  it('is dark by default', () => {
    const { container } = render(
      <MemoryRouter>
        <RoomLayout debateId="d" motion="m" statusLabel="Live" meet={null} timer={null} strip={null} queue={null} side={null} />
      </MemoryRouter>,
    );
    expect((container.firstChild as HTMLElement).className).toContain('dark');
  });
});

describe('speaker strip', () => {
  it('has numbered speeches, each with a side shape, and marks the current one', () => {
    const { container } = render(<SpeakerStrip preset="standard" index={2} names={{}} />);
    const items = container.querySelectorAll('li');
    expect(items.length).toBeGreaterThanOrEqual(6);
    items.forEach((li) => expect(li.querySelector('svg')).toBeTruthy());
    expect(items[2]!.getAttribute('aria-current')).toBe('step');
  });
});

describe('queue', () => {
  it('shows Accept and Decline to the speaker', () => {
    const q = [{ id: 'q1', kind: 'poi' as const, status: 'waiting' as const, at: '', from_id: 'u2', from_name: 'Ravi', to_id: 'u1', to_name: 'Asha' }];
    render(<QueuePanel queue={q} myId="u1" isSpeaker isModerator={false} poiAllowed message={null} onAsk={noop} onAnswer={noop} />);
    expect(screen.getByRole('button', { name: /Accept/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Decline/ })).toBeTruthy();
  });
});

describe('side panel keyboard and focus', () => {
  it('Chat, Links and Poll tabs are real tabs reachable by keyboard', () => {
    render(<SidePanel chat={<p>c</p>} links={<p>l</p>} poll={<p>p</p>} />);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Chat', 'Links', 'Poll']);
    expect(screen.getByRole('tab', { name: 'Chat' }).tabIndex).toBe(0);
  });
  it('a new chat message does not take focus', () => {
    const m = (id: string) => ({ id, debate_id: 'd', user_id: 'u', name: 'Asha', text: 'hi ' + id, at: '2027-01-01T00:00:00Z' });
    const props = { isModerator: false, canPost: true, message: null, onSend: () => Promise.resolve(true), onDelete: noop, onMute: noop };
    const { rerender } = render(<ChatTab {...props} messages={[m('1')]} />);
    const box = screen.getByRole('textbox');
    box.focus();
    fireEvent.change(box, { target: { value: 'draft' } });
    rerender(<ChatTab {...props} messages={[m('1'), m('2')]} />);
    expect(document.activeElement).toBe(box);
    expect((box as HTMLInputElement).value).toBe('draft');
  });
});

describe('pre-vote bar', () => {
  it('shows gold agree and red disagree shares with words and shapes, not colour alone', () => {
    const { container } = render(
      <PollTab summary={{ closed: false, before: { prop: 3, opp: 1 }, after: null, shift: null, mine_before: null, mine_after: null }} phase="before" canVote={false} canClose={false} message={null} onVote={noop} onClose={noop} />,
    );
    expect(screen.getByText(/75% agree/i)).toBeTruthy();
    expect(screen.getByText(/25% disagree/i)).toBeTruthy();
    expect(container.querySelectorAll('svg').length).toBe(2);
    expect(container.querySelector('.bg-prop')).toBeTruthy();
    expect(container.querySelector('.bg-opp')).toBeTruthy();
  });
});
