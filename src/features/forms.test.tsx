import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactElement } from 'react';
import { ContactPage } from './public/pages';
import { InviteCode } from './invite-code/InviteCode';
import { MentorApply } from './mentor-apply/MentorApply';
import { WriteBlog } from './blog/BlogViews';
import { ProposeMotion } from './topics/ProposeMotion';
import { ShareResource } from './resources/ShareResource';
import { AppShell } from './shell/AppShell';

afterEach(cleanup);

const noop = vi.fn().mockResolvedValue(undefined);
const forms: Record<string, () => ReactElement> = {
  contact: () => <ContactPage />,
  invite: () => <InviteCode onRedeem={vi.fn()} />,
  'mentor apply': () => <MentorApply onApply={vi.fn()} />,
  'blog write': () => <WriteBlog onSubmit={noop} />,
  'topics propose': () => <ProposeMotion onSubmit={noop} />,
  'resources share': () => <ShareResource onSubmit={noop} />,
};

/** jsdom has no layout, so the 44 px rule is checked on the classes the kit gives every control. */
const tall = /(^|\s)min-h-(11|12)(\s|$)/;
const bordered = /(^|\s)border(\s|$)/;
const kitButton = /min-h-11/;

describe.each(Object.entries(forms))('form page: %s', (_name, make) => {
  it('has only 44 px tall, bordered fields', () => {
    const { container } = render(<MemoryRouter>{make()}</MemoryRouter>);
    const fields = [...container.querySelectorAll('input, textarea, select')].filter(
      (el) => !['checkbox', 'radio', 'hidden'].includes((el as HTMLInputElement).type),
    );
    expect(fields.length).toBeGreaterThan(0);
    for (const el of fields) {
      expect(el.className, `${el.tagName} #${el.id}`).toMatch(tall);
      expect(el.className, `${el.tagName} #${el.id}`).toMatch(bordered);
    }
  });
  it('submits with a kit Button (pill, 44 px)', () => {
    const { container } = render(<MemoryRouter>{make()}</MemoryRouter>);
    const submits = container.querySelectorAll('button[type="submit"]');
    expect(submits.length).toBeGreaterThan(0);
    for (const b of submits) {
      expect(b.className).toMatch(kitButton);
      expect(b.className).toMatch(/rounded-full/);
    }
  });
  it('gives every field a label', () => {
    const { container } = render(<MemoryRouter>{make()}</MemoryRouter>);
    for (const el of container.querySelectorAll('input:not([type="hidden"]), textarea, select')) {
      const labelled = el.id ? container.querySelector(`label[for="${el.id}"]`) : null;
      expect(labelled ?? el.closest('label'), `${el.tagName} #${el.id}`).toBeTruthy();
    }
  });
});

describe('mobile header', () => {
  it('keeps the Log in link and the menu button on one line', () => {
    const { container } = render(
      <MemoryRouter>
        <AppShell viewer="visitor" />
      </MemoryRouter>,
    );
    const header = container.querySelector('header')!;
    const logIn = [...header.querySelectorAll('a')].find((a) => a.getAttribute('href') === '/login')!;
    const menu = [...header.querySelectorAll('button')].find((b) => b.hasAttribute('aria-controls'))!;
    expect(logIn.className).toMatch(/whitespace-nowrap/);
    expect(menu.className).toMatch(/whitespace-nowrap/);
  });
});
