// T-132: the shell visual pass. jsdom has no layout, so "no wrap" and "no horizontal scroll" are
// checked as class rules here; a real-browser run at 375, 768, 1024 and 1280 px belongs to T-150.
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '../../app/App';
import { adminLink, menuItems, topBarItems, type ShellRole } from './nav';
import { shellStrings } from './strings';

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('dark');
  window.localStorage.clear();
});

const roles: ShellRole[] = ['visitor', 'student', 'parent', 'mentor', 'council', 'operator'];
const renderAt = (role: ShellRole = 'visitor') =>
  render(
    <MemoryRouter initialEntries={['/nope']}>
      <AppRoutes viewer={role} account={{ name: 'Asha', onLogOut: () => undefined }} />
    </MemoryRouter>,
  );

describe('top bar links (PRD 12.5: up to 5)', () => {
  it.each(roles)('%s has at most 5 links in the top bar', (r) => {
    expect(topBarItems(r).length).toBeLessThanOrEqual(5);
  });
  it('council and operator keep their area link, in the account area and the slide-out menu', () => {
    expect(adminLink('council')?.to).toBe('/council');
    expect(adminLink('operator')?.to).toBe('/operator');
    expect(adminLink('student')).toBeNull();
    expect(menuItems('council').map((i) => i.to)).toContain('/council');
    expect(topBarItems('council').map((i) => i.to)).not.toContain('/council');
  });
  it('council still has Queue in the top bar', () => {
    expect(topBarItems('council').map((i) => i.to)).toContain('/queue');
  });
});

describe('slide-out menu keyboard', () => {
  it('Escape closes it and focus returns to the menu button', () => {
    renderAt();
    const btn = screen.getByText('Open menu');
    btn.focus();
    fireEvent.click(btn);
    const menu = document.getElementById('slide-menu')!;
    expect(menu).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById('slide-menu')).toBeNull();
    expect(document.activeElement?.textContent).toBe('Open menu');
  });
  it('its links are real links reachable by Tab (no positive tabindex)', () => {
    renderAt('student');
    fireEvent.click(screen.getByText('Open menu'));
    const links = document.getElementById('slide-menu')!.querySelectorAll('a');
    expect(links.length).toBeGreaterThanOrEqual(4);
    links.forEach((a) => expect(a.getAttribute('tabindex')).toBeNull());
  });
});

describe('footer (PRD 12.5)', () => {
  it('has Terms, Privacy, Contact, Code of Conduct, a Last updated date and a report link', () => {
    renderAt();
    const footer = screen.getByRole('contentinfo');
    for (const w of ['Terms', 'Privacy', 'Contact', 'Code of Conduct', 'Report a problem'])
      expect(footer.textContent).toContain(w);
    expect(footer.textContent).toMatch(/Last updated: \d{1,2} [A-Z][a-z]+ \d{4}/);
    expect(
      [...footer.querySelectorAll('a')].find((a) => a.textContent === 'Report a problem'),
    ).toBeTruthy();
  });
  it('the Last updated date is a real date', () => {
    expect(Number.isNaN(Date.parse(shellStrings.lastUpdatedIso))).toBe(false);
  });
});

describe('nothing in the shell can wrap or scroll sideways', () => {
  const src = readFileSync('src/features/shell/AppShell.tsx', 'utf8');
  it('nav links never wrap their text', () => expect(src).toContain('whitespace-nowrap'));
  it('the top bar hides the inline nav under 1024 px', () => {
    expect(src).toMatch(/hidden[^"]*lg:flex/);
  });
  it('uses the kit buttons, with no hard-coded colour', () => {
    expect(src).toContain("from '../../components/ui'");
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

describe.each(['light', 'dark'] as const)('axe, shell, %s theme', (theme) => {
  it.each(roles)('%s has no violations', async (r) => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const { container } = renderAt(r);
    const res = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(res.violations.map((v) => v.id)).toEqual([]);
  });
});
