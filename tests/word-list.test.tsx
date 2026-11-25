import { cleanup, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordList } from '../src/app/components/vocab/WordList';

afterEach(cleanup);

describe('the vocabulary word list', () => {
  it('is a list: a word is an item, a group is an item holding a list of its words, and the buttons keep their names', () => {
    render(
      <WordList
        groups={[
          { key: 'perro', words: [{ word: 'perro', level: 0 }] },
          { key: 'casa', words: [{ word: 'casa', level: 1 }, { word: 'casas', level: 2 }] },
        ]}
        counts={null}
        expanded="perro"
        onExpand={vi.fn()}
        onCycle={vi.fn()}
        onMark={vi.fn()}
        detail={(word) => <div class="vb-detail">{word} detail</div>}
      />,
    );
    const [outer, inner] = screen.getAllByRole('list');
    const items = within(outer!).getAllByRole('listitem').filter((item) => item.parentElement === outer);
    expect(items).toHaveLength(2);
    // The open word's detail is inside its item.
    expect(within(items[0]!).getByText('perro detail')).toBeTruthy();
    expect(within(inner!).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Status of casa: learning. Change' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mark the casa group as known' })).toBeTruthy();
  });
});
