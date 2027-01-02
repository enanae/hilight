import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeBackup, restoreBackup } from '../src/app/backup';
import { LevelBand } from '../src/app/components/word-panel/LevelBand';
import { MarksTab } from '../src/app/components/settings/MarksTab';
import { levels, placedMessage, toasts } from '../src/app/state';
import { removeReaderLevel, restoreLevel } from '../src/app/word-levels';
import { DEFAULT_LEVELS, parseLevels, type LevelConfig } from '../src/levels/config';
import { wordSpans } from '../src/reader/highlighter';
import { createReader } from '../src/reader/reader';
import type { Book, Level, Section } from '../src/types';
import { createVocabulary, vocabulary } from '../src/vocab/vocabulary';
import { pressesAreDeliberate } from './support/deliberate-press';

const FOUR: LevelConfig = parseLevels([
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
]);

afterEach(() => {
  cleanup();
  levels.value = DEFAULT_LEVELS;
  localStorage.clear();
  toasts.value = [];
});

describe('the reader with the reader\'s levels', () => {
  const book: Book = {
    title: 'T',
    author: 'A',
    language: 'en',
    toc: [],
    sectionCount: 1,
    section: async (index): Promise<Section> => ({ index, html: '<p>one two three four five</p>', css: '' }),
    textBlocks: async () => ['one two three four five'],
    resolve: () => null,
    close: () => {},
  };

  async function open(config: LevelConfig, saved: [string, Level][]) {
    const vocab = createVocabulary();
    await vocab.set('en', saved.map(([word, level]) => ({ word, level })));
    const setting = signal(config);
    const reader = createReader({ vocabulary: vocab, onDefine: () => {}, levels: setting });
    const scroller = document.createElement('div');
    const host = document.createElement('div');
    scroller.append(host);
    document.body.append(scroller);
    const detach = reader.mount({ scroller, host });
    await reader.open(book, 'en');
    const span = (text: string) => wordSpans(host.shadowRoot!.querySelector('.book-content')!).find((s) => s.textContent === text)!;
    // The database is shared by the tests of this file: the words go back to unknown.
    const done = async () => {
      detach();
      scroller.remove();
      await vocab.set('en', ['one', 'two', 'three', 'four', 'five'].map((word) => ({ word, level: 0 as const })));
    };
    return { reader, vocab, setting, span, done };
  }

  it('moves a clicked word through every level in order', async () => {
    const { reader, span, done } = await open(FOUR, []);
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      await reader.setLevel(span('one'), reader.levelAfter(span('one')));
      seen.push(span('one').dataset.level!);
    }
    expect(seen).toEqual(['1', '3', '2', '0']);
    await done();
  });

  it('counts words by the level they are shown as, and recounts when the levels change', async () => {
    const { reader, setting, done } = await open(FOUR, [['one', 1], ['two', 3], ['three', 3], ['four', 2], ['five', 5]]);
    // "five" is at 5, which this configuration lacks: shown, and counted, as 3.
    expect(reader.counts.value).toEqual({ 0: 0, 1: 1, 3: 3, 2: 1 });
    setting.value = DEFAULT_LEVELS;
    expect(reader.counts.value).toEqual({ 0: 0, 1: 4, 2: 1 });
    await done();
  });

  it('"Mark known" changes only unknown words, keeping every reader-defined level and an id it does not have', async () => {
    const { reader, vocab, done } = await open(FOUR, [['one', 1], ['two', 3], ['five', 5]]);
    const { previous, kept } = await reader.markSectionKnown();
    expect(previous.map((p) => p.word).sort()).toEqual(['four', 'three']);
    expect(kept).toBe(3);
    expect(vocab.level('en', 'two')).toBe(3);
    expect(vocab.level('en', 'five')).toBe(5);
    await done();
  });
});

