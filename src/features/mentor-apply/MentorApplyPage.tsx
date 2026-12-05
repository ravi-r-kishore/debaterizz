// Page: /mentor/apply.
import { getSupabase } from '../../lib/supabase';
import { applyMentor } from './api';
import { MentorApply } from './MentorApply';

export function MentorApplyPage() {
  return <MentorApply onApply={(n, i) => applyMentor(getSupabase(), n, i)} />;
}
