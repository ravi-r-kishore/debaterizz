#!/usr/bin/env node
/**
 * autobuild.mjs: keeps Claude Code building DebateRizz, task by task, and
 * carries on by itself after a usage limit resets.
 *
 * How it works
 *   1. Reads PROGRESS.md. If no open "- [ ]" task is left, it stops.
 *   2. Runs `claude -p` (non-interactive) with a short prompt. Claude Code reads
 *      CLAUDE.md and PROGRESS.md itself, does up to 3 tasks, commits, and exits.
 *   3. If the output says a usage limit was hit, it reads the reset time
 *      ("resets 3:45pm", optionally with a time zone or a date), sleeps until
 *      then (plus a margin) and goes back to step 1.
 *   4. If nothing changed for 3 rounds in a row, or errors repeat, it stops.
 *
 * Needs: Node 20+, Claude Code signed in with your claude.ai plan, git, and the
 * computer awake (the script asks the OS to stay awake; see README).
 *
 * Usage:   node tools/autobuild.mjs [--max-iterations 200] [--once] [--dry-run]
 *          node tools/autobuild.mjs --test-parse "You've hit your session limit · resets 3:45pm"
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/* ---------- time helpers (exported for tests) ---------- */

function tzParts(ms, tz) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const o = {};
  for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, mo: +o.month - 1, d: +o.day, h: +o.hour, mi: +o.minute, s: +o.second };
}

