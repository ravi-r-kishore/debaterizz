import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { groupInsights, parseInsights, valueText } from './insights';
import { InsightsView } from './InsightsView';

afterEach(cleanup);

const raw = [
  { date: '2026-12-03', metric: 'students_registered', band: 'junior', value: 6, small: false },
  { date: '2026-12-03', metric: 'students_registered', band: 'senior', value: 0, small: true },
  { date: '2026-12-03', metric: 'review_oldest_hours', band: null, value: 30, small: false },
  { date: '2026-12-03', metric: 'brand_new_metric', band: null, value: 9, small: false },
];

describe('Insights', () => {
  it('shows a small count as "fewer than 5", never a number, even if a number arrives', () => {
    const rows = parseInsights([{ ...raw[1], value: 3 }]);
    expect(rows[0].value).toBeNull();
    expect(valueText(rows[0])).toBe('fewer than 5');
  });
  it('drops anything that looks like a person: only known fields are kept', () => {
    const rows = parseInsights([{ ...raw[0], user_id: 'abc', display_name: 'Ravi' }]);
    expect(Object.keys(rows[0]).sort()).toEqual(['band', 'date', 'metric', 'small', 'value']);
  });
  it('groups metrics and keeps unknown ones under Other', () => {
    const groups = groupInsights(parseInsights(raw));
    expect(groups.map((g) => g.id)).toEqual(['reach', 'review', 'other']);
  });
  it('renders values with units and the band', () => {
    render(<InsightsView rows={parseInsights(raw)} />);
    expect(screen.getByText('6')).toBeTruthy();
    expect(screen.getByText('30 h')).toBeTruthy();
    expect(screen.getByText('fewer than 5')).toBeTruthy();
    expect(screen.getByText(/Junior/)).toBeTruthy();
  });
  it('says so when there are no numbers yet', () => {
    render(<InsightsView rows={[]} />);
    expect(screen.getByText(/No numbers yet/)).toBeTruthy();
  });
});