describe('saved words at levels 3 to 5', () => {
  it('are imported, exported and kept through a backup with the configuration', async () => {
    const stored = await vocabulary.importRows([
      { language: 'es', word: 'mesa', level: 3 },
      { language: 'es', word: 'silla', level: 4 },
      { language: 'es', word: 'puerta', level: 5 },
    ]);
    expect(stored).toBe(3);
    levels.value = FOUR;
    const backup = await makeBackup();
    expect(backup.words).toEqual(expect.arrayContaining([{ language: 'es', word: 'silla', level: 4 }]));
    expect(backup.settings.levels).toEqual(FOUR);

    levels.value = DEFAULT_LEVELS;
    await vocabulary.set('es', [{ word: 'silla', level: 0 }]);
    const summary = await restoreBackup(JSON.parse(JSON.stringify(backup)));
    expect(summary.settings).toBeGreaterThan(0);
    expect(levels.value).toEqual(FOUR);
    expect(vocabulary.level('es', 'silla')).toBe(4);
    await vocabulary.set('es', ['mesa', 'silla', 'puerta'].map((word) => ({ word, level: 0 as const })));
  });

  it('a backup with a configuration that is not one restores the words and leaves the levels', async () => {
    levels.value = FOUR;
    await restoreBackup({ app: 'hilight', backup: 1, created: '', words: [], settings: { levels: [{ id: 9 }] } });
    expect(levels.value).toEqual(FOUR);
  });
});

describe('removing a level that has words', () => {
  it('moves them in every language, with one undo that brings the words and the level back', async () => {
    levels.value = FOUR;
    await vocabulary.set('es', [{ word: 'mesa', level: 3 }, { word: 'casa', level: 1 }]);
    await vocabulary.set('fr', [{ word: 'table', level: 3 }]);
    await removeReaderLevel(3, 1);
    expect(levels.value.map((l) => l.id)).toEqual([0, 1, 2]);
    expect(vocabulary.level('es', 'mesa')).toBe(1);
    expect(vocabulary.level('fr', 'table')).toBe(1);
    // Said in the level list, where the level was (MA4), not as a toast.
    expect(toasts.value.find((t) => t.kind === 'undo')).toBeUndefined();
    const toast = placedMessage.value;
    expect(toast?.place).toBe('level-list');
    expect(toast?.message).toBe('Removed level “Useful nouns” and moved 2 words (1 Spanish and 1 French) back to Learning');
    placedMessage.value = null;
    await toast!.undo!();
    expect(levels.value).toEqual(FOUR);
    expect(vocabulary.level('es', 'mesa')).toBe(3);
    expect(vocabulary.level('fr', 'table')).toBe(3);
    expect(vocabulary.level('es', 'casa')).toBe(1);
    await vocabulary.set('es', [{ word: 'mesa', level: 0 }, { word: 'casa', level: 0 }]);
    await vocabulary.set('fr', [{ word: 'table', level: 0 }]);
  });

  it('a level comes back at its place unless its id is taken', () => {
    const removed = FOUR[2]!;
    expect(restoreLevel(DEFAULT_LEVELS, removed, 2)).toEqual(FOUR);
    expect(restoreLevel(FOUR, removed, 2)).toBe(FOUR);
  });
});

