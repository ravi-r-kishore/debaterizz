// Pure checks for the performance guards (T-113).

/** Scripts the page loads at once: the module entry and modulepreload links. Lazy chunks are not listed. */
export function firstLoadScripts(html) {
  const found = [];
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) found.push(m[1]);
  for (const m of html.matchAll(
    /<link\b[^>]*\brel\s*=\s*["']modulepreload["'][^>]*\bhref\s*=\s*["']([^"']+)["']/gi,
  ))
    found.push(m[1]);
  return found;
}

export const MIN_CHUNKS = 8;

/** Routes must be split into separate script chunks (the shared libraries stay in the entry). */
export function checkSplit({ chunks }) {
  if (chunks < MIN_CHUNKS)
    return `only ${chunks} script chunks; routes are not split (need at least ${MIN_CHUNKS})`;
  return null;
}

const imgs = (markup) => [...markup.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);

/** <img> tags missing width or height (they cause layout shift). */
export const findImgsWithoutSize = (markup) =>
  imgs(markup).filter((t) => !/\bwidth\s*=/i.test(t) || !/\bheight\s*=/i.test(t));

/** <img> tags without loading="lazy". */
export const findNonLazyImgs = (markup) =>
  imgs(markup).filter((t) => !/\bloading\s*=\s*["']lazy["']/i.test(t));
