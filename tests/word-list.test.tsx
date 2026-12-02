import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordList } from '../src/app/components/vocab/WordList';
import type { WordGroup } from '../src/vocab/groups';

afterEach(cleanup);

const GROUPS: WordGroup[] = [
  { key: 'perro', words: [{ word: 'perro', level: 0 }] },
  { key: 'casa', words: [{ word: 'casa', level: 1 }, { word: 'casas', level: 1 }, { word: 'casita', level: 1 }, { word: 'casona', level: 1 }, { word: 'caserío', level: 1 }, { word: 'casucha', level: 1 }] },
];

function renderList(open: string | null, onToggle = vi.fn()) {
  return render(
    <WordList groups={GROUPS} language="es" levelOf={(group) => group.words[0]!.level} open={open} onToggle={onToggle} peek={(group) => <div class="vb-peek">{group.key} peek</div>} hasNote={() => false} />,
  );
}

describe('the vocabulary word list', () => {
  it('is a list with a row per dictionary word, and the open row holds its peek', () => {
    renderList('perro');
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText('perro peek')).toBeTruthy();
    expect(items[0]!.querySelector('.vb-row-btn')?.getAttribute('aria-expanded')).toBe('true');
    expect(items[1]!.querySelector('.vb-row-btn')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('shows a row\'s forms met, four of them and how many more, each wearing its level\'s mark', () => {
    renderList(null);
    const forms = document.querySelector('[data-word="casa"] .vb-row-forms')!;
    expect(forms.textContent).toBe('casa, casas, casita, casona, and 2 more');
    expect(forms.querySelectorAll('.level-mark[data-level="1"]')).toHaveLength(4);
    // A word met in one form only has no forms line.
    expect(document.querySelector('[data-word="perro"] .vb-row-forms')).toBeNull();
  });

  it('opens a row\'s peek when the row is tapped', () => {
    const onToggle = vi.fn();
    renderList(null, onToggle);
    fireEvent.click(screen.getByText('casa', { selector: '.vb-row-word' }).closest('button')!);
    expect(onToggle).toHaveBeenCalledWith('casa');
  });
});
