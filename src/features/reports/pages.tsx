import { CouncilGate } from '../council/pages';
import { ReportsInbox } from './ReportsInbox';

/** /council/reports: the gate decides who may look; only those who can act may add notes. */
export function CouncilReportsPage() {
  return <CouncilGate>{(canAct) => <ReportsInbox canAct={canAct} />}</CouncilGate>;
}

/** /operator/reports: behind the admin guard (authenticator app); the server checks the Operator role. */
export function OperatorReportsPage() {
  return <ReportsInbox canAct showReporter />;
}
