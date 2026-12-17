import { describe, expect, it, vi } from 'vitest';
import { emailSignupEnabled, microsoftSigninEnabled, registerParent } from './registerParent';

const input = { displayName: 'Test Parent 1', declared: true };

describe('registerParent', () => {
  it('does not call the server when the declaration is not ticked', async () => {
    const rpc = vi.fn();
    expect(await registerParent({ rpc } as never, { ...input, declared: false })).toBe('declaration_required');
    expect(rpc).not.toHaveBeenCalled();
  });
  it('passes the server status through', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'ok', error: null });
    expect(await registerParent({ rpc } as never, input)).toBe('ok');
    // Open registration: no invite code is sent.
    expect(rpc).toHaveBeenCalledWith('register_parent', {
      p_display_name: 'Test Parent 1',
      p_declaration_version: 'draft-0',
    });
  });
  it('maps errors and unknown answers to a safe message', async () => {
    const failing = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } }) };
    const odd = { rpc: vi.fn().mockResolvedValue({ data: 'weird', error: null }) };
    expect(await registerParent(failing as never, input)).toBe('error');
    expect(await registerParent(odd as never, input)).toBe('error');
  });
});

describe('emailSignupEnabled', () => {
  it('is off unless explicitly true', () => {
    expect(emailSignupEnabled({})).toBe(false);
    expect(emailSignupEnabled({ VITE_EMAIL_SIGNUP_ENABLED: 'true' })).toBe(true);
  });
  it('Microsoft sign-in is off unless explicitly true', () => {
    expect(microsoftSigninEnabled({})).toBe(false);
    expect(microsoftSigninEnabled({ VITE_MICROSOFT_SIGNIN_ENABLED: 'true' })).toBe(true);
  });
});
