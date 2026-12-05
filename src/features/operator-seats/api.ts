// Data side of admin seats.
import type { SupabaseClient } from '@supabase/supabase-js';

export type SeatName = 'operator' | 'deputy';
export interface SeatRow {
  profile_id: string;
  display_name: string;
  seat: SeatName | null;
  is_me: boolean;
}

/** Every one of these is a server function that checks the admin seat and the authenticator level. */
export async function listSeats(c: SupabaseClient): Promise<SeatRow[]> {
  const { data, error } = await c.rpc('admin_seats_list');
  return !error && Array.isArray(data) ? (data as SeatRow[]) : [];
}
export async function addSeat(c: SupabaseClient, profile: string, seat: SeatName): Promise<boolean> {
  const { error } = await c.rpc('add_admin_seat', { p_profile: profile, p_seat: seat });
  return !error;
}
export async function removeSeat(c: SupabaseClient, profile: string): Promise<boolean> {
  const { error } = await c.rpc('remove_admin_seat', { p_profile: profile });
  return !error;
}
export async function needsDeputy(c: SupabaseClient): Promise<boolean> {
  const { data, error } = await c.rpc('admin_needs_deputy');
  return !error && data === true;
}
