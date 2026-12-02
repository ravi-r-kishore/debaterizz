import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { App } from './App';

it('shows the app name as the one h1', () => {
  render(<App />);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('DebateRizz');
});
