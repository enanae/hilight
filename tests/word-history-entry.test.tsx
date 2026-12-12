import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryAnswer } from '../src/dictionary/word-history';
import { useWordHistory, WordHistory } from '../src/app/components/vocab/WordHistory';
import { JAPANESE } from './family-fixtures';

// The Japanese family file (WF6), here a small stand-in: readings, and a meaning for 学 only.
vi.mock('../src/families/families', async (actual) => ({
  ...(await actual<typeof import('../src/families/families')>()),
  loadFamilies: vi.fn(async (language: string) => (language === 'ja' ? JAPANESE : null)),
}));

/** The History tab as the word page shows it: there only once the word's history is found. */
function HistoryTab(props: { language: string; word: string; shownPartOfSpeech: string | null; lemma?: string; onOpenWord(word: string): void }) {
  const history = useWordHistory(props.language, props.word, props.shownPartOfSpeech, props.lemma ?? null);
  return history ? <WordHistory history={history} language={props.language} word={history.of} onOpenWord={props.onOpenWord} /> : null;
}

const answers = new Map<string, HistoryAnswer>();
vi.mock('../src/dictionary/word-history', async (actual) => ({
  drawnAsCharacters: (await actual<typeof import('../src/dictionary/word-history')>()).drawnAsCharacters,
  keptHistory: () => undefined,
  fetchWordHistory: async (_language: string, word: string) => answers.get(word) ?? { kind: 'none' },
}));
vi.mock('../src/app/components/vocab/meaning', () => ({
  useLookup: (_language: string, word: string) => (word === 'glauben' ? { ok: true, entry: { word, phonetic: '', definitions: [] } } : null),
  fittingGloss: () => 'to believe',
  fittingDefinition: () => ({ partOfSpeech: 'Verb', text: 'to believe' }),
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
    // Its page opens on the definition drawn under it.
    expect(onOpenWord).toHaveBeenCalledWith('glauben', 'to believe');
    expect(screen.queryByRole('link', { name: 'Read more on Wiktionary' })).toBeNull();
  });

  it('draws the characters of a Japanese word with the page’s one sentence under them', async () => {
    answers.set('勉強', group('From Chinese 勉強.', {}, ['Noun']));
    render(<HistoryTab language="ja" word="勉強" shownPartOfSpeech="noun" onOpenWord={() => {}} />);
    await screen.findByRole('button', { name: '勉' });
    expect(screen.getByRole('button', { name: '強' })).toBeTruthy();
    expect(document.querySelector('.vt-history-line')?.textContent).toBe('From Chinese 勉強.');
  });

  it('draws a compound whose page tells no history as its characters alone, with no sentence and no link', async () => {
    render(<HistoryTab language="ja" word="学校" shownPartOfSpeech="noun" onOpenWord={() => {}} />);
    await waitFor(() => expect(screen.getByRole('button', { name: /学/ }).textContent).toBe('がっ学learning'));
    expect(document.querySelector('.vt-history-line')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Read more on Wiktionary' })).toBeNull();
  });

  it('shows nothing for a word of one character whose page tells no history', async () => {
    render(<HistoryTab language="zh" word="些" shownPartOfSpeech="noun" onOpenWord={() => {}} />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.querySelector('.vt-history')).toBeNull();
  });

  it("gives each character its reading in the word and only a meaning that fits its words, from the family file", async () => {
    answers.set('学校', group('From Middle Chinese.', {}, ['Noun']));
    render(<HistoryTab language="ja" word="学校" shownPartOfSpeech="noun" onOpenWord={() => {}} />);
    await waitFor(() => expect(screen.getByRole('button', { name: /学/ }).textContent).toBe('がっ学learning'));
    // 校 has no meaning that fits its words: none is shown, and the dictionary's first one is not looked up.
    expect(screen.getByRole('button', { name: /校/ }).textContent).toBe('こう校');
  });

  it("shows a form's dictionary form's history, ending at the dictionary form, when the form's own page tells none", async () => {
    answers.set('hacer', group('From Old Spanish fazer.', { steps: [{ language: 'Old Spanish', word: 'fazer' }] }));
    render(<HistoryTab language="es" word="hicimos" lemma="hacer" shownPartOfSpeech="verb" onOpenWord={() => {}} />);
    await waitFor(() => expect([...document.querySelectorAll('.vt-history-word')].map((w) => w.textContent)).toEqual(['fazer', 'hacer']));
  });

  it("keeps a word's own history over its dictionary form's", async () => {
    answers.set('era', group('From Latin aera.', { steps: [{ language: 'Latin', word: 'aera' }] }, ['Noun']));
    answers.set('ser', group('From Latin sedere.', { steps: [{ language: 'Latin', word: 'sedere' }] }, ['Noun']));
    render(<HistoryTab language="es" word="era" lemma="ser" shownPartOfSpeech="noun" onOpenWord={() => {}} />);
    await waitFor(() => expect([...document.querySelectorAll('.vt-history-word')].map((w) => w.textContent)).toEqual(['aera', 'era']));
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
