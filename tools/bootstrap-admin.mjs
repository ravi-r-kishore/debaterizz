#!/usr/bin/env node
// First-admin bootstrap (T-026a, OPERATOR-CONSOLE O-01). Run ONCE, by an adult, on their own computer.
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node tools/bootstrap-admin.mjs
//
// It asks for two admin emails (not the adults' parent accounts, for example name+admin@...),
// creates the Operator then the Deputy, prints 10 recovery codes for each (print them, seal them,
// give each envelope to the OTHER adult: HUMAN-TODO H-18), and refuses to run if an Operator exists.
// Each person then opens the invite email, sets a password and must enrol an authenticator app
// before any admin screen opens (the database requires aal2). The service key is read from the
// environment only and is never written anywhere. The build agent never runs this tool.

import { createInterface } from 'node:readline/promises';
import { createClient } from '@supabase/supabase-js';
import { bootstrapAdmins } from './bootstrap-admin-lib.mjs';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your shell first (not in a file in the repo).');
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const fail = (what, error) => { throw new Error(`${what}: ${error.message}`); };

const client = {
  async operatorExists() {
    const a = await sb.from('staff_seats').select('profile_id', { head: true, count: 'exact' });
    if (a.error) fail('Could not check the seats', a.error);
    const b = await sb.from('profiles').select('id', { head: true, count: 'exact' }).eq('role', 'operator');
    if (b.error) fail('Could not check the profiles', b.error);
    return (a.count ?? 0) > 0 || (b.count ?? 0) > 0;
  },
  async createAdminUser(email, displayName) {
    const { data, error } = await sb.auth.admin.inviteUserByEmail(
      email,
      process.env.SITE_URL ? { redirectTo: `${process.env.SITE_URL.replace(/\/$/, '')}/set-password` } : undefined,
    );
    if (error) fail(`Could not invite ${displayName}`, error);
    const id = data.user.id;
    const p = await sb.from('profiles').insert({ id, role: 'operator', status: 'active', display_name: displayName });
    if (p.error) fail(`Could not create the ${displayName} profile`, p.error);
    return id;
  },
  async claimSeat(id, seat) {
    const { error } = await sb.rpc('bootstrap_admin', { p_profile: id, p_seat: seat });
    if (error) fail('Could not give the seat', error);
  },
  async storeRecoveryCodes(id, hashes) {
    const { error } = await sb.rpc('store_recovery_codes', { p_profile: id, p_hashes: hashes });
    if (error) fail('Could not store recovery codes', error);
  },
};

const rl = createInterface({ input: process.stdin, output: process.stdout });
try {
  const operatorEmail = await rl.question('Operator admin email: ');
  const deputyEmail = await rl.question('Deputy admin email: ');
  const result = await bootstrapAdmins(client, { operatorEmail, deputyEmail });
  for (const seat of ['operator', 'deputy']) {
    console.log(`\n${seat.toUpperCase()} (${result[seat].email}) recovery codes. Shown once. Print and seal:`);
    result[seat].codes.forEach((c, i) => console.log(`  ${String(i + 1).padStart(2)}. ${c}`));
  }
  console.log('\nDone. Each adult opens the invite email, sets a password and enrols an authenticator app.');
} catch (e) {
  console.error(`\nStopped: ${e.message}`);
  process.exitCode = 1;
} finally {
  rl.close();
}
