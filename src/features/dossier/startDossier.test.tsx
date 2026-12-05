import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { motionsWithoutDossier, StartDossier } from './StartDossier';
import { LibraryView } from './LibraryView';
import { Dashboard } from '../dashboard/Dashboard';

afterEach(cleanup);

const motions = [
  { id: 'm1', text: 'This house would ban homework' },
  { id: 'm2', text: 'This house would fund the arts' },
];

describe('motionsWithoutDossier', () => {
  it('drops motions the student already has a dossier for', () => {
    expect(motionsWithoutDossier(motions, [{ motion_id: 'm1' }]).map((m) => m.id)).toEqual(['m2']);
  });
});

describe('StartDossier', () => {
  it('lists the motions without a dossier and starts one on click', () => {
    const onStart = vi.fn();
    render(<StartDossier motions={motions} mine={[{ motion_id: 'm1' }]} onStart={onStart} />);
    expect(screen.queryByText('This house would ban homework')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /fund the arts/ }));
    expect(onStart).toHaveBeenCalledWith('m2');
  });
  it('says so when every approved motion already has a dossier', () => {
    render(<StartDossier motions={motions} mine={[{ motion_id: 'm1' }, { motion_id: 'm2' }]} onStart={vi.fn()} />);
    expect(screen.getByText(/already have a dossier for every/i)).toBeTruthy();
  });
});

const filters = { motion: null, level: null, side: null, verified: false, page: 1 };
const lib = (showMine: boolean) =>
  render(
    <MemoryRouter>
      <LibraryView items={[]} total={0} filters={filters} motions={[]} onChange={vi.fn()} showMine={showMine} />
    </MemoryRouter>,
  );

describe('library "My dossiers" link', () => {
  it('shows for students and mentors only', () => {
    lib(true);
    expect(screen.getByRole('link', { name: 'My dossiers' }).getAttribute('href')).toBe('/dossiers/mine');
    cleanup();
    lib(false);
    expect(screen.queryByRole('link', { name: 'My dossiers' })).toBeNull();
  });
});

describe('dashboard', () => {
  it('"Write a dossier" goes to My dossiers', () => {
    render(
      <MemoryRouter>
        <Dashboard nextDebate={null} xp={0} streakWeeks={0} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Write a dossier' }).getAttribute('href')).toBe('/dossiers/mine');
  });
});
