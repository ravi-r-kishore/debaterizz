import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReviewCard } from './ReviewCard';
import { reasonProblem } from './review';

afterEach(cleanup);

const card = (over: Partial<Parameters<typeof ReviewCard>[0]> = {}) => {
  const onDecide = vi.fn();
  render(
    <ReviewCard type="motion" title="This house tests cards" sentLabel="Sent today" preview={<p>Fake preview</p>} onDecide={onDecide} {...over} />,
  );
  return onDecide;
};

describe('reasonProblem', () => {
  it('approve needs no reason, the others do', () => {
    expect(reasonProblem('approve', '')).toBeNull();
    expect(reasonProblem('reject', '  ')).toBe('needed');
    expect(reasonProblem('request_changes', 'Clearer wording')).toBeNull();
    expect(reasonProblem('approve', 'x'.repeat(501))).toBe('too_long');
  });
});

describe('ReviewCard', () => {
  it('shows the type, title, age and preview', () => {
    card();
    expect(screen.getByText('Motion idea')).toBeTruthy();
    expect(screen.getByText('Sent today')).toBeTruthy();
    expect(screen.getByText('Fake preview')).toBeTruthy();
  });
  it('approves without a reason', async () => {
    const onDecide = card();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(onDecide).toHaveBeenCalledWith('approve', ''));
  });
  it('does not request changes without a reason, and tells the reviewer why', () => {
    const onDecide = card();
    fireEvent.click(screen.getByRole('button', { name: 'Request changes' }));
    expect(onDecide).not.toHaveBeenCalled();
    expect(screen.getByText('Please write a short reason first.')).toBeTruthy();
    expect(screen.getByLabelText('Reason (one line)').getAttribute('aria-invalid')).toBe('true');
  });
  it('sends the trimmed reason', async () => {
    const onDecide = card();
    fireEvent.change(screen.getByLabelText('Reason (one line)'), { target: { value: '  Please add a source ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(onDecide).toHaveBeenCalledWith('reject', 'Please add a source'));
  });
  it('disables every decision on your own item', () => {
    const onDecide = card({ isOwnItem: true });
    for (const name of ['Approve', 'Request changes', 'Reject']) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(screen.getByText(/your own item/i)).toBeTruthy();
    expect(onDecide).not.toHaveBeenCalled();
  });
  it('UX review: Reject is a danger outline, unlike Request changes', () => {
    card();
    const reject = screen.getByRole('button', { name: 'Reject' });
    const changes = screen.getByRole('button', { name: 'Request changes' });
    expect(reject.className).toContain('border-danger');
    expect(changes.className).not.toContain('border-danger');
  });
});
