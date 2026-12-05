// T-130: the PRD 12.11 component kit. Colour is never the only cue, targets are 44 px,
// dialogs, menus and tabs come from Radix, and no colour is hard-coded.
import { readFileSync, readdirSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Button,
  Card,
  Chip,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Eyebrow,
  Field,
  Menu,
  ProgressBar,
  SideBadge,
  XpBadge,
  Spinner,
  StatusChip,
  Tabs,
} from './index';

afterEach(cleanup);

async function violations(el: Element) {
  const r = await axe.run(el, { rules: { 'color-contrast': { enabled: false } } });
  return r.violations.map((v) => v.id);
}
const text = (el: Element | null) => el?.textContent ?? '';

describe('Button', () => {
  it('is a real button with a 44 px target, and fires onClick', () => {
    const fn = vi.fn();
    render(<Button onClick={fn}>Save</Button>);
    const b = screen.getByRole('button', { name: 'Save' });
    expect(b.className).toContain('min-h-11');
    fireEvent.click(b);
    expect(fn).toHaveBeenCalledOnce();
  });
  it('while loading it is disabled, busy and shows a spinner with a word', () => {
    render(<Button loading>Save</Button>);
    const b = screen.getByRole('button', { name: /Save/ }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByRole('status')).toBeTruthy();
  });
  it('UX review: danger is an outline, never the filled primary look', () => {
    render(<Button variant="danger">Delete</Button>);
    const b = screen.getByRole('button', { name: 'Delete' });
    expect(b.className).toContain('border-danger');
    expect(b.className).toContain('bg-transparent');
    expect(b.className).not.toContain('bg-brand');
  });
  it('UX review: disabled buttons look disabled', () => {
    render(<Button disabled>Previous</Button>);
    expect(screen.getByRole('button', { name: 'Previous' }).className).toContain('disabled:opacity-40');
  });
});

describe('Field', () => {
  it('has a label above the input and ties the error to it', () => {
    render(<Field label="Display name" error="Please add a name" />);
    const input = screen.getByLabelText('Display name');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const desc = input.getAttribute('aria-describedby')!;
    expect(text(document.getElementById(desc))).toContain('Please add a name');
  });
  it('has no error wiring when fine, and shows the hint', () => {
    render(<Field label="Name" hint="Shown to others" />);
    const input = screen.getByLabelText('Name');
    expect(input.getAttribute('aria-invalid')).not.toBe('true');
    expect(text(document.getElementById(input.getAttribute('aria-describedby')!))).toContain(
      'Shown to others',
    );
  });
});

