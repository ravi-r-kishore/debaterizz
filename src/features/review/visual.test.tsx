import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ReviewCard } from './ReviewCard';
import { DossierView } from '../dossier/DossierView';

afterEach(cleanup);

describe('T-138 council card', () => {
  it('is a card with big buttons and a one-line reason box', () => {
    const { container } = render(
      <ReviewCard type="motion" title="T" sentLabel="Sent" preview={<p>p</p>} onDecide={() => {}} />,
    );
    expect(container.querySelector('article.shadow-card')).toBeTruthy();
    for (const name of ['Approve', 'Request changes']) {
      expect(screen.getByRole('button', { name }).className).toMatch(/min-h-12/);
    }
    expect(container.querySelector('input[type="text"]')).toBeTruthy();
    expect(container.querySelector('textarea')).toBeNull();
  });
});

describe('T-138 dossier reader', () => {
  it('reads at 18 px and 720 px wide', () => {
    const { container } = render(<DossierView motion="M" body="Hello" authorName={null} facultyVerified={false} />);
    const a = container.querySelector('article')!;
    expect(a.className).toMatch(/max-w-\[720px\]/);
    expect(a.className).toMatch(/text-\[18px\]/);
  });
});
