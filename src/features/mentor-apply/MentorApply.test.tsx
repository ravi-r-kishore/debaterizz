import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MentorApply } from './MentorApply';
import { applyMentor } from './api';

afterEach(cleanup);

describe('applyMentor', () => {
  it('sends the details and maps answers', async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: 'ok', error: null })
      .mockResolvedValueOnce({ data: 'institutional_email_required', error: null })
      .mockResolvedValueOnce({ data: 'weird', error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    const c = { rpc } as never;
    expect(await applyMentor(c, 'A', 'B')).toBe('ok');
    expect(rpc).toHaveBeenCalledWith('apply_mentor', { p_display_name: 'A', p_institution: 'B', p_conduct_version: 'draft-1' });
    expect(await applyMentor(c, 'A', 'B')).toBe('institutional_email_required');
    expect(await applyMentor(c, 'A', 'B')).toBe('error');
    expect(await applyMentor(c, 'A', 'B')).toBe('error');
  });
});

describe('MentorApply', () => {
  it('needs all fields and the conduct tick before calling the server', () => {
    const onApply = vi.fn();
    render(<MentorApply onApply={onApply} />);
    fireEvent.click(screen.getByRole('button', { name: /send application/i }));
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeTruthy();
  });
  it('shows the server answer', async () => {
    const onApply = vi.fn().mockResolvedValue('already_applied');
    render(<MentorApply onApply={onApply} />);
    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Sam' } });
    fireEvent.change(screen.getByLabelText(/school or university/i), { target: { value: 'Uni' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /send application/i }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/already applied/i));
    expect(onApply).toHaveBeenCalledWith('Sam', 'Uni');
  });
});
