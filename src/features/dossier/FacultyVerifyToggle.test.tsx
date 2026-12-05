import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FacultyVerifyToggle } from './FacultyVerifyToggle';
import { verifyStrings as s } from './verifyStrings';

afterEach(cleanup);

describe('UX review: Faculty Verified toggle', () => {
  it('marks an unverified dossier as verified', async () => {
    const onSet = vi.fn().mockResolvedValue(undefined);
    render(<FacultyVerifyToggle verified={false} onSet={onSet} />);
    expect(screen.getByText(s.notVerified)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: s.add }));
    await waitFor(() => expect(onSet).toHaveBeenCalledWith(true));
    expect(await screen.findByRole('status')).toBeTruthy();
  });
  it('removes the badge from a verified dossier', async () => {
    const onSet = vi.fn().mockResolvedValue(undefined);
    render(<FacultyVerifyToggle verified onSet={onSet} />);
    fireEvent.click(screen.getByRole('button', { name: s.remove }));
    await waitFor(() => expect(onSet).toHaveBeenCalledWith(false));
  });
  it('says so kindly when the database refuses', async () => {
    render(<FacultyVerifyToggle verified={false} onSet={vi.fn().mockRejectedValue(new Error('42501'))} />);
    fireEvent.click(screen.getByRole('button', { name: s.add }));
    expect((await screen.findByRole('alert')).textContent).toBe(s.failed);
  });
  it('shows a tick only when the dossier is verified', () => {
    const { container, rerender } = render(<FacultyVerifyToggle verified={false} onSet={vi.fn()} />);
    expect(container.querySelector('[data-icon="verified"]')).toBeNull();
    expect(container.querySelector('[data-icon="not-verified"]')).not.toBeNull();
    rerender(<FacultyVerifyToggle verified onSet={vi.fn()} />);
    expect(container.querySelector('[data-icon="verified"]')).not.toBeNull();
  });
});
