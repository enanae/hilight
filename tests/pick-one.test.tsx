import { cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PickOne } from '../src/app/components/PickOne';

afterEach(cleanup);

const SIZES = [6, 12, 20].map((n) => ({ value: n, label: String(n) }));

describe('a pick-one row', () => {
  it('is one named group of buttons with the chosen one pressed', () => {
    const { getByRole, getAllByRole } = render(<PickOne label="How many words" options={SIZES} value={12} onChange={() => {}} />);
    const row = getByRole('group', { name: 'How many words' });
    expect(row.className).toBe('joined-row');
    expect(getAllByRole('button').map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
    expect(row.querySelectorAll('.cell-label')).toHaveLength(3);
  });

  it('applies the choice pressed', () => {
    const onChange = vi.fn();
    const { getByRole } = render(<PickOne label="How many words" options={SIZES} value={12} onChange={onChange} />);
    fireEvent.click(getByRole('button', { name: '20' }));
    expect(onChange).toHaveBeenCalledWith(20);
  });

  it('can be named by a heading, stacked as a column with detail lines, and carry classes, titles and a language', () => {
    const { getByRole } = render(
      <>
        <h3 id="which">Which words</h3>
        <PickOne
          labelledBy="which"
          column
          class="sort-sources"
          lang="es"
          options={[{ value: 'a', label: 'Aa', detail: <span class="detail">More</span>, class: 'own', title: 'Learning' }]}
          value={null}
          onChange={() => {}}
        />
      </>,
    );
    const row = getByRole('group', { name: 'Which words' });
    expect(row.className).toBe('joined-row joined-column sort-sources');
    expect(row.getAttribute('lang')).toBe('es');
    const cell = row.querySelector('button')!;
    expect(cell.className).toBe('own');
    expect(cell.title).toBe('Learning');
    expect(cell.getAttribute('aria-pressed')).toBe('false');
    expect(cell.querySelector('.detail')?.textContent).toBe('More');
  });
});