function tzOffsetMs(ms, tz) {
  const p = tzParts(ms, tz);
  return Date.UTC(p.y, p.mo, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}

/** Wall-clock time in a named zone -> UTC milliseconds. */
export function zonedToUtc(y, mo, d, h, mi, tz) {
  const guess = Date.UTC(y, mo, d, h, mi);
  const first = guess - tzOffsetMs(guess, tz);
  return guess - tzOffsetMs(first, tz);
}

function to24(h, ampm) {
  let hh = +h % 12;
  if (/pm/i.test(ampm)) hh += 12;
  return hh;
}

/**
 * Find the reset time in a usage-limit message.
 * Understands: "resets 3:45pm", "resets at 7pm (Asia/Calcutta)", "resets 15:45",
 * and "resets Dec 5, 3pm" / "resets on Dec 5 at 3:45pm" (weekly limits).
 * Returns a Date or null.
 */
export function parseResetTime(text, now = new Date()) {
  const t = String(text);
  // Older format: "Claude AI usage limit reached|1796400000" (Unix seconds)
  const ep = /limit reached\|(\d{10})\b/i.exec(t);
  if (ep) return new Date(+ep[1] * 1000);
  const tzm = /\(([A-Za-z]+(?:\/[A-Za-z_+-]+)+)\)/.exec(t.slice(Math.max(0, t.search(/reset/i))));
  let tz = tzm ? tzm[1] : null;
  if (tz) {
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { tz = null; }
  }

  // Date + optional time: "resets Dec 5, 3pm"
  let m = /resets?\s+(?:on\s+)?([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:,?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm))?/i.exec(t);
  if (m && MONTHS.includes(m[1].slice(0, 3).toLowerCase())) {
    const mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    const d = +m[2];
    const h = m[3] ? to24(m[3], m[5]) : 0;
    const mi = m[4] ? +m[4] : 0;
    return build(now, tz, (nowY) => [nowY, mo, d, h, mi], true);
  }

  // Time only: "resets 3:45pm", "resets at 7pm", "resets 15:45"
  m = /resets?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(t);
  let h, mi;
  if (m) { h = to24(m[1], m[3]); mi = m[2] ? +m[2] : 0; }
  else {
    m = /resets?\s+(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/i.exec(t);
    if (!m) return null;
    h = +m[1]; mi = +m[2];
  }
  return build(now, tz, null, false, h, mi);
}

function build(now, tz, dateFn, hasDate, h, mi) {
  const toMs = (y, mo, d, hh, mm) =>
    tz ? zonedToUtc(y, mo, d, hh, mm, tz) : new Date(y, mo, d, hh, mm).getTime();
  const nowParts = tz
    ? tzParts(now.getTime(), tz)
    : { y: now.getFullYear(), mo: now.getMonth(), d: now.getDate() };
  if (hasDate) {
    const [y, mo, d, hh, mm] = dateFn(nowParts.y);
    let ms = toMs(y, mo, d, hh, mm);
    if (ms < now.getTime() - 3600_000) ms = toMs(y + 1, mo, d, hh, mm);
    return new Date(ms);
  }
  let ms = toMs(nowParts.y, nowParts.mo, nowParts.d, h, mi);
  if (ms <= now.getTime() - 60_000) ms = toMs(nowParts.y, nowParts.mo, nowParts.d + 1, h, mi);
  return new Date(ms);
}

/**
 * True if the text is a usage-limit stop (and not Claude merely writing about rate limits).
 * Only the end of the output counts: a limit hit part-way through a long run still prints its
 * notice last, and the run may then exit with code 0 and a long log.
 */
export function looksLikeLimit(text, exitCode) {
  const t = String(text);
  const tail = t.slice(-1200);
  const re = /(hit your [\w -]{1,30}? limit|usage limit reached|(?:session|weekly|5-hour|\d+-hour) limit (?:reached|hit)|out of extra usage|you['’]ve reached your (?:usage )?limit)/i;
  if (!re.test(tail)) return false;
  return exitCode !== 0 || t.trim().length < 800 || /resets?\b|limit reached\|\d{10}/i.test(tail);
}

/** Sleep until a wall-clock time. Re-checks the clock every minute, so a computer that slept carries on at once when it wakes. */
export async function sleepUntil(targetMs, log = () => {}, tick = 60_000, now = () => Date.now(), pause = (ms) => new Promise((r) => setTimeout(r, ms))) {
  let lastNote = 0;
  while (now() < targetMs) {
    await pause(Math.min(tick, Math.max(1000, targetMs - now())));
    if (now() - lastNote >= 600_000 && now() < targetMs) {
      lastNote = now();
      log(`Waiting for usage reset: ${Math.round((targetMs - now()) / 60000)} min left.`);
    }
  }
}

/* ---------- project helpers ---------- */

export function readProgress(file) {
  const txt = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const count = (re) => (txt.match(re) || []).length;
  return {
    open: count(/^- \[ \] T-/gm),
    done: count(/^- \[x\] T-/gm),
    blocked: count(/^- \[!\] T-/gm),
    hash: crypto.createHash('sha1').update(txt).digest('hex'),
  };
}

export function quoteForWindowsShell(a) {
  const t = String(a);
  return /[\s"&|<>^()]/.test(t) ? `"${t.replace(/"/g, '\\"')}"` : t;
}

function sh(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  return (r.stdout || '').trim();
}

function snapshot(root) {
  const head = sh('git', ['rev-parse', 'HEAD'], root);
  const status = sh('git', ['status', '--porcelain'], root);
  const prog = readProgress(path.join(root, 'PROGRESS.md')).hash;
  return crypto.createHash('sha1').update(head + '|' + status + '|' + prog).digest('hex');
}

const PROMPT = `You are building DebateRizz in this repository. Follow CLAUDE.md exactly, starting with its "Start of every session" steps.
Then complete the next open task(s) from PROGRESS.md: at most 3, one at a time, each committed and ticked before the next.
There is nobody to answer questions. If something needs a person, record it in PROGRESS.md and HUMAN-TODO.md and move on to the next open task.
When you stop, print one final line: AUTOBUILD-STATUS: <number of tasks finished this session> finished | blocked | all-complete`;

/* ---------- main ---------- */

async function main() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = path.resolve(here, '..');
  const args = process.argv.slice(2);
  const flag = (n) => args.includes(n);
  const val = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);

  if (flag('--test-parse')) {
    const d = parseResetTime(val('--test-parse', ''));
    console.log(d ? d.toString() : 'no reset time found');
    return;
  }

  const maxIter = +val('--max-iterations', '200');
  const once = flag('--once');
  const bin = process.env.AUTOBUILD_CLAUDE_BIN || 'claude';
  const isWin = process.platform === 'win32';
  const fallbackWait = +(process.env.AUTOBUILD_FALLBACK_WAIT_SECS || 3600);
  const margin = +(process.env.AUTOBUILD_WAIT_MARGIN_SECS || 120);
  const maxTurns = process.env.AUTOBUILD_MAX_TURNS || '150';
  const settings = path.join(here, 'autobuild-settings.json');
  const logDir = path.join(here, 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, 'autobuild.log');
  const log = (m) => {
    const line = `[${new Date().toISOString()}] ${m}`;
    console.log(line);
    fs.appendFileSync(logFile, line + '\n');
  };

  if (flag('--dry-run')) {
    const st = readProgress(path.join(root, 'PROGRESS.md'));
    console.log(JSON.stringify({ root, bin, settings, status: st, prompt: PROMPT }, null, 2));
    return;
  }

  // one instance only
  const lock = path.join(here, '.autobuild.lock');
  if (fs.existsSync(lock)) {
    const pid = +fs.readFileSync(lock, 'utf8');
    let alive = false;
    try { process.kill(pid, 0); alive = true; } catch { /* stale */ }
    if (alive && pid !== process.pid) { console.error(`Already running (pid ${pid}).`); process.exit(1); }
  }
  fs.writeFileSync(lock, String(process.pid));
  const cleanup = () => { try { fs.unlinkSync(lock); } catch { /* ignore */ } };
  process.on('exit', cleanup);
  process.on('SIGINT', () => { log('Interrupted.'); process.exit(130); });

  // keep the computer awake (best effort)
  try {
    if (process.platform === 'darwin') {
      spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore', detached: true }).unref();
    } else if (isWin) {
      const ps = "Add-Type -Name P -Namespace W -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);'; [W.P]::SetThreadExecutionState([uint32]2147483649) | Out-Null; while($true){Start-Sleep 60}";
      const k = spawn('powershell', ['-NoProfile', '-Command', ps], { stdio: 'ignore' });
      k.unref();
      process.on('exit', () => { try { k.kill(); } catch { /* ignore */ } });
    }
  } catch (e) { log(`Could not keep the computer awake automatically: ${e.message}`); }

  if (process.env.ANTHROPIC_API_KEY) {
    log('WARNING: ANTHROPIC_API_KEY is set. Claude Code will bill per use and there is no usage reset to wait for. Unset it to use your plan.');
  }

  let stalled = 0;
  let failures = 0;

  for (let it = 1; it <= maxIter; it++) {
    const st = readProgress(path.join(root, 'PROGRESS.md'));
    log(`Round ${it}: ${st.open} open, ${st.done} done, ${st.blocked} blocked`);
    if (st.open === 0) {
      log(st.blocked ? 'No open tasks left. Only blocked tasks remain (see PROGRESS.md and HUMAN-TODO.md).' : 'All tasks complete.');
      return;
    }

    const before = snapshot(root);
    // Relative path: the project folder may contain spaces (for example "Debate portal"), which a Windows shell would split.
    const cargs = ['-p', '--settings', path.relative(root, settings) || settings, '--max-turns', maxTurns];
    if (process.env.AUTOBUILD_MODEL) cargs.push('--model', process.env.AUTOBUILD_MODEL);
    const out = await new Promise((resolve) => {
      const child = isWin
        ? spawn([bin, ...cargs].map(quoteForWindowsShell).join(' '), { cwd: root, shell: true, stdio: ['pipe', 'pipe', 'pipe'] })
        : spawn(bin, cargs, { cwd: root, stdio: ['pipe', 'pipe', 'pipe'] });
      let text = '';
      child.stdout.on('data', (d) => { text += d; fs.appendFileSync(path.join(logDir, 'claude-output.log'), d); });
      child.stderr.on('data', (d) => { text += d; fs.appendFileSync(path.join(logDir, 'claude-output.log'), d); });
      child.on('error', (e) => resolve({ code: 127, text: String(e.message) }));
      child.on('close', (code) => resolve({ code: code ?? 1, text }));
      child.stdin.on('error', () => {});
      child.stdin.end(PROMPT);
    });

    const tail = out.text.trim().split('\n').slice(-3).join(' | ').slice(0, 300);
    log(`Claude exited with code ${out.code}. Last lines: ${tail}`);

    if (looksLikeLimit(out.text, out.code)) {
      const reset = parseResetTime(out.text);
      let waitSecs = reset ? Math.round((reset.getTime() - Date.now()) / 1000) + margin : fallbackWait;
      if (!reset || waitSecs < 30 || waitSecs > 8 * 24 * 3600) waitSecs = fallbackWait;
      log(`Usage limit reached. ${reset ? 'Reset time ' + reset.toString() : 'No reset time found, using fallback'}. Sleeping ${Math.round(waitSecs / 60)} min.`);
      await sleepUntil(Date.now() + waitSecs * 1000, log);
      failures = 0; stalled = 0;
      continue;
    }

    if (out.code !== 0 && /\blimit\b/i.test(out.text.slice(-1200)) && /resets?\b/i.test(out.text.slice(-1200))) {
      // Unrecognised wording of a usage-limit notice: wait an hour and try again, never burn the failure count.
      log('Run failed with a notice that looks like a usage limit. Sleeping 60 min, then trying again.');
      await sleepUntil(Date.now() + fallbackWait * 1000, log);
      continue;
    }

    if (out.code !== 0) {
      failures++;
      log(`Run failed (${failures} in a row).`);
      if (failures >= 5) { log('Too many failures. Stopping. Read tools/logs/claude-output.log.'); process.exit(1); }
      await new Promise((r) => setTimeout(r, Math.min(300, 30 * failures) * 1000));
      continue;
    }
    failures = 0;

    if (snapshot(root) === before) {
      stalled++;
      log(`No change after this round (${stalled} in a row).`);
      if (stalled >= 3) { log('Stalled: three rounds with no change. Stopping. Read PROGRESS.md notes.'); process.exit(2); }
    } else {
      stalled = 0;
    }
    if (once) return;
  }
  log('Reached the maximum number of rounds.');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  // Exit explicitly: the keep-awake helper process would otherwise keep Node alive after the last round.
  main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
}
