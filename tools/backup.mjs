// Encrypted backup and restore. A person runs this; it never runs from the app.
//   node tools/backup.mjs backup  <out-dir>
//   node tools/backup.mjs restore <file.sql.enc>
// Environment (never commit these):
//   BACKUP_PASSPHRASE   16+ characters, kept in the password manager (H-9)
//   DATABASE_URL        connection string. Backup reads it. Restore must point at a
//                       FRESH database, never the live one.
// Needs pg_dump and psql on the PATH.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { backupName, decryptBackup, encryptBackup } from './backup-lib.mjs';

function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Set ${name} first`);
  return v;
}

function run(cmd, args, input) {
  const r = spawnSync(cmd, args, { input, maxBuffer: 1024 * 1024 * 1024 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} failed: ${String(r.stderr).slice(0, 300)}`);
  return r.stdout;
}

export function backup(outDir) {
  const url = need('DATABASE_URL');
  const pass = need('BACKUP_PASSPHRASE');
  const sql = run('pg_dump', ['--no-owner', '--no-privileges', '--schema=public', '--schema=auth', url]);
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, backupName());
  writeFileSync(file, encryptBackup(sql, pass));
  return file;
}

export function restore(file) {
  const url = need('DATABASE_URL');
  const pass = need('BACKUP_PASSPHRASE');
  const sql = decryptBackup(readFileSync(file), pass);
  run('psql', ['--set=ON_ERROR_STOP=1', '--quiet', url], sql);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, arg] = process.argv.slice(2);
  try {
    if (mode === 'backup' && arg) console.log(`Wrote ${backup(arg)}`);
    else if (mode === 'restore' && arg) {
      restore(arg);
      console.log('Restored');
    } else console.log('Usage: node tools/backup.mjs backup <dir> | restore <file>');
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
