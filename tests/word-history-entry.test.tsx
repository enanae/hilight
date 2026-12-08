import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryAnswer } from '../src/dictionary/word-history';
import { useWordHistory, WordHistory } from '../src/app/components/vocab/WordHistory';

/** The History tab as the word page shows it: there only once the word's history is found. */
function HistoryTab(props: { language: string; word: string; shownPartOfSpeech: string | null; onOpenWord(word: string): void }) {
  const history = useWordHistory(props.language, props.word, props.shownPartOfSpeech);
  return history ? <WordHistory history={history} language={props.language} word={props.word} onOpenWord={props.onOpenWord} /> : null;
}

const answers = new Map<string, HistoryAnswer>();
vi.mock('../src/dictionary/word-history', () => ({
  keptHistory: () => undefined,
  fetchWordHistory: async (_language: string, word: string) => answers.get(word) ?? { kind: 'none' },
}));
vi.mock('../src/app/components/vocab/meaning', () => ({
  useLookup: (_language: string, word: string) => (word === 'glauben' ? { ok: true, entry: { word, phonetic: '', definitions: [] } } : null),
  shortGloss: () => 'to believe',
}));

const group = (first: string, extra: Partial<{ more: boolean; steps: { language: string; word: string }[]; parts: { word: string }[] }>, partsOfSpeech = ['Verb']) => ({
  kind: 'found' as const,
  groups: [{ history: { first, more: false, steps: [], parts: [], ...extra }, partsOfSpeech }],
});

afterEach(() => {
  cleanup();
  answers.clear();
});

describe("a word's history in its History tab (WH3, Context tab option C)", () => {
  it('draws the steps back in time, oldest first, ending at the word, and links to the rest on Wiktionary', async () => {
    answers.set('hacer', group('From Old Spanish fazer, from Latin facere.', { more: true, steps: [{ language: 'Latin', word: 'facere' }, { language: 'Old Spanish', word: 'fazer' }] }));
    render(<HistoryTab language="es" word="hacer" shownPartOfSpeech="verb" onOpenWord={() => {}} />);
    await waitFor(() => expect(document.querySelectorAll('.vt-history-step')).toHaveLength(3));
    expect([...document.querySelectorAll('.vt-history-word')].map((w) => w.textContent)).toEqual(['facere', 'fazer', 'hacer']);
    expect([...document.querySelectorAll('.vt-history-language')].map((w) => w.textContent)).toEqual(['Latin', 'Old Spanish', 'Today']);
    // The drawing says it all: the sentence is not shown again.
    expect(document.querySelector('.vt-history-line')).toBeNull();
    expect(screen.getByRole('link', { name: 'Read more on Wiktionary' }).getAttribute('href')).toBe('https://en.wiktionary.org/wiki/hacer#Etymology');
  });

  it('draws the parts a word is built from, each opening its own page, with its definition once found', async () => {
    answers.set('unglaublich', group('un- + glauben + -lich', { parts: [{ word: 'un-' }, { word: 'glauben' }, { word: '-lich' }] }, ['Adjective']));
    const onOpenWord = vi.fn();
    render(<HistoryTab language="de" word="unglaublich" shownPartOfSpeech="adjective" onOpenWord={onOpenWord} />);
    const glauben = await screen.findByRole('button', { name: /glauben/ });
    expect(glauben.textContent).toBe('glaubento believe');
    fireEvent.click(glauben);
    expect(onOpenWord).toHaveBeenCalledWith('glauben');
    expect(screen.queryByRole('link', { name: 'Read more on Wiktionary' })).toBeNull();
  });

  it('draws the characters of a Japanese word with the page’s one sentence under them', async () => {
    answers.set('勉強', group('From Chinese 勉強.', {}, ['Noun']));
    render(<HistoryTab language="ja" word="勉強" shownPartOfSpeech="noun" onOpenWord={() => {}} />);
    await screen.findByRole('button', { name: '勉' });
    expect(screen.getByRole('button', { name: '強' })).toBeTruthy();
    expect(document.querySelector('.vt-history-line')?.textContent).toBe('From Chinese 勉強.');
  });

  it('shows nothing for a word without a history, or whose history is above another part of speech', async () => {
    const { container } = render(<HistoryTab language="es" word="casa" shownPartOfSpeech="noun" onOpenWord={() => {}} />);
    answers.set('強', group('From 強し.', {}, ['Proper noun']));
    render(<HistoryTab language="ja" word="強" shownPartOfSpeech="kanji" onOpenWord={() => {}} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(container.querySelector('.vt-history')).toBeNull();
    expect(document.querySelector('.vt-history')).toBeNull();
  });
});
