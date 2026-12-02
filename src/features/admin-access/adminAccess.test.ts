import { describe, expect, it } from 'vitest';
import { adminRouteDecision } from './adminAccess';

describe('adminRouteDecision', () => {
  it('blocks a council member without the authenticator app', () => {
    expect(adminRouteDecision('council', 'aal1')).toBe('enrol_authenticator');
    expect(adminRouteDecision('council', undefined)).toBe('enrol_authenticator');
    expect(adminRouteDecision('council', null)).toBe('enrol_authenticator');
  });
  it('lets council and operator in with aal2', () => {
    expect(adminRouteDecision('council', 'aal2')).toBe('allow');
    expect(adminRouteDecision('operator', 'aal2')).toBe('allow');
  });
  it('keeps operator-only routes from council', () => {
    expect(adminRouteDecision('council', 'aal2', 'operator')).toBe('forbidden');
    expect(adminRouteDecision('operator', 'aal2', 'operator')).toBe('allow');
    expect(adminRouteDecision('operator', 'aal1', 'operator')).toBe('enrol_authenticator');
  });
  it('refuses everyone else, even with aal2', () => {
    for (const role of ['student', 'parent', 'mentor']) {
      expect(adminRouteDecision(role, 'aal2')).toBe('forbidden');
    }
    expect(adminRouteDecision(null, 'aal2')).toBe('sign_in');
  });
});
