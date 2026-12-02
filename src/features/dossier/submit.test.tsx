import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyDossier, toMarkdown } from './model';
import { MyDossiersList } from './MyDossiersList';
import { SubmitPanel } from './SubmitPanel';
import { allChecked, checklist, trackerKind, type MyDossier } from './submit';

afterEach(cleanup);

const MOTION = 'This house tests';
const ready = () => ({ ...emptyDossier(), case_for: 'Because.' });

describe('trackerKind', () => {
  it('maps database status and review round to the student states', () => {
    expect(trackerKind('draft', null)).toBe('draft');
    expect(trackerKind('draft', { state: 'changes_requested', reason: 'x' })).toBe('changes_requested');
    expect(trackerKind('submitted', null)).toBe('in_review');
    expect(trackerKind('in_review', null)).toBe('in_review');
    expect(trackerKind('approved', null)).toBe('approved');
    expect(trackerKind('rejected', null)).toBe('rejected');
    expect(trackerKind('hidden', null)).toBe('replaced');
  });
});

describe('checklist', () => {
  it('needs a motion, one case, limits, https links and the student tick', () => {
    const s = ready();
    expect(allChecked(checklist(MOTION, s, toMarkdown(s), true))).toBe(true);
    expect(allChecked(checklist(MOTION, s, toMarkdown(s), false))).toBe(false);
    expect(checklist('', s, toMarkdown(s), true).motion).toBe(false);
    expect(checklist(MOTION, { ...s, case_for: '' }, '', true).case).toBe(false);
    expect(checklist(MOTION, s, '[a](http://x.org)', true).links).toBe(false);
    expect(checklist(MOTION, s, 'word '.repeat(4001), true).limits).toBe(false);
  });
});

describe('SubmitPanel', () => {
  const panel = (onSubmit: () => Promise<void>) => {
    const s = ready();
    render(<SubmitPanel motion={MOTION} sections={s} body={toMarkdown(s)} onSubmit={onSubmit} />);
  };

  it('keeps the button off until everything is ticked, then submits once', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    panel(onSubmit);
    const button = screen.getByRole('button', { name: 'Send for review' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/my own work/));
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByText(/Sent\. A council member/)).toBeTruthy());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(true);
  });

  it('says so when sending fails, and lets the student try again', async () => {
    panel(vi.fn().mockRejectedValue(new Error('no')));
    fireEvent.click(screen.getByLabelText(/my own work/));
    fireEvent.click(screen.getByRole('button', { name: 'Send for review' }));
    await waitFor(() => expect(screen.getByText(/We could not send it/)).toBeTruthy());
    expect((screen.getByRole('button', { name: 'Send for review' }) as HTMLButtonElement).disabled).toBe(false);
  });
});

const item = (over: Partial<MyDossier>): MyDossier => ({
  id: 'd1',
  motion_id: 'm1',
  motion: 'This house tests lists',
  status: 'draft',
  updated_at: '2026-01-01',
  replaces_id: null,
  latest: null,
  position: null,
  ...over,
});

describe('MyDossiersList', () => {
  const show = (items: MyDossier[], onNew = vi.fn()) =>
    render(
      <MemoryRouter>
        <MyDossiersList items={items} onNewVersion={onNew} />
      </MemoryRouter>,
    );

  it('shows the empty state with a way forward', () => {
    show([]);
    expect(screen.getByRole('link', { name: 'Find a topic' })).toBeTruthy();
  });

  it('shows queue position, the council reason, and an Edit link only when editable', () => {
    show([
      item({ id: 'a', status: 'submitted', latest: { state: 'pending_review', reason: null }, position: 3 }),
      item({ id: 'b', latest: { state: 'changes_requested', reason: 'Add a source' } }),
      item({ id: 'c', status: 'rejected', latest: { state: 'rejected', reason: 'Off topic' } }),
    ]);
    expect(screen.getByText(/You are number 3 in line/)).toBeTruthy();
    expect(screen.getByText(/Add a source/)).toBeTruthy();
    expect(screen.getByText(/Off topic/)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Edit' })).toHaveLength(1);
  });

  it('offers a new version of an approved dossier and explains the old one stays live', () => {
    const onNew = vi.fn();
    show([item({ status: 'approved' })], onNew);
    expect(screen.getByText(/stays on the site until the new one is approved/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit a new version' }));
    expect(onNew).toHaveBeenCalledWith('d1');
  });
});
