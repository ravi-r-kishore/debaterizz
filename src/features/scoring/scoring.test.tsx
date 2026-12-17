import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { submitRating, submitScore, pickWinner, scoringStrings } from './scoring';
import { BallotForm } from './BallotForm';
import { RatingForm } from './RatingForm';

afterEach(cleanup);

const speakers = [
  { user_id: 's1', display_name: 'Asha', side: 'prop' as const, position: 1 },
  { user_id: 's2', display_name: 'Ben', side: 'opp' as const, position: 1 },
];

describe('scoring data calls', () => {
  it('calls the existing functions with the right names', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    expect(await submitScore({ rpc }, 'd', 's1', 3, 4, 5, ' good ')).toBe('ok');
    expect(rpc).toHaveBeenCalledWith('judge_submit_score', { p_debate: 'd', p_speaker: 's1', p_style: 3, p_content: 4, p_strategy: 5, p_feedback: 'good' });
    await pickWinner({ rpc }, 'd', 'prop');
    expect(rpc).toHaveBeenCalledWith('judge_pick_winner', { p_debate: 'd', p_side: 'prop' });
    await submitRating({ rpc }, 'd', 's1', 1, 2, 3);
    expect(rpc).toHaveBeenCalledWith('rate_speaker', { p_debate: 'd', p_speaker: 's1', p_arguments: 1, p_delivery: 2, p_persuasiveness: 3 });
  });
  it('maps refusals to friendly words', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: { code: 'P0001' } });
    expect(await submitRating({ rpc }, 'd', 's1', 1, 1, 1)).toBe('closed');
    const rpc2 = vi.fn().mockResolvedValue({ error: { code: '42501' } });
    expect(await submitScore({ rpc: rpc2 }, 'd', 's1', 1, 1, 1, 'x')).toBe('not_allowed');
  });
  it('refuses empty feedback before calling the server', async () => {
    const rpc = vi.fn();
    expect(await submitScore({ rpc }, 'd', 's1', 3, 3, 3, '   ')).toBe('bad_input');
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('BallotForm', () => {
  it('needs feedback and a winner, and sends the scores', async () => {
    const onScore = vi.fn().mockResolvedValue('ok');
    const onPick = vi.fn().mockResolvedValue('ok');
    render(<BallotForm speakers={speakers} locked={false} existing={null} onScore={onScore} onPick={onPick} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Save scores' })[0]);
    expect(onScore).not.toHaveBeenCalled();
    fireEvent.change(screen.getAllByLabelText('Written feedback')[0], { target: { value: 'Clear points' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save scores' })[0]);
    await waitFor(() => expect(onScore).toHaveBeenCalledWith('s1', 3, 3, 3, 'Clear points'));
    fireEvent.click(screen.getByRole('radio', { name: 'Opposition' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save winner' }));
    await waitFor(() => expect(onPick).toHaveBeenCalledWith('opp'));
  });
  it('is read-only once the result is published', () => {
    render(<BallotForm speakers={speakers} locked existing={null} onScore={vi.fn()} onPick={vi.fn()} />);
    expect(screen.getByText(scoringStrings.locked)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save scores' })).toBeNull();
  });
});

describe('RatingForm', () => {
  it('has no free text field and hides averages under 3 raters', async () => {
    const onRate = vi.fn().mockResolvedValue('ok');
    const { container } = render(
      <RatingForm speakers={speakers} myId="me" onRate={onRate} summary={[{ speaker_id: 's1', raters: 2, average: null }]} />,
    );
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.querySelector('input[type="text"]')).toBeNull();
    expect(screen.getAllByText(scoringStrings.notEnoughRaters).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Send rating' })[0]);
    await waitFor(() => expect(onRate).toHaveBeenCalledWith('s1', 3, 3, 3));
  });
  it('shows the average once 3 have rated, and never offers rating yourself', () => {
    render(
      <RatingForm speakers={speakers} myId="s2" onRate={vi.fn()} summary={[{ speaker_id: 's1', raters: 3, average: { arguments: 4, delivery: 3.5, persuasiveness: 4.2 } }]} />,
    );
    expect(screen.getByText(/Arguments 4/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Send rating' })).toHaveLength(1);
  });
});

describe('BallotForm speech marks (badges, 2026-12-17)', () => {
  const speakers = [{ user_id: 's1', display_name: 'Speaker One', side: 'prop' as const, position: 1 }];
  it('saves the reply and standout ticks for a speaker', async () => {
    const onMark = vi.fn().mockResolvedValue('ok');
    render(<BallotForm speakers={speakers} locked={false} existing={null} onScore={vi.fn()} onPick={vi.fn()} onMark={onMark} />);
    fireEvent.click(screen.getByLabelText(/Gave the reply speech/));
    await waitFor(() => expect(onMark).toHaveBeenCalledWith('s1', true, false));
    fireEvent.click(screen.getByLabelText(/Standout speech/));
    await waitFor(() => expect(onMark).toHaveBeenLastCalledWith('s1', true, true));
  });
  it('locks the ticks once the result is published', () => {
    render(<BallotForm speakers={speakers} locked existing={null} onScore={vi.fn()} onPick={vi.fn()} onMark={vi.fn()} />);
    expect((screen.getByLabelText(/Gave the reply speech/) as HTMLInputElement).disabled).toBe(true);
  });
});
