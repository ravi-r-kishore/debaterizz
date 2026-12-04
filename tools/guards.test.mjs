import { describe, expect, it } from 'vitest';
import {
  CSS_BUDGET_BYTES,
  JS_BUDGET_BYTES,
  JS_TOTAL_BUDGET_BYTES,
  checkBudget,
  countH1,
  findExternalRefs,
  findImgsWithoutAlt,
} from './guards-lib.mjs';

describe('external origins', () => {
  it('passes for same-origin assets', () => {
    const html = '<script type="module" src="/assets/a.js"></script><link rel="stylesheet" href="/assets/a.css">';
    expect(findExternalRefs(html)).toEqual([]);
  });
  it('fails for a script, a font link and a protocol-relative link', () => {
    expect(findExternalRefs('<script src="https://cdn.example.com/x.js"></script>')).toHaveLength(1);
    expect(findExternalRefs('<link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet">')).toHaveLength(1);
    expect(findExternalRefs('<script src="//evil.example/x.js"></script>')).toHaveLength(1);
  });
});

describe('size budgets', () => {
  it('passes under budget', () => {
    expect(checkBudget('JavaScript', JS_BUDGET_BYTES, JS_BUDGET_BYTES)).toBeNull();
    expect(checkBudget('CSS', 1000, CSS_BUDGET_BYTES)).toBeNull();
  });
  it('keeps first load at 256 KB and the all-routes total at 400 KB, checked separately', () => {
    expect(JS_BUDGET_BYTES).toBe(256 * 1024);
    expect(JS_TOTAL_BUDGET_BYTES).toBe(400 * 1024);
    expect(checkBudget('Total JavaScript', JS_TOTAL_BUDGET_BYTES + 1, JS_TOTAL_BUDGET_BYTES)).toMatch(/over/);
  });
  it('fails over budget', () => {
    expect(checkBudget('JavaScript', JS_BUDGET_BYTES + 1, JS_BUDGET_BYTES)).toMatch(/over/);
    expect(checkBudget('CSS', CSS_BUDGET_BYTES + 1, CSS_BUDGET_BYTES)).toMatch(/over/);
  });
});

describe('img alt', () => {
  it('passes with alt, including empty alt for decoration', () => {
    expect(findImgsWithoutAlt('<img src="a.png" alt="A debater"><img src="b.png" alt="">')).toEqual([]);
  });
  it('fails with no alt', () => {
    expect(findImgsWithoutAlt('<img src="a.png"><img src="b.png" alt="ok">')).toHaveLength(1);
  });
});

describe('h1 counting', () => {
  it('counts headings', () => {
    expect(countH1('<h1>One</h1><h2>x</h2>')).toBe(1);
    expect(countH1('<h1 id="a">One</h1><h1>Two</h1>')).toBe(2);
    expect(countH1('<main></main>')).toBe(0);
  });
});
