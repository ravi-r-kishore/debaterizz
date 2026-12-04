#!/usr/bin/env node
// Runs the build guards against dist/. Part of `npm run check` (after build).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  checkHeadersFile,
  findDangerousHtml,
  findInlineScripts,
  findSecrets,
} from './headers-lib.mjs';
import { checkSplit, firstLoadScripts } from './perf-lib.mjs';
import {
  CSS_BUDGET_BYTES,
  JS_BUDGET_BYTES,
  JS_TOTAL_BUDGET_BYTES,
  checkBudget,
  findExternalRefs,
  findImgsWithoutAlt,
  gzipSize,
} from './guards-lib.mjs';

const dist = 'dist';
if (!existsSync(join(dist, 'index.html'))) {
  console.error('guards: dist/index.html missing. Run the build first.');
  process.exit(1);
}
const errors = [];
const html = readFileSync(join(dist, 'index.html'), 'utf8');
for (const ref of findExternalRefs(html)) errors.push(`external reference in built HTML: ${ref}`);
for (const tag of findImgsWithoutAlt(html)) errors.push(`img without alt in built HTML: ${tag}`);

if (!html.includes('https://debaterizz.pages.dev/images/share-og.jpg')) errors.push('built HTML lacks the absolute share image URL');
for (const f of ['robots.txt', 'sitemap.xml', 'favicon.ico']) {
  if (!existsSync(join(dist, f))) errors.push(`dist/${f} missing`);
}

const assets = join(dist, 'assets');
let js = 0;
let css = 0;
for (const f of existsSync(assets) ? readdirSync(assets) : []) {
  const size = gzipSize(readFileSync(join(assets, f)));
  if (f.endsWith('.js')) js += size;
  if (f.endsWith('.css')) css += size;
}
// T-113: the 256 KB budget is for the first load (the total across all routes has its own 400 KB budget, R5) (what index.html loads at once), and routes must be split.
const firstLoad = firstLoadScripts(html).reduce((sum, src) => {
  const file = join(dist, src.replace(/^\//, ''));
  return sum + (existsSync(file) ? gzipSize(readFileSync(file)) : 0);
}, 0);
const chunks = existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.js')).length : 0;
const splitErr = checkSplit({ chunks });
if (splitErr) errors.push(splitErr);
const firstErr = checkBudget('First-load JavaScript', firstLoad, JS_BUDGET_BYTES);
if (firstErr) errors.push(firstErr);
const jsErr = checkBudget('Total JavaScript (all routes)', js, JS_TOTAL_BUDGET_BYTES);
const cssErr = checkBudget('CSS', css, CSS_BUDGET_BYTES);
if (jsErr) errors.push(jsErr);
if (cssErr) errors.push(cssErr);

// T-110: the built site must ship the security headers, no inline script, no raw HTML injection, no secrets.
if (!existsSync(join(dist, '_headers')))
  errors.push('dist/_headers is missing (it comes from public/_headers)');
else
  for (const e of checkHeadersFile(readFileSync(join(dist, '_headers'), 'utf8')))
    errors.push(`_headers: ${e}`);
for (const e of findInlineScripts(html)) errors.push(`built HTML: ${e}`);

const SKIP = /(^|\/)(node_modules|dist|\.git)\//;
const TEXT = /\.(ts|tsx|js|mjs|json|sql|md|html|css|toml|yml|yaml|txt|example)$/i;
const tracked = spawnSync('git', ['ls-files'], { encoding: 'utf8' });
for (const f of tracked.status === 0 ? tracked.stdout.split('\n').filter(Boolean) : []) {
  if (SKIP.test(f) || !TEXT.test(f) || !existsSync(f)) continue;
  const text = readFileSync(f, 'utf8');
  for (const s of findSecrets(text)) errors.push(`possible secret in ${f}: ${s}`);
  if (/^src\/.*\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f)) {
    for (const d of findDangerousHtml(text))
      errors.push(`raw HTML injection in ${f}: ${d} (use React text, or DOMPurify on purpose)`);
  }
}

if (errors.length) {
  console.error(errors.map((e) => `guards FAIL: ${e}`).join('\n'));
  process.exit(1);
}
console.log(`guards ok: js ${js} B, css ${css} B (gzip)`);