describe('Chip', () => {
  it('is a toggle button with aria-pressed', () => {
    const fn = vi.fn();
    render(
      <Chip pressed={false} onToggle={fn}>
        Upcoming
      </Chip>,
    );
    const c = screen.getByRole('button', { name: 'Upcoming' });
    expect(c.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(c);
    expect(fn).toHaveBeenCalledOnce();
  });
  it('pressed state shows a tick, not only a colour', () => {
    render(
      <Chip pressed onToggle={() => {}}>
        Live
      </Chip>,
    );
    expect(screen.getByRole('button', { name: 'Live' }).querySelector('svg')).not.toBeNull();
  });
});

describe('Card', () => {
  it('is solid with a border and light shadow, no blur or gradient', () => {
    render(<Card>Hello</Card>);
    const cls = screen.getByText('Hello').className;
    expect(cls).toContain('bg-surface');
    expect(cls).toContain('border');
    expect(cls).toContain('shadow-card');
    expect(cls).not.toMatch(/blur|gradient/);
  });
});

const kinds = ['live', 'upcoming', 'past', 'pending', 'approved', 'rejected'] as const;

describe('StatusChip', () => {
  it.each([
    ['live', 'Live'],
    ['upcoming', 'Upcoming'],
    ['past', 'Past'],
    ['pending', 'Pending'],
    ['approved', 'Approved'],
    ['rejected', 'Rejected'],
  ] as const)('%s shows the word %s and an icon', (kind, word) => {
    const { container } = render(<StatusChip status={kind} />);
    expect(text(container)).toContain(word);
    expect(container.querySelector('svg')).not.toBeNull();
  });
  it('each status uses a different icon', () => {
    const shapes = kinds.map((k) => {
      const { container, unmount } = render(<StatusChip status={k} />);
      const html = container.querySelector('svg')!.innerHTML;
      unmount();
      return html;
    });
    expect(new Set(shapes).size).toBe(kinds.length);
  });
});

describe('SideBadge', () => {
  it('Proposition is a square in the prop colour with the word', () => {
    const { container } = render(<SideBadge side="prop" />);
    expect(text(container)).toContain('Proposition');
    expect(container.querySelector('svg rect')).not.toBeNull();
    expect(container.firstElementChild!.className).toContain('prop');
  });
  it('Opposition is a circle in the opp colour with the word', () => {
    const { container } = render(<SideBadge side="opp" />);
    expect(text(container)).toContain('Opposition');
    expect(container.querySelector('svg circle')).not.toBeNull();
    expect(container.firstElementChild!.className).toContain('opp');
  });
});

describe('Spinner and EmptyState', () => {
  it('spinner has a status role and a label', () => {
    render(<Spinner label="Loading" />);
    expect(text(screen.getByRole('status'))).toContain('Loading');
  });
  it('EmptyState gives a sentence', () => {
    render(<EmptyState title="No debates yet" body="Vote on a topic." />);
    expect(screen.getByText('Vote on a topic.')).toBeTruthy();
  });
});

describe('Tabs', () => {
  it('moves with the arrow keys, 44 px targets', async () => {
    render(
      <Tabs
        label="Side panel"
        tabs={[
          { id: 'chat', label: 'Chat', content: <p>chat body</p> },
          { id: 'links', label: 'Links', content: <p>links body</p> },
        ]}
      />,
    );
    const first = screen.getByRole('tab', { name: 'Chat' });
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Links' })),
    );
    expect(first.className).toContain('min-h-11');
  });
});

