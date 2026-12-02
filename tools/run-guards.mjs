#!/usr/bin/env node
// Runs the build guards against dist/. Part of `npm run check` (after build).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  CSS_BUDGET_BYTES,
  JS_BUDGET_BYTES,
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

const assets = join(dist, 'assets');
let js = 0;
let css = 0;
for (const f of existsSync(assets) ? readdirSync(assets) : []) {
  const size = gzipSize(readFileSync(join(assets, f)));
  if (f.endsWith('.js')) js += size;
  if (f.endsWith('.css')) css += size;
}
const jsErr = checkBudget('JavaScript', js, JS_BUDGET_BYTES);
const cssErr = checkBudget('CSS', css, CSS_BUDGET_BYTES);
if (jsErr) errors.push(jsErr);
if (cssErr) errors.push(cssErr);

if (errors.length) {
  console.error(errors.map((e) => `guards FAIL: ${e}`).join('\n'));
  process.exit(1);
}
console.log(`guards ok: js ${js} B, css ${css} B (gzip)`);
