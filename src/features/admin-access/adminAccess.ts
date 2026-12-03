// T-026: who may open admin routes. The database enforces the same rule (is_admin_mfa and
// is_operator_mfa check aal2); this guard only decides what the browser shows.
export type AssuranceLevel = 'aal1' | 'aal2' | null | undefined;
export type AdminDecision = 'allow' | 'sign_in' | 'enrol_authenticator' | 'forbidden';

/** Council and operator accounts need the authenticator app. Operator-only routes need the operator role. */
export function adminRouteDecision(
  role: string | null | undefined,
  aal: AssuranceLevel,
  need: 'council' | 'operator' = 'council',
): AdminDecision {
  if (!role) return 'sign_in';
  const allowed =
    need === 'operator' ? role === 'operator' : role === 'council' || role === 'operator';
  if (!allowed) return 'forbidden';
  return aal === 'aal2' ? 'allow' : 'enrol_authenticator';
}
