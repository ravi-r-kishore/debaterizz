import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InviteCode } from './InviteCode';
import { redeemInvite } from './api';

afterEach(cleanup);

describe('redeemInvite', () => {
  it('maps server answers and treats errors as error', async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: 'ok', error: null })
      .mockResolvedValueOnce({ data: 'locked', error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    const c = { rpc } as never;
    expect(await redeemInvite(c, ' abc ')).toBe('ok');
    expect(rpc).toHaveBeenCalledWith('redeem_invite', { p_code: ' abc ' });
    expect(await redeemInvite(c, 'x')).toBe('locked');
    expect(await redeemInvite(c, 'x')).toBe('error');
  });
});

describe('InviteCode', () => {
  const type = (v: string) => {
    fireEvent.change(screen.getByLabelText(/invite code/i), { target: { value: v } });
    fireEvent.click(screen.getByRole('button', { name: /use code/i }));
  };
  it('rejects a badly shaped code without calling the server', () => {
    const onRedeem = vi.fn();
    render(<InviteCode onRedeem={onRedeem} />);
    type('short');
    expect(screen.getByRole('alert').textContent).toMatch(/ten letters and numbers/);
    expect(onRedeem).not.toHaveBeenCalled();
  });
  it('shows a kind message when locked', async () => {
    render(<InviteCode onRedeem={vi.fn().mockResolvedValue('locked')} />);
    type('ABCDEFGHJK');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Too many tries/));
  });
  it('confirms on success', async () => {
    render(<InviteCode onRedeem={vi.fn().mockResolvedValue('ok')} />);
    type('ABCDEFGHJK');
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/accepted/i));
  });
});
