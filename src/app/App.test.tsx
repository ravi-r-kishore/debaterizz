import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import { AppRoutes } from './App';

it('shows the headline as the one h1 on the home page', () => {
  render(
    <MemoryRouter>
      <AppRoutes />
    </MemoryRouter>,
  );
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Pick a side. Win the room.');
});
