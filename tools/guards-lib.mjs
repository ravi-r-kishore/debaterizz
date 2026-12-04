// Pure checks used by the build guards (T-003). No file access here, so each
// check can be tested with a passing and a failing example.
import { gzipSync } from 'node:zlib';

export const JS_BUDGET_BYTES = 256 * 1024; // first load only (what index.html loads at once); raised from 250 KB on 2026-12-04 (DECISIONS R4)
export const JS_TOTAL_BUDGET_BYTES = 400 * 1024; // all route chunks together; split from the first-load budget on 2026-12-04 (DECISIONS R5)
export const CSS_BUDGET_BYTES = 40 * 1024;

export const gzipSize = (buf) => gzipSync(buf).length;

/** Any <script src> or <link href> (stylesheet, font, preload) pointing at another origin. */
export function findExternalRefs(html) {
  const found = [];
  const re = /<(script|link|img|iframe|source)\b[^>]*?\b(?:src|href)\s*=\s*["']?([^"'\s>]+)/gi;
  for (const m of html.matchAll(re)) {
    const url = m[2];
    if (/^(?:https?:)?\/\//i.test(url)) found.push(`<${m[1].toLowerCase()}> ${url}`);
  }
  return found;
}

/** Compressed size must be under the budget; returns an error string or null. */
export function checkBudget(label, bytes, limit) {
  return bytes > limit ? `${label} is ${bytes} bytes compressed, over the ${limit} byte budget` : null;
}

/** <img> tags with no alt attribute (alt="" is allowed for decorative images). */
export function findImgsWithoutAlt(markup) {
  return [...markup.matchAll(/<img\b[^>]*>/gi)]
    .map((m) => m[0])
    .filter((tag) => !/\balt\s*=/i.test(tag) && !/\balt(?=[\s/>])/i.test(tag));
}

export const countH1 = (html) => (html.match(/<h1[\s>]/gi) ?? []).length;
