// Council-only routes. Kept in one file so App.tsx can load it lazily, together with the council gate.
import { CouncilGate } from '../features/council/pages';
import { InsightsPage } from '../features/insights/InsightsView';
import { QueuePage } from '../features/review/QueuePage';

export function GatedQueuePage() {
  return <CouncilGate>{(canAct) => <QueuePage readOnly={!canAct} />}</CouncilGate>;
}

export function GatedInsightsPage() {
  return <CouncilGate>{() => <InsightsPage />}</CouncilGate>;
}
