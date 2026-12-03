import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Feedback } from './Feedback';

afterEach(cleanup);

describe('Feedback', () => {
  it('shows scores, total and the judge note', () => {
    render(
      <Feedback
        items={[
          { debateId: 'd1', motion: 'This house would ban homework', style: 30, content: 32, strategy: 15, feedback: 'Great rebuttals' },
        ]}
      />,
    );
    expect(screen.getByRole('heading', { name: 'This house would ban homework' })).toBeTruthy();
    expect(screen.getByText('77/100')).toBeTruthy();
    expect(screen.getByText(/Great rebuttals/)).toBeTruthy();
  });
  it('is kind when empty', () => {
    render(<Feedback items={[]} />);
    expect(screen.getByText(/No feedback yet/)).toBeTruthy();
  });
});