describe('Dialog and ConfirmDialog', () => {
  it('opens as a modal dialog with a title and closes on Escape', () => {
    render(
      <Dialog title="Keyboard help" trigger={<Button>Help</Button>}>
        <p>Space starts the timer</p>
      </Dialog>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Help' }));
    const d = screen.getByRole('dialog', { name: 'Keyboard help' });
    expect(d).toBeTruthy();
    fireEvent.keyDown(d, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('ConfirmDialog does nothing until confirmed, and Cancel does not confirm', () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        title="Delete this draft?"
        body="This cannot be undone."
        confirmLabel="Delete draft"
        cancelLabel="Keep it"
        onConfirm={onConfirm}
        trigger={<Button>Delete</Button>}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete draft' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});

describe('Menu', () => {
  it('opens with the keyboard and runs the chosen item', () => {
    const out = vi.fn();
    render(<Menu label="Account" items={[{ id: 'out', label: 'Log out', onSelect: out }]} />);
    const trigger = screen.getByRole('button', { name: 'Account' });
    trigger.focus();
    act(() => {
      fireEvent.keyDown(trigger, { key: 'Enter' });
    });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Log out' }));
    expect(out).toHaveBeenCalledOnce();
  });
});

describe('axe on the whole kit', () => {
  it('has no violations', async () => {
    const { container } = render(
      <div>
        <Button>Go</Button>
        <Field label="Name" />
        <Chip pressed onToggle={() => {}}>
          Live
        </Chip>
        <StatusChip status="live" />
        <SideBadge side="prop" />
        <SideBadge side="opp" />
        <Spinner label="Loading" />
        <Card>Card</Card>
      </div>,
    );
    expect(await violations(container)).toEqual([]);
  });
});

describe('T-162 neon kit', () => {
  it('primary button is red with black text and the soft glow', () => {
    render(<Button>Go</Button>);
    const c = screen.getByRole('button', { name: 'Go' }).className;
    expect(c).toContain('bg-brand');
    expect(c).toContain('text-on-brand');
    expect(c).toContain('shadow-glow');
    expect(c).toContain('py-3'); // 12 + 24 + 12 = 48 px
    expect(c).toContain('min-h-11');
  });
  it('has outline secondary, white and ghost variants', () => {
    for (const v of ['secondary', 'white', 'ghost'] as const) {
      const { unmount } = render(<Button variant={v}>{v}</Button>);
      expect(screen.getByRole('button', { name: v }).className).not.toContain('shadow-glow');
      unmount();
    }
    render(<Button variant="white">w</Button>);
    expect(screen.getByRole('button', { name: 'w' }).className).toContain('bg-ink');
  });
  it('side badges use the new roles, gold square and red circle', () => {
    const p = render(<SideBadge side="prop" />);
    expect(p.container.firstElementChild!.className).toContain('text-prop');
    p.unmount();
    const o = render(<SideBadge side="opp" />);
    expect(o.container.firstElementChild!.className).toContain('text-opp');
  });
  it('XpBadge is gold and shows the number with the word XP', () => {
    const { container } = render(<XpBadge amount={120} />);
    expect(text(container)).toContain('120 XP');
    expect(container.firstElementChild!.className).toContain('bg-xp');
  });
  it('Eyebrow is small uppercase tracked text', () => {
    render(<Eyebrow>Live now</Eyebrow>);
    const c = screen.getByText('Live now').className;
    expect(c).toContain('uppercase');
    expect(c).toContain('tracking-');
  });
  it('ProgressBar is a progressbar with values and a word, not only colour', () => {
    render(<ProgressBar value={40} label="Level progress" />);
    const bar = screen.getByRole('progressbar', { name: 'Level progress' });
    expect(bar.getAttribute('aria-valuenow')).toBe('40');
    expect(text(bar.parentElement)).toContain('40%');
  });
  it('Card uses the 22 px panel radius', () => {
    render(<Card>Panel</Card>);
    expect(screen.getByText('Panel').className).toContain('rounded-panel');
  });
  it('inputs are raised, 48 px high, with a visible border', () => {
    render(<Field label="Email" />);
    const c = screen.getByLabelText('Email').className;
    expect(c).toContain('bg-surface-raised');
    expect(c).toContain('min-h-12');
    expect(c).toContain('border-border');
  });
  it('chips and tabs keep 44 px targets', () => {
    render(
      <Chip pressed={false} onToggle={() => {}}>
        Past
      </Chip>,
    );
    expect(screen.getByRole('button', { name: 'Past' }).className).toContain('min-h-11');
  });
  it('the global focus ring is 2 px white and no component removes it', () => {
    const css = readFileSync('src/styles/index.css', 'utf8');
    expect(css).toMatch(/:focus-visible\s*{\s*outline:\s*2px solid var\(--focus-ring\)/);
    const dir = 'src/components/ui';
    for (const f of readdirSync(dir).filter((x) => /\.tsx$/.test(x) && !x.includes('.test.')))
      expect(readFileSync(`${dir}/${f}`, 'utf8')).not.toMatch(/outline-none|focus:outline-0/);
  });
});

describe('source rules', () => {
  const dir = 'src/components/ui';
  const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'));
  it('has component files', () => expect(files.length).toBeGreaterThan(8));
  // The one glow recipe (shadow-glow, from --glow) is allowed; gradient text and blur are not.
  it('the text-gradient and blur patterns do catch what they should', () => {
    for (const bad of ['bg-clip-text', 'backdrop-blur-md', 'blur-sm', 'drop-shadow-lg', 'text-transparent'])
      expect(bad).toMatch(/bg-clip-text|backdrop-blur|blur-|drop-shadow|text-transparent/);
    expect('shadow-glow').not.toMatch(/bg-clip-text|backdrop-blur|blur-|drop-shadow|text-transparent/);
  });
  it.each(files)('%s has no hard-coded colour, gradient text or blur', (f) => {
    const src = readFileSync(`${dir}/${f}`, 'utf8');
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toMatch(/rgb\(|rgba\(|hsl\(/);
    expect(src).not.toMatch(/bg-clip-text|backdrop-blur|blur-|drop-shadow|text-transparent/);
  });
  it('icons are imported one by one, never the whole set', () => {
    for (const f of files) {
      const src = readFileSync(`${dir}/${f}`, 'utf8');
      expect(src).not.toMatch(/import \* as \w+ from 'lucide-react'/);
    }
  });
});
