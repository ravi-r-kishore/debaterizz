import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { addChild, validateChild } from './addChild';
import { AddChildPage } from './AddChildPage';

afterEach(cleanup);

const good = { displayName: 'Test Kid', grade: 5, school: '', username: 'test_kid5', password: 'longenough1' };
const fnDb = (result: { data: unknown; error: unknown }) => ({ functions: { invoke: vi.fn().mockResolvedValue(result) } });
const httpError = (status: number, body: unknown = {}) => ({
  context: { status, json: async () => body },
});

describe('validateChild', () => {
  it('accepts Grades 5 to 12 and the username rules', () => {
    expect(validateChild(good)).toEqual({});
    expect(validateChild({ ...good, grade: 12 })).toEqual({});
  });
  it('flags every bad field', () => {
    expect(Object.keys(validateChild({ displayName: '', grade: 4, school: 'x'.repeat(81), username: 'a!', password: 'short' })).sort()).toEqual(
      ['displayName', 'grade', 'password', 'school', 'username'],
    );
    expect(validateChild({ ...good, grade: null }).grade).toBeTruthy();
  });
});

describe('addChild', () => {
  it('sends the form to create-child with a lower-case username', async () => {
    const db = fnDb({ data: { childId: 'c1' }, error: null });
    expect(await addChild(db as never, { ...good, username: 'Test_Kid5' })).toEqual({ ok: true, childId: 'c1' });
    expect(db.functions.invoke).toHaveBeenCalledWith('create-child', {
      body: { displayName: 'Test Kid', grade: 5, school: '', username: 'test_kid5', password: 'longenough1' },
    });
  });
  it('maps a taken username, the child limit and other errors', async () => {
    expect(await addChild(fnDb({ data: null, error: httpError(409) }) as never, good)).toEqual({ ok: false, reason: 'taken' });
    expect(
      await addChild(fnDb({ data: null, error: httpError(403, { error: 'You have reached the limit for children on one account.' }) }) as never, good),
    ).toEqual({ ok: false, reason: 'limit' });
    expect(await addChild(fnDb({ data: null, error: httpError(403, { error: 'Only a registered parent' }) }) as never, good)).toEqual({
      ok: false,
      reason: 'not_parent',
    });
    expect(await addChild(fnDb({ data: null, error: httpError(500) }) as never, good)).toEqual({ ok: false, reason: 'error' });
  });
});

describe('AddChildPage', () => {
  const fill = () => {
    fireEvent.change(screen.getByLabelText(/first name or nickname/), { target: { value: 'Test Kid' } });
    fireEvent.change(screen.getByLabelText('Grade'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Username for logging in'), { target: { value: 'test_kid5' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'longenough1' } });
  };
  it('checks the form before sending anything', () => {
    const db = fnDb({ data: { childId: 'c1' }, error: null });
    render(<MemoryRouter><AddChildPage db={db as never} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Add child' }));
    expect(screen.getAllByRole('alert').length).toBe(4);
    expect(db.functions.invoke).not.toHaveBeenCalled();
  });
  it('shows the next steps after adding, with a link to give consent', async () => {
    render(<MemoryRouter><AddChildPage db={fnDb({ data: { childId: 'c1' }, error: null }) as never} /></MemoryRouter>);
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Add child' }));
    expect(await screen.findByRole('heading', { name: 'Test Kid is added' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /children’s page/ }).getAttribute('href')).toBe('/parent');
  });
  it('says so when the username is taken', async () => {
    render(<MemoryRouter><AddChildPage db={fnDb({ data: null, error: httpError(409) }) as never} /></MemoryRouter>);
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Add child' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/username is taken/);
  });
});
