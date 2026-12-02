import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '../../app/App';
import { NOTICE_KEY, PrivacyNotice } from './PrivacyNotice';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const wrap = () =>
  render(
    <MemoryRouter>
      <PrivacyNotice />
    </MemoryRouter>,
  );

describe('privacy notice', () => {
  it('links to Privacy and says only essential storage is used', () => {
    wrap();
    expect(screen.getByText(/only uses storage that the site needs/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /privacy notice/i }).getAttribute('href')).toBe('/privacy');
  });
  it('sets no cookie, and the only storage it writes is its own dismissal flag', () => {
    wrap();
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(document.cookie).toBe('');
    expect(Object.keys(window.localStorage)).toEqual([NOTICE_KEY]);
    expect(screen.queryByRole('region', { name: 'Privacy notice' })).toBeNull();
  });
  it('stays hidden once dismissed', () => {
    window.localStorage.setItem(NOTICE_KEY, '1');
    wrap();
    expect(screen.queryByRole('region', { name: 'Privacy notice' })).toBeNull();
  });
  it('is shown by the app shell and the app sets no cookie', () => {
    render(
      <MemoryRouter>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByRole('region', { name: 'Privacy notice' })).toBeTruthy();
    expect(document.cookie).toBe('');
  });
});
