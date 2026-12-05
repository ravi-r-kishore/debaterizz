// Page: /operator/requests.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import {
  accessExport,
  acknowledge,
  closeRequest,
  correctSchool,
  listRequests,
  openRequest,
  startErasure,
  withdrawConsent,
} from './api';
import { DataRequests } from './DataRequests';

function download(id: number, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `request-${id}-export.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function DataRequestsPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['data-requests'], queryFn: () => listRequests(getSupabase()) });
  const c = () => getSupabase();
  // Refresh the list after any change, whether or not it worked.
  const then = async (p: Promise<boolean>) => {
    const ok = await p;
    await qc.invalidateQueries({ queryKey: ['data-requests'] });
    return ok;
  };
  return (
    <DataRequests
      rows={q.data ?? []}
      onOpen={(a) => then(openRequest(c(), a))}
      onAcknowledge={(id) => then(acknowledge(c(), id))}
      onClose={(id, o, n) => then(closeRequest(c(), id, o, n))}
      onWithdraw={(id) => then(withdrawConsent(c(), id))}
      onErase={(id) => then(startErasure(c(), id))}
      onCorrect={(id, school, reason) => then(correctSchool(c(), id, school, reason))}
      onExport={async (id) => {
        const data = await accessExport(c(), id);
        if (data === null) return false;
        download(id, data);
        return true;
      }}
    />
  );
}
