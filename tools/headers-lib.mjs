// T-110: pure checks for security headers, inline scripts, raw HTML injection and secrets.
// No file access here, so each check can be tested with a passing and a failing example.

/** Parses a Cloudflare Pages _headers file into Map<path, Map<lowercase header, value>>. */
export function parseHeadersFile(text) {
  const out = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      current = new Map();
      out.set(line.trim(), current);
    } else if (current) {
      const i = line.indexOf(':');
      if (i > 0) current.set(line.slice(0, i).trim().toLowerCase(), line.slice(i + 1).trim());
    }
  }
  return out;
}

function directives(csp) {
  const map = new Map();
  for (const part of csp.split(';')) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) map.set(name.toLowerCase(), values);
  }
  return map;
}

/** The only hosts a script, style or default source may name: our own origin. */
const SELF_ONLY = new Set(["'self'"]);
/** T-181: Cloudflare Turnstile (student login captcha) is the one allowed third-party host. */
const TURNSTILE = 'https://challenges.cloudflare.com';
const WITH_TURNSTILE = new Set(["'self'", TURNSTILE]);

export function checkCsp(csp) {
  const errors = [];
  const d = directives(csp);
  const only = (name, allowed) => {
    const v = d.get(name);
    if (!v) return errors.push(`CSP is missing ${name}`);
    const bad = v.filter((x) => !allowed.has(x));
    if (bad.length) errors.push(`CSP ${name} allows ${bad.join(' ')}; only ${[...allowed].join(' ')} is permitted`);
  };
  only('default-src', SELF_ONLY);
  only('script-src', WITH_TURNSTILE); // no inline, no eval, no other host
  if (d.has('frame-src')) only('frame-src', new Set([TURNSTILE]));
  only('style-src', SELF_ONLY);
  only('font-src', SELF_ONLY);
  only('base-uri', SELF_ONLY);
  const fa = d.get('frame-ancestors');
  if (!fa) errors.push("CSP is missing frame-ancestors 'none'");
  else if (fa.length !== 1 || fa[0] !== "'none'") errors.push("CSP frame-ancestors must be 'none'");
  const oo = d.get('object-src');
  if (!oo) errors.push("CSP is missing object-src 'none'");
  else if (oo.length !== 1 || oo[0] !== "'none'") errors.push("CSP object-src must be 'none'");
  for (const [name, values] of d) {
    for (const v of values) {
      if (/^http:/i.test(v)) errors.push(`CSP ${name} allows plain http: ${v}`);
      if (v === '*' && name !== 'img-src') errors.push(`CSP ${name} allows everything`);
    }
  }
  return errors;
}

const REFERRER_OK = new Set(['no-referrer', 'same-origin', 'strict-origin', 'strict-origin-when-cross-origin', 'origin-when-cross-origin', 'origin']);
const MUST_BE_OFF = ['camera', 'microphone', 'geolocation'];

export function checkHeadersFile(text) {
  const errors = [];
  const sections = parseHeadersFile(text);
  const all = sections.get('/*');
  if (!all) return ['_headers has no /* section'];
  const need = ['content-security-policy', 'referrer-policy', 'permissions-policy', 'x-content-type-options', 'x-frame-options', 'strict-transport-security'];
  const names = {
    'content-security-policy': 'Content-Security-Policy',
    'referrer-policy': 'Referrer-Policy',
    'permissions-policy': 'Permissions-Policy',
    'x-content-type-options': 'X-Content-Type-Options',
    'x-frame-options': 'X-Frame-Options',
    'strict-transport-security': 'Strict-Transport-Security',
  };
  for (const h of need) if (!all.get(h)) errors.push(`${names[h]} is missing`);
  const csp = all.get('content-security-policy');
  if (csp) errors.push(...checkCsp(csp));
  const rp = all.get('referrer-policy');
  if (rp && !REFERRER_OK.has(rp)) errors.push(`Referrer-Policy ${rp} leaks full addresses`);
  const pp = all.get('permissions-policy');
  if (pp) {
    for (const f of MUST_BE_OFF) if (!new RegExp(`${f}=\\(\\)`).test(pp)) errors.push(`Permissions-Policy must switch off ${f} with ${f}=()`);
  }
  if (all.get('x-content-type-options') && all.get('x-content-type-options') !== 'nosniff') errors.push('X-Content-Type-Options must be nosniff');
  if (all.get('x-frame-options') && !/^(DENY)$/i.test(all.get('x-frame-options'))) errors.push('X-Frame-Options must be DENY');
  return errors;
}

/** Inline <script> blocks, on* event attributes and javascript: links in built HTML. */
export function findInlineScripts(html) {
  const found = [];
  for (const m of html.matchAll(/<script\b([^>]*)>/gi)) if (!/\bsrc\s*=/i.test(m[1])) found.push(`inline <script>: ${m[0]}`);
  for (const m of html.matchAll(/<[a-z][^>]*\son[a-z]+\s*=/gi)) found.push(`event handler attribute: ${m[0].slice(0, 60)}`);
  for (const m of html.matchAll(/(?:href|src|action)\s*=\s*["']?\s*javascript:/gi)) found.push(`javascript: URL: ${m[0]}`);
  return found;
}

/**
 * Raw HTML injection in source. User text is shown through React, which escapes it. If Markdown or HTML
 * rendering is ever added it must go through DOMPurify, and this check must be changed on purpose.
 */
export function findDangerousHtml(source) {
  const found = [];
  for (const m of source.matchAll(/dangerouslySetInnerHTML|\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write\(/g)) found.push(m[0]);
  return found;
}

const SECRET_PATTERNS = [
  [/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/, 'JWT-shaped key'],
  [/sb_secret_[A-Za-z0-9_-]{20,}/, 'Supabase secret key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key block'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'cloud access key id'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'GitHub token'],
  [/\b(?:[A-Z0-9_]*(?:SERVICE_ROLE_KEY|SMTP_PASS(?:WORD)?|API_KEY|SECRET(?:_KEY)?|PASSWORD))\s*[:=]\s*["'][^"'\s$<{]{16,}["']/, 'secret assigned to a variable'],
];

export function findSecrets(text) {
  const found = [];
  for (const [re, label] of SECRET_PATTERNS) if (re.test(text)) found.push(label);
  return found;
}
