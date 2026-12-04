import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ExtrasPanel, type ExtrasPanelProps } from './ExtrasPanel';
import { AuthorFeedback } from './AuthorFeedback';
import { extrasStrings as x } from './extrasStrings';

afterEach(cleanup);

function setup(over: Partial<ExtrasPanelProps> = {}) {
  const props: ExtrasPanelProps = {
    type: 'dossier',
    body: 'Teh case for the motion.',
    comments: [],
    disabled: false,
    onComment: vi.fn(),
    onFixTypos: vi.fn(),
    onEscalate: vi.fn(),
    ...over,
  };
  render(<ExtrasPanel {...props} />);
  return props;
}

describe('ExtrasPanel', () => {
  it('sends a comment with its section', async () => {
    const p = setup();
    fireEvent.change(screen.getByLabelText(x.commentSection), { target: { value: 'Weighing' } });
    fireEvent.change(screen.getByLabelText(x.commentBody), { target: { value: 'Please add a comparison.' } });
    fireEvent.click(screen.getByRole('button', { name: x.commentSend }));
    await waitFor(() => expect(p.onComment).toHaveBeenCalledWith('Weighing', 'Please add a comparison.'));
  });

  it('does not send an empty comment', () => {
    const p = setup();
    fireEvent.click(screen.getByRole('button', { name: x.commentSend }));
    expect(p.onComment).not.toHaveBeenCalled();
    expect(screen.getByText(x.commentNeeded)).toBeTruthy();
  });

  it('shows earlier comments as text', () => {
    setup({ comments: [{ id: 1, section: 'Weighing', body: '<b>x</b> add more', isMine: true }] });
    expect(screen.getByText(/add more/).textContent).toContain('<b>x</b>');
  });

  it('fix typos sends the edited text, and only when it changed', async () => {
    const p = setup();
    fireEvent.click(screen.getByRole('button', { name: x.fixOpen }));
    fireEvent.click(screen.getByRole('button', { name: x.fixSave }));
    expect(p.onFixTypos).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(x.fixLabel), { target: { value: 'The case for the motion.' } });
    fireEvent.click(screen.getByRole('button', { name: x.fixSave }));
    await waitFor(() => expect(p.onFixTypos).toHaveBeenCalledWith('The case for the motion.'));
  });

  it('only dossiers get comments and fix typos', () => {
    setup({ type: 'motion' });
    expect(screen.queryByLabelText(x.commentBody)).toBeNull();
    expect(screen.queryByRole('button', { name: x.fixOpen })).toBeNull();
    expect(screen.getByRole('button', { name: x.escalateOpen })).toBeTruthy();
  });

  it('escalate needs a note', async () => {
    const p = setup();
    fireEvent.click(screen.getByRole('button', { name: x.escalateOpen }));
    fireEvent.click(screen.getByRole('button', { name: x.escalateSend }));
    expect(p.onEscalate).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(x.escalateLabel), { target: { value: 'Not sure about the source.' } });
    fireEvent.click(screen.getByRole('button', { name: x.escalateSend }));
    await waitFor(() => expect(p.onEscalate).toHaveBeenCalledWith('Not sure about the source.'));
  });

  it('is switched off for own items and when another member holds it', () => {
    setup({ disabled: true });
    expect((screen.getByRole('button', { name: x.escalateOpen }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: x.commentSend }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('AuthorFeedback', () => {
  it('shows comments without any reviewer name, in kind words', () => {
    render(
      <AuthorFeedback
        feedback={[{ section: 'Weighing', body: 'Add a comparison.', createdAt: '2026-01-01T00:00:00Z' }]}
        onUndo={vi.fn()}
      />,
    );
    expect(screen.getByText(/Add a comparison/)).toBeTruthy();
    expect(screen.getByText(x.feedbackIntro)).toBeTruthy();
  });

  it('undo calls the server and reports kindly if there was nothing to undo', async () => {
    const onUndo = vi.fn().mockRejectedValue(new Error('no'));
    render(<AuthorFeedback feedback={[]} onUndo={onUndo} />);
    fireEvent.click(screen.getByRole('button', { name: x.undoEdit }));
    await waitFor(() => expect(onUndo).toHaveBeenCalled());
    expect(await screen.findByText(x.undoNothing)).toBeTruthy();
  });

  it('undo success says it was put back', async () => {
    render(<AuthorFeedback feedback={[]} onUndo={vi.fn().mockResolvedValue(undefined)} />);
    fireEvent.click(screen.getByRole('button', { name: x.undoEdit }));
    expect(await screen.findByText(x.undoDone)).toBeTruthy();
  });
});
