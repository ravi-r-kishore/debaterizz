// Logic for tools/bootstrap-admin.mjs (T-026a, OPERATOR-CONSOLE O-01 to O-05).
// Kept separate from the command so it can be tested with a fake client. No network here.
import { createHash, randomBytes } from 'node:crypto';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alike characters

/** 10 one-time codes like "abcd-efgh-jkmn-pqrs" (about 80 bits each). */
export function makeRecoveryCodes(count = 10) {
  const codes = new Set();
  while (codes.size < count) {
    const bytes = randomBytes(16);
    let raw = '';
    for (let i = 0; i < 16; i++) raw += ALPHABET[bytes[i] % ALPHABET.length];
    codes.add(raw.match(/.{4}/g).join('-'));
  }
  return [...codes];
}

export function hashCode(code) {
  return createHash('sha256').update(code.replace(/-/g, '').toLowerCase()).digest('hex');
}

/**
 * client: { operatorExists(), createAdminUser(email, displayName) -> id, claimSeat(id, seat),
 *           storeRecoveryCodes(id, hashes) }
 * Refuses to run if an Operator already exists. Creates the Operator, then the Deputy.
 * Returns the plain recovery codes once, for printing. They are never stored in plain text.
 */
export async function bootstrapAdmins(client, { operatorEmail, deputyEmail }) {
  const op = String(operatorEmail ?? '').trim().toLowerCase();
  const dep = String(deputyEmail ?? '').trim().toLowerCase();
  if (!EMAIL.test(op) || !EMAIL.test(dep)) throw new Error('Both admin emails must be valid email addresses.');
  if (op === dep) throw new Error('The Operator and the Deputy need different emails.');
  if (await client.operatorExists()) {
    throw new Error('An Operator already exists. This tool only runs once. Use the console to hand over (O-05).');
  }
  const result = {};
  for (const [seat, email, name] of [['operator', op, 'Operator'], ['deputy', dep, 'Deputy']]) {
    const id = await client.createAdminUser(email, name);
    await client.claimSeat(id, seat);
    const codes = makeRecoveryCodes();
    await client.storeRecoveryCodes(id, codes.map(hashCode));
    result[seat] = { id, email, codes };
  }
  return result;
}
