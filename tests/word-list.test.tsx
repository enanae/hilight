import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordList } from '../src/app/components/vocab/WordList';
import type { WordGroup } from '../src/vocab/groups';

afterEach(cleanup);

const GROUPS: WordGroup[] = [
  { key: 'perro', words: [{ word: 'perro', level: 0 }] },
  { key: 'casa', words: [{ word: 'casa', level: 1 }, { word: 'casas', level: 1 }, { word: 'casita', level: 1 }] },
];

function renderList(onOpen = vi.fn(), timesOf?: (group: WordGroup) => number) {
  return render(<WordList groups={GROUPS} language="es" levelOf={(group) => group.words[0]!.level} onOpen={onOpen} hasNote={() => false} {...(timesOf && { timesOf })} />);
}

describe('the vocabulary word list (story VT4)', () => {
  it('is a list with one row per dictionary word, each one line, without a line of forms', () => {
    renderList();
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(document.querySelector('.vb-row-forms')).toBeNull();
    expect(items[1]!.querySelector('.level-mark[data-level="1"]')?.textContent).toBe('casa');
  });

  it('opens the word when its row is tapped', () => {
    const onOpen = vi.fn();
    renderList(onOpen);
    fireEvent.click(document.querySelector('[data-key="casa"] .vb-row-btn')!);
    expect(onOpen).toHaveBeenCalledWith('casa');
  });

  it('says how often a word comes up in Most frequent, and not otherwise', () => {
    renderList(vi.fn(), (group) => (group.key === 'casa' ? 46 : 1));
    expect(document.querySelector('[data-key="casa"] .vb-row-times')?.textContent).toBe('46 times');
    expect(document.querySelector('[data-key="perro"] .vb-row-times')?.textContent).toBe('1 time');
    cleanup();
    renderList();
    expect(document.querySelector('.vb-row-times')).toBeNull();
  });
});
