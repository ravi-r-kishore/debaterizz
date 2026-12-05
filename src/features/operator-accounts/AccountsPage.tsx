// Page: /operator/accounts.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import {
  accountPage,
  accountSearch,
  addAppealNote,
  cancelAction,
  confirmAction,
  listPendingActions,
  lockAccount,
  requestAction,
  unlockAccount,
} from './api';
import { Accounts } from './Accounts';

export function AccountsPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['staff-pending'], queryFn: () => listPendingActions(getSupabase()) });
  const c = () => getSupabase();
  // Refresh the waiting list after any change, whether or not it worked.
  const then = async (p: Promise<boolean>) => {
    const ok = await p;
    await qc.invalidateQueries({ queryKey: ['staff-pending'] });
    return ok;
  };
  return (
    <Accounts
      pending={q.data ?? []}
      onSearch={(query, reason) => accountSearch(c(), query, reason)}
      onOpenPage={(id, reason) => accountPage(c(), id, reason)}
      onLock={(id, reason, until) => then(lockAccount(c(), id, reason, until))}
      onUnlock={(id, reason) => then(unlockAccount(c(), id, reason))}
      onRequest={(a) => then(requestAction(c(), a))}
      onAppeal={(id, note) => addAppealNote(c(), id, note)}
      onConfirm={(id) => then(confirmAction(c(), id))}
      onCancel={(id) => then(cancelAction(c(), id))}
    />
  );
}
