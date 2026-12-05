// Whether this council member may view or act: authenticator app done, and the four first-login steps
// (conduct, handbook, quiz, pledge). Read from the council_access server function.
import { getSupabase } from '../../lib/supabase';

export type OnboardingStep = 'conduct' | 'handbook' | 'quiz' | 'pledge';
export const STEPS: OnboardingStep[] = ['conduct', 'handbook', 'quiz', 'pledge'];

export interface CouncilAccess {
  isCouncil: boolean;
  mfa: boolean;
  area: boolean;
  canAct: boolean;
  steps: Record<OnboardingStep, boolean>;
}

const none: CouncilAccess = {
  isCouncil: false,
  mfa: false,
  area: false,
  canAct: false,
  steps: { conduct: false, handbook: false, quiz: false, pledge: false },
};

// The server decides. This only shapes the answer; a wrong or missing field means "no".
export function parseAccess(raw: unknown): CouncilAccess {
  if (!raw || typeof raw !== 'object') return none;
  const r = raw as Record<string, unknown>;
  const s = (r.steps ?? {}) as Record<string, unknown>;
  return {
    isCouncil: r.is_council === true,
    mfa: r.mfa === true,
    area: r.area === true,
    canAct: r.can_act === true,
    steps: {
      conduct: s.conduct === true,
      handbook: s.handbook === true,
      quiz: s.quiz === true,
      pledge: s.pledge === true,
    },
  };
}

export type GateState = 'open' | 'needs_authenticator' | 'closed';
// Council members without the authenticator app see a prompt; everyone else sees nothing.
export function gateState(a: CouncilAccess): GateState {
  if (a.area) return 'open';
  if (a.isCouncil && !a.mfa) return 'needs_authenticator';
  return 'closed';
}

export function stepsDone(a: CouncilAccess): number {
  return STEPS.filter((s) => a.steps[s]).length;
}

export async function loadAccess(): Promise<CouncilAccess> {
  const { data, error } = await getSupabase().rpc('council_access');
  if (error) throw error;
  return parseAccess(data);
}

export async function markStep(step: OnboardingStep): Promise<void> {
  const { error } = await getSupabase().rpc('council_onboarding_step', { p_step: step });
  if (error) throw error;
}

export type PracticeDecision = 'approve' | 'request_changes' | 'reject' | 'escalate';
export interface PracticeItem {
  id: string;
  kind: string;
  type: string;
  title: string;
  body: string;
  expected: PracticeDecision;
  explanation: string;
}

export async function loadPractice(): Promise<PracticeItem[]> {
  const { data, error } = await getSupabase().rpc('list_practice_items');
  if (error) throw error;
  return ((data ?? []) as Record<string, string>[]).map((r) => ({
    id: r.id!,
    kind: r.kind!,
    type: r.item_type!,
    title: r.title!,
    body: r.body!,
    expected: r.expected as PracticeDecision,
    explanation: r.explanation!,
  }));
}
