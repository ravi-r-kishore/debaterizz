import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { gateState, parseAccess, stepsDone } from './access';
import { CouncilGateView, HandbookView, PracticeView, StartView } from './CouncilViews';

afterEach(cleanup);
const wrap = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);

const allSteps = { conduct: true, handbook: true, quiz: true, pledge: true };
const noSteps = { conduct: false, handbook: false, quiz: false, pledge: false };
const access = (over: Record<string, unknown> = {}) =>
  parseAccess({ is_council: true, mfa: true, area: true, can_act: true, steps: allSteps, ...over });

describe('council access parsing', () => {
  it('says no to anything odd', () => {
    expect(parseAccess(null).area).toBe(false);
    expect(parseAccess('yes').area).toBe(false);
    expect(parseAccess({ area: 'true' }).area).toBe(false);
  });
  it('opens only when the server says so', () => {
    expect(gateState(access())).toBe('open');
    expect(gateState(access({ area: false, mfa: false }))).toBe('needs_authenticator');
    expect(gateState(access({ area: false, is_council: false, mfa: false }))).toBe('closed');
  });
  it('counts steps', () => {
    expect(stepsDone(access({ steps: noSteps }))).toBe(0);
    expect(stepsDone(access())).toBe(4);
  });
});

describe('council gate', () => {
  it('shows the strip, the student-view link and the content when open', () => {
    wrap(
      <CouncilGateView access={access()}>
        <p>inside</p>
      </CouncilGateView>,
    );
    expect(screen.getByText('Council view')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Switch to student view' }).getAttribute('href')).toBe('/me');
    expect(screen.getByText('inside')).toBeTruthy();
    expect(screen.queryByText(/read-only/)).toBeNull();
  });
  it('shows the read-only note before the first-login steps are done', () => {
    wrap(
      <CouncilGateView access={access({ can_act: false, steps: noSteps })}>
        <p>inside</p>
      </CouncilGateView>,
    );
    expect(screen.getByText(/read-only/)).toBeTruthy();
  });
  it('asks for the authenticator app and hides the content', () => {
    wrap(
      <CouncilGateView access={access({ area: false, mfa: false })}>
        <p>secret</p>
      </CouncilGateView>,
    );
    expect(screen.queryByText('secret')).toBeNull();
    expect(screen.getByRole('alert').textContent).toMatch(/authenticator/);
  });
  it('looks like a missing page to a non-council person', () => {
    wrap(
      <CouncilGateView access={access({ area: false, is_council: false, mfa: false })}>
        <p>secret</p>
      </CouncilGateView>,
    );
    expect(screen.queryByText('secret')).toBeNull();
    expect(screen.queryByText(/council|authenticator/i)).toBeNull();
  });
});

describe('first-login steps', () => {
  it('shows progress and lets each reading step be ticked', () => {
    const onStep = vi.fn();
    wrap(<StartView access={access({ steps: { ...noSteps, conduct: true } })} onStep={onStep} error={false} />);
    expect(screen.getByRole('status').textContent).toBe('1 of 4 steps done');
    fireEvent.click(screen.getAllByRole('button', { name: 'I have read it' })[0]!);
    expect(onStep).toHaveBeenCalledWith('handbook');
    fireEvent.click(screen.getByRole('button', { name: 'I accept the pledge' }));
    expect(onStep).toHaveBeenCalledWith('pledge');
  });
  it('has no tick button for the practice step (it is done from the practice page)', () => {
    wrap(<StartView access={access({ steps: noSteps })} onStep={vi.fn()} error={false} />);
    expect(screen.getByRole('link', { name: 'Open the practice queue' }).getAttribute('href')).toBe('/council/practice');
  });
  it('shows an error message', () => {
    wrap(<StartView access={access()} onStep={vi.fn()} error />);
    expect(screen.getByRole('alert')).toBeTruthy();
  });
});

describe('handbook and practice', () => {
  it('handbook is marked as a draft and has the always-escalate list', () => {
    wrap(<HandbookView done={false} onRead={vi.fn()} />);
    expect(screen.getByText(/Draft/)).toBeTruthy();
    expect(screen.getByText('Always escalate')).toBeTruthy();
  });
  it('practice tells you the usual answer and only lets you finish after all are tried', async () => {
    const onFinish = vi.fn();
    const items = [
      { id: '1', kind: 'approve', type: 'motion', title: 'One', body: 'b', expected: 'approve' as const, explanation: 'Fine.' },
      { id: '2', kind: 'reject', type: 'resource', title: 'Two', body: 'b', expected: 'reject' as const, explanation: 'Wall.' },
    ];
    wrap(<PracticeView items={items} finished={false} onFinish={onFinish} />);
    expect(screen.getByText(/made up/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'I have tried them all' })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Approve' })[0]!);
    expect(screen.getByText(/Matches the usual answer/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Approve' })[1]!);
    expect(screen.getByText(/The usual answer is different/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'I have tried them all' }));
    await waitFor(() => expect(onFinish).toHaveBeenCalled());
  });
});