describe('the interface with the reader\'s levels', () => {
  beforeEach(() => {
    levels.value = FOUR;
  });

  it('the level row names every level, in order, in its mark, the current one pressed', () => {
    const choose = vi.fn();
    render(<LevelBand label="Word level" keys={false} current={5} onChoose={choose} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Unknown', 'Learning', 'Useful nouns', 'Known']);
    expect(buttons.map((b) => b.querySelector('.level-mark')?.getAttribute('data-level'))).toEqual(['0', '1', '3', '2']);
    // 5 is not configured: shown as 3.
    expect(buttons[2]!.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(buttons[2]!);
    expect(choose).toHaveBeenCalledWith(3);
  });

  it('a renamed level appears by its new name', () => {
    levels.value = FOUR.map((l) => (l.id === 1 ? { ...l, name: 'Nouns' } : l));
    render(<LevelBand label="Word level" keys={false} current={0} onChoose={() => {}} />);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Unknown', 'Nouns', 'Useful nouns', 'Known']);
  });

  describe('Settings → Try on your book → Marks', () => {
    const cards = () => [...document.querySelectorAll('.level-card')].map((card) => card.getAttribute('aria-label'));

    it('shows each level as a card, in order; only the levels between unknown and known can be moved or removed', () => {
      render(<MarksTab />);
      expect(cards()).toEqual(['Unknown', 'Learning', 'Useful nouns', 'Known']);
      expect(screen.getAllByRole('button', { name: /^Remove the level / }).map((b) => b.getAttribute('aria-label'))).toEqual([
        'Remove the level Learning',
        'Remove the level Useful nouns',
      ]);
      expect(screen.getAllByRole('button', { name: /^Move / })).toHaveLength(2);
      expect(screen.getByRole('button', { name: '+ Add a level before Known' })).toBeTruthy();
    });

    it('opens a card to rename it and change its mark and colour, applied at once; another card opens on its own', () => {
      render(<MarksTab />);
      fireEvent.click(screen.getByRole('button', { name: 'Change Learning' }));
      expect(screen.getByRole('button', { name: 'Change Learning' }).getAttribute('aria-expanded')).toBe('true');
      fireEvent.input(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Verbs ' } });
      expect(levels.value[1]!.name).toBe('Verbs');
      fireEvent.click(screen.getByRole('radio', { name: 'Underline' }));
      expect(levels.value[1]!.style).toBe('underline');
      fireEvent.click(screen.getByRole('radio', { name: 'Teal' }));
      expect(levels.value[1]!.color).toBe('teal');
      // Opening Known leaves Learning open above it: closing it would pull "Change Known" up from under the finger.
      fireEvent.click(screen.getByRole('button', { name: 'Change Known' }));
      expect(screen.getAllByRole<HTMLInputElement>('textbox', { name: 'Name' }).map((box) => box.value)).toEqual(['Verbs ', 'Known']);
      fireEvent.click(screen.getByRole('button', { name: 'Change Verbs' }));
      expect(screen.getAllByRole<HTMLInputElement>('textbox', { name: 'Name' }).map((box) => box.value)).toEqual(['Known']);
    });

    it('moves a level with the arrow keys on its handle, and resets to the defaults', () => {
      render(<MarksTab />);
      fireEvent.keyDown(screen.getByRole('button', { name: /^Move Learning/ }), { key: 'ArrowDown' });
      expect(levels.value.map((l) => l.id)).toEqual([0, 3, 1, 2]);
      fireEvent.click(screen.getByRole('button', { name: 'Reset levels to the defaults' }));
      expect(levels.value).toBe(DEFAULT_LEVELS);
    });

    it('asks before removing a level, says where its words go, and Keep it leaves it', async () => {
      await vocabulary.set('es', [{ word: 'mesa', level: 3 }]);
      render(<MarksTab />);
      fireEvent.click(screen.getByRole('button', { name: 'Remove the level Useful nouns' }));
      const question = screen.getByRole('alertdialog', { name: 'Remove Useful nouns?' });
      await waitFor(() => expect(question.textContent).toContain('Its 1 word goes back to Learning.'));
      expect(question.textContent).not.toMatch(/can't be undone|for good/);
      fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(levels.value).toHaveLength(4);
      fireEvent.click(screen.getByRole('button', { name: 'Remove the level Useful nouns' }));
      await waitFor(() => expect((screen.getByRole<HTMLButtonElement>('button', { name: 'Remove level' })).disabled).toBe(false));
      pressesAreDeliberate();
      await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Remove level' })));
      await waitFor(() => expect(levels.value.map((l) => l.id)).toEqual([0, 1, 2]));
      expect(vocabulary.level('es', 'mesa')).toBe(1);
      await vocabulary.set('es', [{ word: 'mesa', level: 0 }]);
    });

    it('adds a level before known, up to four between unknown and known', async () => {
      render(<MarksTab />);
      await act(async () => void fireEvent.click(screen.getByRole('button', { name: '+ Add a level before Known' })));
      await waitFor(() => expect(levels.value).toHaveLength(5));
      await act(async () => void fireEvent.click(screen.getByRole('button', { name: '+ Add a level before Known' })));
      await waitFor(() => expect(levels.value).toHaveLength(6));
      expect(screen.queryByRole('button', { name: /Add a level/ })).toBeNull();
      expect(levels.value.map((l) => l.name)).toEqual(['Unknown', 'Learning', 'Useful nouns', 'New level', 'New level 2', 'Known']);
    });
  });
});
