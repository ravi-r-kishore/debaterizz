import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { discardDraft, getDiff, getDocument, listVersions, publishDraft, saveDraft } from './api';
import { LegalEditor, type LegalActions } from './LegalEditor';
import { legalStrings as s } from './strings';

afterEach(cleanup);

const actions = (over: Partial<LegalActions> = {}): LegalActions => ({
  kind: 'privacy',
  versions: [{ version: 2, status: 'draft', material: false, drafted_at: '2026-12-02', published_at: null, mine: false }],
  initialBody: 'Line one\nLine two',
  diff: [{ change: 'added', line_no: 2, line: 'Line two' }],
  onKind: vi.fn(),
  onSave: vi.fn().mockResolvedValue(true),
  onDiscard: vi.fn().mockResolvedValue(true),
  onPublish: vi.fn().mockResolvedValue(true),
  ...over,
});

describe('api', () => {
  it('uses the right server functions', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    const c = { rpc } as never;
    await listVersions(c, 'privacy');
    expect(rpc).toHaveBeenCalledWith('legal_versions', { p_kind: 'privacy' });
    await getDocument(c, 'privacy', 2);
    expect(rpc).toHaveBeenCalledWith('legal_get', { p_kind: 'privacy', p_version: 2 });
    await getDiff(c, 'privacy', 1, 2);
    expect(rpc).toHaveBeenCalledWith('legal_diff', { p_kind: 'privacy', p_from: 1, p_to: 2 });
    await saveDraft(c, 'parent_consent', 'text', true);
    expect(rpc).toHaveBeenCalledWith('legal_draft_save', { p_kind: 'parent_consent', p_body: 'text', p_material: true });
    await discardDraft(c, 'privacy');
    expect(rpc).toHaveBeenCalledWith('legal_discard_draft', { p_kind: 'privacy' });
    await publishDraft(c, 'privacy');
    expect(rpc).toHaveBeenCalledWith('legal_publish', { p_kind: 'privacy' });
  });
  it('gives empty or false on errors', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await listVersions({ rpc } as never, 'privacy')).toEqual([]);
    expect(await publishDraft({ rpc } as never, 'privacy')).toBe(false);
  });
});

describe('LegalEditor', () => {
  it('labels the text as a draft until a human has written it', () => {
    render(<LegalEditor {...actions()} />);
    expect(screen.getByText(s.draftNotice)).toBeTruthy();
  });
  it('lets the other adult publish and shows the diff in words', async () => {
    const a = actions();
    render(<LegalEditor {...a} />);
    expect(screen.getByText(s.diffLine('added', 2, 'Line two'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: s.publish }));
    await waitFor(() => expect(a.onPublish).toHaveBeenCalled());
  });
  it('disables Publish for the adult who wrote the draft', () => {
    render(<LegalEditor {...actions({ versions: [{ version: 2, status: 'draft', material: false, drafted_at: '2026-12-02', published_at: null, mine: true }] })} />);
    expect((screen.getByRole('button', { name: s.publish }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(s.waitForOther)).toBeTruthy();
  });
  it('saves the draft text and the material flag for parent consent', async () => {
    const a = actions({ kind: 'parent_consent', versions: [] , initialBody: '', diff: [] });
    render(<LegalEditor {...a} />);
    fireEvent.change(screen.getByLabelText(s.bodyLabel), { target: { value: 'New consent text' } });
    fireEvent.click(screen.getByLabelText(s.materialLabel));
    fireEvent.click(screen.getByRole('button', { name: s.saveDraft }));
    await waitFor(() => expect(a.onSave).toHaveBeenCalledWith('New consent text', true));
  });
  it('hides the material flag for other documents and refuses empty text', () => {
    const a = actions({ versions: [], initialBody: '', diff: [] });
    render(<LegalEditor {...a} />);
    expect(screen.queryByLabelText(s.materialLabel)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: s.saveDraft }));
    expect(a.onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe(s.needText);
  });
  it('discards a draft', async () => {
    const a = actions();
    render(<LegalEditor {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.discard }));
    await waitFor(() => expect(a.onDiscard).toHaveBeenCalled());
  });
});
