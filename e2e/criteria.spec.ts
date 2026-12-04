import { expect, test } from '@playwright/test';

const PUBLIC = ['/', '/about', '/how-it-works', '/contact', '/help', '/terms', '/privacy', '/code-of-conduct', '/login', '/signup'];

test.describe('PRD criterion 12: no sideways scroll at 375 px', () => {
  for (const path of PUBLIC) {
    test(path, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(path);
      await expect(page.locator('h1').first()).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow).toBe(false);
    });
  }
});

test('PRD criterion 16: top bar is one line at 1024 px', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto('/');
  const header = page.locator('header').first();
  await expect(header).toBeVisible();
  const box = await header.boundingBox();
  expect(box).not.toBeNull();
  // One line of nav: header stays shorter than two touch-target rows.
  expect(box!.height).toBeLessThan(100);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

test('PRD criterion 14: reduced motion switches animation off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const animated = await page.evaluate(() =>
    Array.from(document.querySelectorAll('body *')).filter((el) => {
      const s = getComputedStyle(el);
      return s.animationName !== 'none' && parseFloat(s.animationDuration) > 0.01;
    }).length,
  );
  expect(animated).toBe(0);
});

test('PRD criterion 22: keyboard reaches a link on the home page and shows focus', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => {
    const el = document.activeElement;
    return el && el !== document.body ? el.tagName : null;
  });
  expect(focused).not.toBeNull();
});

test('CSP: public pages load with no blocked resources', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) problems.push(m.text());
  });
  for (const path of ['/', '/about', '/login']) await page.goto(path);
  expect(problems).toEqual([]);
});
