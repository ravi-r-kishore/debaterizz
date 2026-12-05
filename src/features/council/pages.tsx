// Pages for the council area (/council, /council/start, handbook, practice, decisions), and CouncilGate,
// which shows the area read-only until onboarding is done.
import { useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorState } from '../shell/States';
import { loadAccess, loadPractice, markStep, type OnboardingStep } from './access';
import { councilStrings } from './strings';
import { DecisionsView, TodayView } from './TodayView';
import { loadDecisions, loadToday, setAway } from './today';
import { CouncilGateView, HandbookView, PracticeView, StartView } from './CouncilViews';

export function useCouncilAccess() {
  return useQuery({ queryKey: ['council-access'], queryFn: loadAccess, retry: false });
}

export function CouncilGate({ children }: { children: (canAct: boolean) => ReactNode }) {
  const q = useCouncilAccess();
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (!q.data) return <h1>{councilStrings.stripCouncil}</h1>;
  return <CouncilGateView access={q.data}>{children(q.data.canAct)}</CouncilGateView>;
}

function useStep() {
  const client = useQueryClient();
  const [error, setError] = useState(false);
  const run = async (step: OnboardingStep) => {
    try {
      await markStep(step);
      setError(false);
    } catch {
      setError(true);
    }
    await client.invalidateQueries({ queryKey: ['council-access'] });
  };
  return { run, error };
}

export function CouncilStartPage() {
  const { run, error } = useStep();
  return (
    <CouncilGate>
      {() => <StartPageBody run={run} error={error} />}
    </CouncilGate>
  );
}

function StartPageBody({ run, error }: { run: (s: OnboardingStep) => Promise<void>; error: boolean }) {
  const q = useCouncilAccess();
  if (!q.data) return null;
  return <StartView access={q.data} onStep={run} error={error} />;
}

export function CouncilHandbookPage() {
  const { run } = useStep();
  const q = useCouncilAccess();
  return (
    <CouncilGate>{() => <HandbookView done={q.data?.steps.handbook === true} onRead={() => run('handbook')} />}</CouncilGate>
  );
}

export function CouncilPracticePage() {
  const { run } = useStep();
  const access = useCouncilAccess();
  const items = useQuery({ queryKey: ['council-practice'], queryFn: loadPractice, retry: false });
  return (
    <CouncilGate>
      {() =>
        items.isError ? (
          <ErrorState onRetry={() => void items.refetch()} />
        ) : (
          <PracticeView items={items.data ?? []} finished={access.data?.steps.quiz === true} onFinish={() => run('quiz')} />
        )
      }
    </CouncilGate>
  );
}

export function CouncilTodayPage() {
  const client = useQueryClient();
  const [error, setError] = useState(false);
  const q = useQuery({ queryKey: ['council-today'], queryFn: loadToday, retry: false });
  const onAway = async (until: string | null) => {
    try {
      await setAway(until);
      setError(false);
    } catch {
      setError(true);
    }
    await client.invalidateQueries({ queryKey: ['council-today'] });
  };
  return (
    <CouncilGate>
      {() =>
        q.isError ? (
          <ErrorState onRetry={() => void q.refetch()} />
        ) : q.data ? (
          <TodayView data={q.data} onAway={onAway} error={error} />
        ) : null
      }
    </CouncilGate>
  );
}

export function CouncilDecisionsPage() {
  const q = useQuery({ queryKey: ['council-decisions'], queryFn: loadDecisions, retry: false });
  return (
    <CouncilGate>
      {() => (q.isError ? <ErrorState onRetry={() => void q.refetch()} /> : <DecisionsView items={q.data ?? []} />)}
    </CouncilGate>
  );
}
