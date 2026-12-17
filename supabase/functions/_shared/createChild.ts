// T-022: logic for the create-child function. Kept free of Deno and Supabase imports so the same
// file runs under Deno (the function) and Node (the unit tests). All outside calls go through `deps`.

export const CHILD_EMAIL_DOMAIN = 'children.debaterizz.invalid'; // .invalid never resolves: no mail can ever be sent
export const MAX_CHILDREN_PER_PARENT = 6; // a setting default; change here until a settings table exists

export type CreateChildInput = {
  displayName: string;
  grade: number;
  school: string;
  username: string;
  password: string;
};

export type CreateChildDeps = {
  /** Verified id from the caller's JWT. Never taken from the request body. */
  callerId: string | null;
  /** Parent registered (role parent and declaration stored), and how many children they have. */
  getParent(id: string): Promise<{ isRegisteredParent: boolean; childCount: number } | null>;
  createAuthUser(email: string, password: string): Promise<{ id: string } | 'exists' | 'error'>;
  deleteAuthUser(id: string): Promise<void>;
  insertChild(row: {
    id: string;
    displayName: string;
    grade: number;
    band: 'junior' | 'senior';
    school: string | null;
    parentId: string;
  }): Promise<boolean>;
};

export type CreateChildResult =
  | { status: 201; childId: string }
  | { status: 400 | 401 | 403 | 409 | 500; error: string };

export function childEmail(username: string): string {
  return `${username}@${CHILD_EMAIL_DOMAIN}`;
}

/** Grades 5 to 8 are junior, 9 to 12 are senior (Grade 5 added 2026-12-17). */
export function bandForGrade(grade: number): 'junior' | 'senior' {
  return grade <= 8 ? 'junior' : 'senior';
}

export function parseInput(raw: unknown): CreateChildInput | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const displayName = typeof r.displayName === 'string' ? r.displayName.trim() : '';
  const school = typeof r.school === 'string' ? r.school.trim() : '';
  const username = typeof r.username === 'string' ? r.username.trim().toLowerCase() : '';
  const password = typeof r.password === 'string' ? r.password : '';
  const grade = r.grade;
  if (displayName.length < 1 || displayName.length > 40) return null;
  if (school.length > 80) return null;
  if (typeof grade !== 'number' || !Number.isInteger(grade) || grade < 5 || grade > 12) return null;
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return null;
  if (password.length < 8 || password.length > 72) return null;
  return { displayName, grade, school, username, password };
}

export async function createChild(deps: CreateChildDeps, raw: unknown): Promise<CreateChildResult> {
  if (!deps.callerId) return { status: 401, error: 'Please sign in.' };
  const parent = await deps.getParent(deps.callerId);
  if (!parent || !parent.isRegisteredParent) {
    return { status: 403, error: 'Only a registered parent or guardian can add a child.' };
  }
  const input = parseInput(raw);
  if (!input) return { status: 400, error: 'Please check the details and try again.' };
  if (parent.childCount >= MAX_CHILDREN_PER_PARENT) {
    return { status: 403, error: 'You have reached the limit for children on one account.' };
  }
  const created = await deps.createAuthUser(childEmail(input.username), input.password);
  if (created === 'exists') return { status: 409, error: 'That username is taken. Try another.' };
  if (created === 'error') return { status: 500, error: 'Something went wrong. Please try again.' };
  const ok = await deps.insertChild({
    id: created.id,
    displayName: input.displayName,
    grade: input.grade,
    band: bandForGrade(input.grade),
    school: input.school === '' ? null : input.school,
    parentId: deps.callerId,
  });
  if (!ok) {
    await deps.deleteAuthUser(created.id);
    return { status: 500, error: 'Something went wrong. Please try again.' };
  }
  return { status: 201, childId: created.id };
}
