import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TopicPoll, TopicVote } from './TopicVoting';
import { agreePercent } from './voting';

afterEach(cleanup);

const emptyPoll = { before: null, after: null, myBefore: null, myAfter: null };

describe('agreePercent', () => {
  it('rounds and handles no votes', () => {
    expect(agreePercent(null)).toBeNull();
    expect(agreePercent({ prop: 0, opp: 0 })).toBeNull();
    expect(agreePercent({ prop: 2, opp: 1 })).toBe(67);
  });
});

describe('TopicVote', () => {
  it('votes, and takes the vote back', async () => {
    const onChange = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(<TopicVote info={{ votes: 1, mine: false }} onChange={onChange} />);
    expect(screen.getByText('1 student wants this next')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Vote for this topic' }));
    expect(onChange).toHaveBeenCalledWith(true);
    await waitFor(() => expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(false));
    rerender(<TopicVote info={{ votes: 2, mine: true }} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Take back my vote' }));
    expect(onChange).toHaveBeenLastCalledWith(false);
  });
  it('shows a friendly error when saving fails', async () => {
    render(<TopicVote info={{ votes: 0, mine: false }} onChange={() => Promise.reject(new Error('x'))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vote for this topic' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
  });
});

describe('TopicPoll', () => {
  it('sends the before answer, and keeps the after question locked', () => {
    const onVote = vi.fn().mockResolvedValue(undefined);
    render(<TopicPoll poll={emptyPoll} onVote={onVote} />);
    expect(screen.getByText(/Answer the first question/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Agree' }));
    expect(onVote).toHaveBeenCalledWith('before', 'prop');
  });
  it('unlocks the after answer once before is in, and shows percentages only when given counts', () => {
    const onVote = vi.fn().mockResolvedValue(undefined);
    render(
      <TopicPoll
        poll={{ before: { prop: 2, opp: 1 }, after: null, myBefore: 'prop', myAfter: null }}
        onVote={onVote}
      />,
    );
    expect(screen.getByText('67% agree')).toBeTruthy();
    expect(screen.getByText('Your answer: Agree')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Disagree' }));
    expect(onVote).toHaveBeenCalledWith('after', 'opp');
    expect(screen.getAllByText('Results show once 3 students have voted.').length).toBe(1);
  });
});
