// Page: /operator/settings.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { listFilters, listSettings, removeFilter, saveSetting } from './api';
import { OperatorSettings } from './OperatorSettings';

export function OperatorSettingsPage() {
  const qc = useQueryClient();
  const c = () => getSupabase();
  const settings = useQuery({ queryKey: ['op-settings'], queryFn: () => listSettings(c()) });
  const filters = useQuery({ queryKey: ['op-filters'], queryFn: () => listFilters(c()) });
  const then = async (p: Promise<boolean>) => {
    const ok = await p;
    await qc.invalidateQueries({ queryKey: ['op-settings'] });
    await qc.invalidateQueries({ queryKey: ['op-filters'] });
    return ok;
  };
  return (
    <OperatorSettings
      settings={settings.data ?? []}
      filters={filters.data ?? []}
      onSave={(k, v, r) => then(saveSetting(c(), k, v, r))}
      onRemoveFilter={(kind, v, r) => then(removeFilter(c(), kind, v, r))}
    />
  );
}
