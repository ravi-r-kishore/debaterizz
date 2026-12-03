import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MeetPanel } from './MeetPanel';
import { getMeetLink, isMeetLink, saveMeetLink } from './meet';

afterEach(cleanup);
const GOOD = 'https://meet.google.com/abc-defg-hij';
const rpc = (r: { data?: unknown; error?: { code: string } | null }) => ({ rpc: vi.fn().mockResolvedValue({ data: null, error: null, ...r }) });

describe('meet link checks', () => {
  it('accepts only the exact Meet address', () => {
    expect(isMeetLink(GOOD)).toBe(true);
    for (const bad of [
      'http://meet.google.com/abc-defg-hij',
      'https://meet.google.com.evil.example/abc-defg-hij',
      'https://meet.google.com/abc-defg-hij?x=1',
      'https://meet.google.com/abc-defg-hij ',
      'https://u@meet.google.com/abc-defg-hij',
      'javascript:alert(1)',
      'https://meet.google.com/abc',
      '',
    ]) {
      expect(isMeetLink(bad)).toBe(false);
    }
  });
  it('never calls the server with a bad link', async () => {
    const d = rpc({});
    expect(await saveMeetLink('x', 'https://evil.example', d as never)).toBe('invalid');
    expect(d.rpc).not.toHaveBeenCalled();
    expect(await saveMeetLink('x', ` ${GOOD} `, d as never)).toBe('ok');
    expect(d.rpc).toHaveBeenCalledWith('set_meet_link', { p_debate: 'x', p_link: GOOD });
    expect(await saveMeetLink('x', null, d as never)).toBe('ok');
  });
  it('maps server refusals', async () => {
    expect(await saveMeetLink('x', GOOD, rpc({ error: { code: '42501' } }) as never)).toBe('refused');
    expect(await saveMeetLink('x', GOOD, rpc({ error: { code: 'P0001' } }) as never)).toBe('closed');
  });
  it('a link the server returns is shown only if it is a Meet link', async () => {
    expect(await getMeetLink('x', rpc({ data: GOOD }) as never)).toBe(GOOD);
    expect(await getMeetLink('x', rpc({ data: 'https://evil.example/' }) as never)).toBeNull();
    expect(await getMeetLink('x', rpc({ data: null }) as never)).toBeNull();
  });
});

describe('meet panel', () => {
  it('shows the button, the join-muted banner, and opens safely in a new tab', () => {
    render(<MeetPanel link={GOOD} canEdit={false} onSave={() => {}} />);
    const a = screen.getByRole('link', { name: /Open Meet/ });
    expect(a.getAttribute('href')).toBe(GOOD);
    expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(screen.getByRole('note').textContent).toContain('microphone and camera off');
    expect(screen.queryByLabelText(/Meet link \(from/)).toBeNull();
  });
  it('shows no button and no link text when the server gave nothing', () => {
    render(<MeetPanel link={null} canEdit={false} onSave={() => {}} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('The moderator has not added the Meet link yet.')).toBeTruthy();
  });
  it('the moderator form saves what was pasted', () => {
    const onSave = vi.fn();
    render(<MeetPanel link={null} canEdit onSave={onSave} />);
    fireEvent.change(screen.getByLabelText(/Meet link \(from/), { target: { value: GOOD } });
    fireEvent.click(screen.getByRole('button', { name: 'Save link' }));
    expect(onSave).toHaveBeenCalledWith(GOOD);
  });
});
