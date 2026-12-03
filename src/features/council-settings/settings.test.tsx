import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { cleanDomain, parseSettings, valueError } from './settings';
import { SettingsView } from './SettingsView';

afterEach(cleanup);

const raw = [
  { key: 'chat_slow_mode_seconds', label: 'Chat slow mode', value: 0, min_val: 0, max_val: 60, default_val: 0 },
  { key: 'xp_speak', label: 'XP for speaking', value: 20, min_val: 0, max_val: 50, default_val: 20 },
];
const settings = parseSettings(raw);

function setup(canAct = true) {
  const onSave = vi.fn().mockResolvedValue(true);
  const onAddWord = vi.fn().mockResolvedValue(true);
  const onAddDomain = vi.fn().mockResolvedValue(true);
  render(<SettingsView settings={settings} words={['spam']} domains={[]} canAct={canAct} onSave={onSave} onAddWord={onAddWord} onAddDomain={onAddDomain} />);
  return { onSave, onAddWord, onAddDomain };
}

describe('council settings', () => {
  it('checks the limits and the slow-mode gap before sending', () => {
    expect(valueError(settings[1]!, 51)).toBe(true);
    expect(valueError(settings[1]!, -1)).toBe(true);
    expect(valueError(settings[1]!, 25)).toBe(false);
    expect(valueError(settings[0]!, 3)).toBe(true);
    expect(valueError(settings[0]!, 0)).toBe(false);
    expect(valueError(settings[0]!, 5)).toBe(false);
  });
  it('turns a pasted link into a plain domain', () => {
    expect(cleanDomain(' HTTPS://Bad.Example/page?x=1 ')).toBe('bad.example');
  });
  it('saves a value', async () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByLabelText('XP for speaking'), { target: { value: '30' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1]!);
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('xp_speak', 30));
    expect(await screen.findByText('Saved.')).toBeTruthy();
  });
  it('disables Save for a value outside the limits', () => {
    setup();
    fireEvent.change(screen.getByLabelText('XP for speaking'), { target: { value: '99' } });
    expect((screen.getAllByRole('button', { name: 'Save' })[1] as HTMLButtonElement).disabled).toBe(true);
  });
  it('adds a word and shows the existing list; there is no remove button', async () => {
    const { onAddWord } = setup();
    expect(screen.getByText('spam')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /remove|delete/i })).toBeNull();
    fireEvent.change(screen.getByLabelText('Word to add'), { target: { value: 'badword' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add word' }));
    await waitFor(() => expect(onAddWord).toHaveBeenCalledWith('badword'));
  });
  it('is read-only without the authenticator app', () => {
    setup(false);
    expect((screen.getByLabelText('XP for speaking') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByRole('note').textContent).toMatch(/authenticator/);
  });
});
