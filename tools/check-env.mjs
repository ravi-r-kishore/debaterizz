#!/usr/bin/env node
// Checks that this computer is ready to build DebateRizz.
// Run from the 04-App folder:  node tools/check-env.mjs
// It only reads versions and settings. It changes nothing and sends nothing.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { platform } from 'node:os';

const isWin = platform() === 'win32';
let failures = 0;
let warnings = 0;

function run(cmd, args = [], timeout = 15000) {
  try {
    const r = spawnSync(cmd, args, { encoding: 'utf8', timeout, shell: isWin });
    if (r.error || r.status === null) return { ok: false, out: '' };
    return { ok: r.status === 0, out: `${r.stdout || ''}${r.stderr || ''}`.trim() };
  } catch {
    return { ok: false, out: '' };
  }
}

function line(state, name, detail = '') {
  const tag = { ok: '[ OK ]', warn: '[WARN]', fail: '[FAIL]' }[state];
  console.log(`${tag} ${name}${detail ? ' - ' + detail : ''}`);
  if (state === 'fail') failures++;
  if (state === 'warn') warnings++;
}

function major(text) {
  const m = String(text).match(/(\d+)\.(\d+)/);
  return m ? Number(m[1]) : NaN;
}

console.log('DebateRizz build check\n');

// Node
const node = process.versions.node;
if (Number(node.split('.')[0]) >= 22) line('ok', 'Node', node);
else if (Number(node.split('.')[0]) >= 20) line('warn', 'Node', `${node} (works, but 22 LTS is the plan)`);
else line('fail', 'Node', `${node} is too old. Install Node 22 LTS from nodejs.org`);

// npm
const npm = run('npm', ['--version']);
if (npm.ok) line('ok', 'npm', npm.out.split('\n')[0]);
else line('fail', 'npm', 'not found. It comes with Node');

// git
const git = run('git', ['--version']);
if (git.ok) {
  line('ok', 'git', git.out);
  const name = run('git', ['config', 'user.name']);
  const email = run('git', ['config', 'user.email']);
  if (!name.out || !email.out) {
    line('fail', 'git identity', 'set it: git config --global user.name "Your name" and user.email "you@example.com"');
  } else line('ok', 'git identity', 'name and email are set');
} else line('fail', 'git', 'not found. Install Git from git-scm.com');

// repository state
const inRepo = run('git', ['rev-parse', '--is-inside-work-tree']);
if (!inRepo.ok) line('fail', 'git repository', 'this folder is not a repository yet: run git init, then git add -A and git commit -m "start"');
else {
  const head = run('git', ['rev-parse', '--verify', 'HEAD']);
  if (!head.ok) line('fail', 'first commit', 'no commit yet: git add -A and git commit -m "start"');
  else line('ok', 'git repository', 'has a commit');
  const remote = run('git', ['remote']);
  if (remote.out) line('warn', 'git remote', `a remote exists (${remote.out.split('\n').join(', ')}). The build never pushes, but check it is the right repo`);
}

// Claude Code
const claude = run(process.env.AUTOBUILD_CLAUDE_BIN || 'claude', ['--version']);
if (claude.ok) line('ok', 'Claude Code', claude.out.split('\n')[0]);
else line('fail', 'Claude Code', 'not found. Install it from code.claude.com, then run: claude, and sign in with your Claude plan');

if (process.env.ANTHROPIC_API_KEY) {
  line('warn', 'ANTHROPIC_API_KEY', 'is set. The build would bill per use instead of using your plan, and there is no limit reset to wait for. Remove it');
} else line('ok', 'ANTHROPIC_API_KEY', 'not set (the plan is used)');

// Docker (needed for the local database)
const dockerV = run('docker', ['--version']);
if (!dockerV.ok) {
  line('fail', 'Docker', 'not found. Install Docker Desktop. It runs the local database (HUMAN-TODO H-4)');
} else {
  const info = run('docker', ['info'], 25000);
  if (info.ok) line('ok', 'Docker', `${dockerV.out}, running`);
  else line('fail', 'Docker', 'installed but not running. Open Docker Desktop and wait until it says "running"');
}

// Optional tools
const deno = run('deno', ['--version']);
if (deno.ok) line('ok', 'Deno (optional)', deno.out.split('\n')[0]);
else line('warn', 'Deno (optional)', 'not installed. Only needed to test Edge Functions outside Docker. The build installs the Supabase CLI through npm, so nothing to do now');

// Network to the npm registry
const ping = run('npm', ['ping', '--silent'], 20000);
if (ping.ok) line('ok', 'npm registry', 'reachable');
else line('warn', 'npm registry', 'could not reach it. Check the internet connection and any proxy or VPN');

// Files the build needs
for (const f of ['CLAUDE.md', 'PROGRESS.md', 'HUMAN-TODO.md', 'docs/PRD.md', 'docs/BUILD-PLAN.md', 'docs/COUNCIL-CONSOLE.md', 'docs/OPERATOR-CONSOLE.md', 'tools/autobuild.mjs', 'tools/autobuild-settings.json']) {
  if (existsSync(f)) line('ok', f);
  else line('fail', f, 'missing. Run this from the 04-App folder');
}

// Plan sanity
if (existsSync('PROGRESS.md')) {
  const t = readFileSync('PROGRESS.md', 'utf8');
  const open = (t.match(/^- \[ \] T-/gm) || []).length;
  const done = (t.match(/^- \[x\] T-/gm) || []).length;
  const blocked = (t.match(/^- \[!\] T-/gm) || []).length;
  line('ok', 'PROGRESS.md', `${open} open, ${done} done, ${blocked} blocked`);
}

// .env must not be committed
if (existsSync('.gitignore')) {
  const g = readFileSync('.gitignore', 'utf8');
  if (/^\.env$/m.test(g) || /^\.env\*/m.test(g) || g.includes('.env.local')) line('ok', '.gitignore', 'keeps .env files out of git');
  else line('fail', '.gitignore', 'does not exclude .env files');
}

console.log('\nBy hand (this script cannot check them):');
console.log(' - Claude Code is signed in: run "claude" once and send a short message.');
console.log(' - The computer will not sleep: plugged in, sleep set to Never, lid open.');
console.log(' - Your plan has usage left, and other people on the account are not using it heavily.');

console.log(`\n${failures} to fix, ${warnings} warnings.`);
if (failures) console.log('Fix the [FAIL] lines, then run this again.');
else console.log('Ready. Start with: node tools/autobuild.mjs --once');
process.exit(failures ? 1 : 0);
