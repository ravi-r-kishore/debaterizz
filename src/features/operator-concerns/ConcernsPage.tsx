// Page: /operator/concerns.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import {
  addEntry,
  closeIncident,
  getIncident,
  isMaintenanceOn,
  listContacts,
  listEscalations,
  maintenanceSet,
  setContact,
  setLevel,
} from './api';
import { Concerns } from './Concerns';

export function ConcernsPage() {
  const qc = useQueryClient();
  const c = () => getSupabase();
  const esc = useQuery({ queryKey: ['escalations'], queryFn: () => listEscalations(c()) });
  const contacts = useQuery({ queryKey: ['contact-sheet'], queryFn: () => listContacts(c()) });
  const maint = useQuery({ queryKey: ['maintenance-on'], queryFn: () => isMaintenanceOn(c()) });
  const then = async (p: Promise<boolean>, key: string) => {
    const ok = await p;
    await qc.invalidateQueries({ queryKey: [key] });
    return ok;
  };
  return (
    <Concerns
      escalations={esc.data ?? []}
      contacts={contacts.data ?? []}
      maintenanceOn={maint.data ?? false}
      onOpen={(_source, id) => getIncident(c(), Number(id))}
      onEntry={(id, kind, note) => addEntry(c(), id, kind, note)}
      onLevel={(id, level) => then(setLevel(c(), id, level), 'escalations')}
      onClose={(id, outcome, review) => then(closeIncident(c(), id, outcome, review), 'escalations')}
      onContact={(kind, label, value) => then(setContact(c(), kind, label, value), 'contact-sheet')}
      onMaintenance={(on, reason) => then(maintenanceSet(c(), on, reason), 'maintenance-on')}
    />
  );
}
