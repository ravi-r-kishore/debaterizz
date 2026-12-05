// T-110: tests for the security header checks, the inline-script check and the secret scan.
// Each check has a passing and a failing example, then the real files are checked.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  checkCsp,
  checkHeadersFile,
  findDangerousHtml,
  findInlineScripts,
  findSecrets,
  parseHeadersFile,
} from './headers-lib.mjs';

const GOOD_CSP =
  "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self'; img-src 'self' data: https://*.supabase.co; font-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
const GOOD_FILE = `/*
  Content-Security-Policy: ${GOOD_CSP}
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Strict-Transport-Security: max-age=31536000; includeSubDomains
`;

describe('content security policy', () => {
  it('accepts the strict policy', () => expect(checkCsp(GOOD_CSP)).toEqual([]));
  it('rejects inline or eval scripts', () => {
    expect(checkCsp(GOOD_CSP.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")).join()).toMatch(/script-src/);
    expect(checkCsp(GOOD_CSP.replace("script-src 'self'", "script-src 'self' 'unsafe-eval'")).join()).toMatch(/script-src/);
  });
  it('rejects a missing or loose frame-ancestors', () => {
    expect(checkCsp(GOOD_CSP.replace("frame-ancestors 'none'; ", '')).join()).toMatch(/frame-ancestors/);
    expect(checkCsp(GOOD_CSP.replace("frame-ancestors 'none'", "frame-ancestors 'self'")).join()).toMatch(/frame-ancestors/);
  });
  it('rejects a bare wildcard, plain http and a third-party script host', () => {
    expect(checkCsp(GOOD_CSP.replace("default-src 'self'", 'default-src *')).join()).toMatch(/default-src/);
    expect(checkCsp(GOOD_CSP + '; connect-src http://example.com').join()).toMatch(/http/);
    expect(checkCsp(GOOD_CSP.replace("script-src 'self'", "script-src 'self' https://cdn.example.com")).join()).toMatch(/script-src/);
  });
  it('allows the Cloudflare Turnstile host for script, frame and connect, and nothing else', () => {
    const host = 'https://challenges.cloudflare.com';
    expect(checkCsp(GOOD_CSP)).toEqual([]);
    expect(checkCsp(GOOD_CSP.replace(`frame-src ${host}`, 'frame-src https://evil.example.com')).join()).toMatch(/frame-src/);
    expect(checkCsp(GOOD_CSP.replace(`script-src 'self' ${host}`, `script-src 'self' ${host}.evil.com`)).join()).toMatch(/script-src/);
  });
  it('requires object-src none', () => {
    expect(checkCsp(GOOD_CSP.replace("; object-src 'none'", '')).join()).toMatch(/object-src/);
  });
});

describe('headers file', () => {
  it('accepts a complete file', () => expect(checkHeadersFile(GOOD_FILE)).toEqual([]));
  it('names each missing header', () => {
    const errs = checkHeadersFile(GOOD_FILE.replace(/ {2}X-Content-Type-Options: nosniff\n/, '').replace(/ {2}Referrer-Policy.*\n/, ''));
    expect(errs.join()).toMatch(/X-Content-Type-Options/);
    expect(errs.join()).toMatch(/Referrer-Policy/);
  });
  it('rejects a Permissions-Policy that leaves the camera or microphone open', () => {
    expect(checkHeadersFile(GOOD_FILE.replace('camera=()', 'camera=*')).join()).toMatch(/Permissions-Policy/);
  });
  it('rejects a weak Referrer-Policy', () => {
    expect(checkHeadersFile(GOOD_FILE.replace('strict-origin-when-cross-origin', 'unsafe-url')).join()).toMatch(/Referrer-Policy/);
  });
  it('parses sections', () => expect(parseHeadersFile(GOOD_FILE).get('/*')?.get('x-frame-options')).toBe('DENY'));
});

describe('inline scripts and unsafe HTML', () => {
  it('passes a page with only external scripts', () => {
    expect(findInlineScripts('<script type="module" src="/assets/a.js"></script>')).toEqual([]);
  });
  it('fails an inline script, an event handler and a javascript: link', () => {
    expect(findInlineScripts('<script>alert(1)</script>')).toHaveLength(1);
    expect(findInlineScripts('<a onclick="x()">a</a>')).toHaveLength(1);
    expect(findInlineScripts('<a href="javascript:x()">a</a>')).toHaveLength(1);
  });
  it('finds raw HTML injection in source, but not in a comment-free safe file', () => {
    expect(findDangerousHtml('<div dangerouslySetInnerHTML={{ __html: x }} />')).toHaveLength(1);
    expect(findDangerousHtml('el.innerHTML = text;')).toHaveLength(1);
    expect(findDangerousHtml('<p>{text}</p>')).toEqual([]);
  });
});

describe('secret scan', () => {
  // Built from pieces so this file does not contain a secret-shaped string itself.
  const jwt = ['eyJ' + 'a'.repeat(30), 'b'.repeat(30), 'c'.repeat(20)].join('.');
  it('finds a JWT-shaped key, a new-style secret key and a private key block', () => {
    expect(findSecrets(`const k = "${jwt}";`)).toHaveLength(1);
    expect(findSecrets('x = "sb_' + 'secret_' + 'a'.repeat(30) + '"')).toHaveLength(1);
    expect(findSecrets('-----BEGIN ' + 'PRIVATE KEY-----')).toHaveLength(1);
  });
  it('finds a quoted value assigned to a secret-named variable', () => {
    expect(findSecrets('SMTP_PASS = "' + 'p'.repeat(20) + '"')).toHaveLength(1);
    expect(findSecrets('SUPABASE_SERVICE_ROLE_KEY: "' + 'k'.repeat(24) + '"')).toHaveLength(1);
  });
  it('lets ordinary text and empty placeholders through', () => {
    expect(findSecrets('The service_role key is never put in the browser bundle.')).toEqual([]);
    expect(findSecrets('SMTP_PASS=')).toEqual([]);
    expect(findSecrets('const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;')).toEqual([]);
  });
});

describe('the real files', () => {
  it('public/_headers passes every check', () => {
    expect(existsSync('public/_headers')).toBe(true);
    expect(checkHeadersFile(readFileSync('public/_headers', 'utf8'))).toEqual([]);
  });
  it('index.html has no inline script', () => {
    expect(findInlineScripts(readFileSync('index.html', 'utf8'))).toEqual([]);
  });
});
