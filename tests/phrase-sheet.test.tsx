import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { defineWord } from '../src/app/actions';
import { handleKeydown } from '../src/app/shortcuts';
import { definition, language, toasts } from '../src/app/state';
import { clearPopupUndo, popupUndo } from '../src/app/popup-undo';
import { unknownChoice } from '../src/app/unknown-choice';
import { sentenceAround } from '../src/app/sentence';
import { closePopup, MAX_PHRASE_WORDS, openPhrase, openSentence, phrase, phraseRange, phraseText } from '../src/phrases/selection';
import { phraseStore } from '../src/phrases/store';
import { highlightWords } from '../src/reader/highlighter';
import type { DictionaryEntry, LookupResult } from '../src/types';

const route = vi.hoisted(() => ({
  translationSupport: vi.fn(async (): Promise<unknown> => 'ready'),
  translate: vi.fn(async (text: string) => `[${text}]`),
  translationLink: () => 'https://translate.example/',
  targetLanguage: () => 'en',
}));
vi.mock('../src/translate/translator', () => route);

const dictionary = vi.hoisted(() => ({
  meanings: {} as Record<string, string>,
  running: 0,
  most: 0,
  calls: [] as string[],
}));
vi.mock('../src/dictionary/lookup', () => ({
  lookupWord: vi.fn(async (_lang: string, word: string): Promise<LookupResult> => {
    dictionary.calls.push(word);
    dictionary.running++;
    dictionary.most = Math.max(dictionary.most, dictionary.running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    dictionary.running--;
    const meaning = dictionary.meanings[word];
    if (!meaning) return { ok: false, reason: 'not-found' };
    const entry: DictionaryEntry = { word, phonetic: '', definitions: [{ partOfSpeech: 'noun', text: meaning }] };
    return { ok: true, entry };
  }),
}));

let root: HTMLElement;

function book(...paragraphs: string[]): HTMLElement[] {
  root = document.createElement('div');
  root.innerHTML = paragraphs.map((p) => `<p>${p}</p>`).join('');
  document.body.append(root);
  highlightWords(root, 'es', () => 0);
  return [...root.querySelectorAll<HTMLElement>('.hl-word')];
}

beforeEach(() => {
  language.value = 'es';
  dictionary.meanings = { el: 'the', gato: 'cat', duerme: 'sleeps', mucho: 'a lot' };
  dictionary.running = 0;
  dictionary.most = 0;
  dictionary.calls = [];
  route.translationSupport.mockImplementation(async () => 'ready');
});

afterEach(() => {
  act(() => closePopup());
  cleanup();
  root?.remove();
  vi.clearAllMocks();
});

describe('phraseRange', () => {
  it('runs either way round, in reading order', () => {
    const words = book('El gato duerme mucho.');
    expect(phraseRange(words[2]!, words[0]!).words).toEqual(words.slice(0, 3));
    expect(phraseText(words.slice(1, 4))).toBe('gato duerme mucho');
  });

  it(`stops at ${MAX_PHRASE_WORDS} words, counted from the word it started on`, () => {
    const words = book(Array.from({ length: 15 }, (_, i) => `w${i}`).join(' '));
    const forward = phraseRange(words[0]!, words[14]!);
    expect(forward.words).toEqual(words.slice(0, 12));
    expect(forward.limit).toBe('words');
    const back = phraseRange(words[14]!, words[0]!);
    expect(back.words).toEqual(words.slice(3, 15));
    expect(back.focus).toBe(words[3]);
  });

  it('stays in the block it started in', () => {
    const words = book('El gato duerme.', 'Y sueña mucho.');
    const range = phraseRange(words[1]!, words[4]!);
    expect(range.words).toEqual(words.slice(1, 3));
    expect(range.limit).toBe('block');
    expect(phraseRange(words[4]!, words[1]!).words).toEqual(words.slice(3, 5));
  });

  it('keeps the punctuation inside the phrase', () => {
    const words = book('Sí, claro, gato.');
    expect(phraseText(words)).toBe('Sí, claro, gato');
  });
});

describe('the phrase sheet', () => {
  function open(from: number, to: number, ...paragraphs: string[]): HTMLElement[] {
    const words = book(...paragraphs);
    act(() => void openPhrase(words[from]!, words[to]!));
    render(<DefinitionPopup />);
    return words;
  }

  it('shows the phrase, its translation, and one line per word with its first meaning', async () => {
    const words = open(0, 2, 'El gato duerme mucho.');
    expect(screen.getByRole('dialog', { name: 'Phrase: El gato duerme' })).toBeTruthy();
    await screen.findByText('[El gato duerme]');
    expect(route.translate).toHaveBeenCalledWith('El gato duerme', 'es', 'en', expect.any(Function));
    await screen.findByText('sleeps');
    expect(screen.getByText('the')).toBeTruthy();
    expect(screen.getByText('cat')).toBeTruthy();
    expect(document.querySelectorAll('.phrase-word')).toHaveLength(3);
    // The words are tinted on the page while the sheet is open, and not after.
    expect(words.slice(0, 3).every((w) => w.classList.contains('hl-phrase'))).toBe(true);
    expect(words[3]!.classList.contains('hl-phrase')).toBe(false);
    act(() => closePopup());
    expect(words.some((w) => w.classList.contains('hl-phrase'))).toBe(false);
  });

  it('looks the words up at most two at a time', async () => {
    dictionary.meanings = {};
    open(0, 9, 'uno dos tres cuatro cinco seis siete ocho nueve diez');
    await waitFor(() => expect(dictionary.calls).toHaveLength(10));
    await waitFor(() => expect(screen.getAllByText('No definition found')).toHaveLength(8));
    expect(dictionary.most).toBe(2);
    // Eight lines at first, the rest on request.
    fireEvent.click(screen.getByText('2 more words'));
    expect(document.querySelectorAll('.phrase-word')).toHaveLength(10);
  });

  it('asks before a download, as for a sentence', async () => {
    route.translationSupport.mockImplementation(async () => ({ kind: 'ask', downloadMb: 42, memoryMb: 196 }));
    open(0, 1, 'El gato duerme.');
    await screen.findByText(/Download size: 42 MB/);
    expect(route.translate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Download and translate'));
    await screen.findByText('[El gato]');
  });

  it('offers a link where nothing can translate', async () => {
    route.translationSupport.mockImplementation(async () => 'none');
    open(0, 1, 'El gato duerme.');
    await screen.findByText('Open the phrase in Google Translate');
  });

  it("opens a word's definition from its line, and goes back to the phrase", async () => {
    const words = open(0, 2, 'El gato duerme.');
    fireEvent.click(await screen.findByText('cat'));
    expect(definition.value?.word).toBe('gato');
    await screen.findByRole('dialog', { name: 'Definition of gato' });
    fireEvent.click(screen.getByRole('button', { name: 'Back to the phrase' }));
    await screen.findByRole('dialog', { name: 'Phrase: El gato duerme' });
    expect(words[1]!.classList.contains('hl-phrase')).toBe(true);
  });

  it('closes the phrase when the word opened from it is closed', async () => {
    open(0, 2, 'El gato duerme.');
    fireEvent.click(await screen.findByText('cat'));
    act(() => void (definition.value = null));
    expect(phrase.value).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says so when the phrase was cut at 12 words or at the end of the paragraph', () => {
    const many = Array.from({ length: 14 }, (_, i) => `w${i}`).join(' ');
    open(0, 13, many);
    expect(screen.getByText('A phrase can have up to 12 words.')).toBeTruthy();
    cleanup();
    open(1, 4, 'El gato duerme.', 'Y sueña mucho.');
    expect(screen.getByText('A phrase stays within one paragraph.')).toBeTruthy();
  });
});

describe('a whole sentence in the phrase sheet', () => {
  function sentence(at: number, ...paragraphs: string[]): HTMLElement[] {
    const words = book(...paragraphs);
    const found = sentenceAround(words[at]!, 'es')!;
    act(() => void openSentence(found.spans, found.text));
    render(<DefinitionPopup />);
    return words;
  }

  beforeEach(() => {
    toasts.value = [];
    clearPopupUndo();
  });

  it('translates a sentence of more than 12 words with its punctuation, and saves it whole, with its undo in the sheet only', async () => {
    const text = '«Uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince.»';
    sentence(3, `${text} Otra.`);
    await screen.findByText(`[${text}]`);
    expect(route.translate).toHaveBeenCalledWith(text, 'es', 'en', expect.any(Function));
    // Not cut, so nothing says it was.
    expect(screen.queryByText('A phrase can have up to 12 words.')).toBeNull();
    expect(screen.getByText('7 more words')).toBeTruthy();
    const status = await screen.findByRole('group', { name: 'Phrase status' });
    fireEvent.click(within(status).getByRole('button', { name: 'Learning' }));
    await waitFor(() => expect(popupUndo.value?.message).toBe('Phrase saved as Learning'));
    const saved = phraseStore.list('es');
    expect(saved).toHaveLength(1);
    expect(saved[0]!.words).toHaveLength(15);
    expect(saved[0]!.text).toBe(text);
    expect(saved[0]!.translation).toBe(`[${text}]`);
    expect(document.querySelector('.hl-popup-state')?.textContent).toBe('Phrase saved as LearningUndo');
    expect(toasts.value).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(0));
    expect(toasts.value).toEqual([]);
  });

  it('shows a sentence of one word with its translation and the word on its own, and no phrase status', async () => {
    const words = sentence(1, 'Antes. ¡Sí! Después.');
    await screen.findByText('[¡Sí!]');
    expect(screen.queryByRole('group', { name: 'Phrase status' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Only “Sí” →' }));
    expect(definition.value?.word).toBe(words[1]!.dataset.word);
  });
});

describe('Shift with an arrow', () => {
  const key = (k: string) => act(() => handleKeydown(new KeyboardEvent('keydown', { key: k, shiftKey: true, cancelable: true })));

  it("grows a word's definition into a phrase word by word, and shrinks it back to the word", () => {
    const words = book('El gato duerme mucho.');
    render(<DefinitionPopup />);
    act(() => defineWord(words[1]!));
    key('ArrowRight');
    expect(phrase.value?.text).toBe('gato duerme');
    expect(definition.value).toBeNull();
    key('ArrowRight');
    expect(phrase.value?.text).toBe('gato duerme mucho');
    // The end of the paragraph: the sheet says so.
    key('ArrowRight');
    expect(phrase.value?.limit).toBe('block');
    expect(screen.getByText('A phrase stays within one paragraph.')).toBeTruthy();
    key('ArrowLeft');
    key('ArrowLeft');
    expect(phrase.value).toBeNull();
    expect(definition.value?.word).toBe('gato');
    // Back past the word it started on: a phrase before it.
    key('ArrowLeft');
    expect(phrase.value?.text).toBe('El gato');
  });
});

describe('saving a phrase from its sheet (test readers A, B, C and E)', () => {
  function open(from: number, to: number, ...paragraphs: string[]): HTMLElement[] {
    const words = book(...paragraphs);
    act(() => void openPhrase(words[from]!, words[to]!));
    render(<DefinitionPopup />);
    return words;
  }
  beforeEach(async () => {
    toasts.value = [];
    clearPopupUndo();
    await phraseStore.load('es');
    for (const row of phraseStore.list('es')) await phraseStore.remove('es', row.id);
  });

  it('saves with a level, says so in the state line, and raises no toast when the sheet closes', async () => {
    open(0, 2, 'El gato duerme mucho.');
    expect(screen.queryByRole('button', { name: 'Save phrase' })).toBeNull();
    const status = await screen.findByRole('group', { name: 'Phrase status' });
    expect(within(status).getByRole('button', { name: /Unknown/ }).getAttribute('aria-current')).toBe('true');
    fireEvent.click(within(status).getByRole('button', { name: /Learning/ }));
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    expect(phraseStore.list('es')[0]!.level).toBe(1);
    await waitFor(() => expect(document.querySelector('.hl-popup-state')?.textContent).toBe('Phrase saved as LearningUndo'));
    // Saved: the levels stay for choosing another.
    expect(screen.getByRole('group', { name: 'Phrase status' })).toBeTruthy();
    act(() => closePopup());
    expect(toasts.value).toEqual([]);
  });

  it('takes the number keys for the levels, with their chips on the buttons', async () => {
    open(0, 2, 'El gato duerme mucho.');
    const status = await screen.findByRole('group', { name: 'Phrase status' });
    expect([...status.querySelectorAll('.key-chip')].map((chip) => chip.textContent)).toEqual(['1', '2', '3']);
    act(() => handleKeydown(new KeyboardEvent('keydown', { key: '3', code: 'Digit3' })));
    await waitFor(() => expect(phraseStore.list('es')[0]?.level).toBe(2));
    act(() => handleKeydown(new KeyboardEvent('keydown', { key: '2', code: 'Digit2' })));
    await waitFor(() => expect(phraseStore.list('es')[0]?.level).toBe(1));
  });

  it('moves either end of the selection by a word, within the paragraph and never below two words', async () => {
    const words = open(1, 2, 'El gato duerme mucho.');
    const end = () => phrase.value!.words;
    // The controls of the ends are behind the menu's "Adjust the ends", in place of the word lines.
    expect(screen.queryByRole('button', { name: 'Add the word before' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Adjust the ends' }));
    expect(document.querySelector('.phrase-words')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add the word before' }));
    expect(end()).toEqual(words.slice(0, 3));
    expect((screen.getByRole('button', { name: 'Add the word before' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Add the word after' }));
    expect(end()).toEqual(words.slice(0, 4));
    expect((screen.getByRole('button', { name: 'Add the word after' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Drop the first word' }));
    fireEvent.click(screen.getByRole('button', { name: 'Drop the last word' }));
    expect(end()).toEqual(words.slice(1, 3));
    expect((screen.getByRole('button', { name: 'Drop the first word' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Phrase: gato duerme' })).toBeTruthy();
    // Done: the word lines again.
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('button', { name: 'Add the word before' })).toBeNull();
    expect(document.querySelector('.phrase-words')).not.toBeNull();
  });

  it('has Previous and Next under the levels, as a word\'s popup has', async () => {
    open(1, 2, 'El gato duerme mucho.');
    const moves = screen.getByRole('group', { name: 'Word by word' });
    expect(within(moves).getByRole('button', { name: /Previous/ })).toBeTruthy();
    expect(within(moves).getByRole('button', { name: /Next/ })).toBeTruthy();
  });

  it('keeps a translation made later on a phrase saved without one', async () => {
    route.translationSupport.mockImplementation(async () => 'none');
    open(0, 1, 'El gato duerme mucho.');
    fireEvent.click(within(await screen.findByRole('group', { name: 'Phrase status' })).getByRole('button', { name: /Learning/ }));
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    expect(phraseStore.list('es')[0]!.translation).toBeNull();
    act(() => closePopup());
    cleanup();
    route.translationSupport.mockImplementation(async () => 'ready');
    open(0, 1, 'El gato duerme mucho.');
    await screen.findByText('[El gato]');
    await waitFor(() => expect(phraseStore.list('es')[0]!.translation).toBe('[El gato]'));
  });
});

describe('a phrase without an Unknown button (launch plan B11, "Tap level again")', () => {
  function open(from: number, to: number, ...paragraphs: string[]): HTMLElement[] {
    const words = book(...paragraphs);
    act(() => void openPhrase(words[from]!, words[to]!));
    render(<DefinitionPopup />);
    return words;
  }
  beforeEach(async () => {
    unknownChoice.value = 'again';
    clearPopupUndo();
    await phraseStore.load('es');
    for (const row of phraseStore.list('es')) await phraseStore.remove('es', row.id);
  });
  afterEach(() => void (unknownChoice.value = 'button'));

  it('shows no level pressed until one saves it, and forgets it when the pressed level is tapped again', async () => {
    open(0, 2, 'El gato duerme mucho.');
    const status = await screen.findByRole('group', { name: 'Phrase status' });
    expect(within(status).queryByRole('button', { name: /Unknown/ })).toBeNull();
    expect(status.querySelector('[aria-current]')).toBeNull();
    fireEvent.click(within(status).getByRole('button', { name: /Learning/ }));
    await waitFor(() => expect(phraseStore.list('es')[0]?.level).toBe(1));
    await waitFor(() => expect(within(status).getByRole('button', { name: /Learning/ }).getAttribute('aria-current')).toBe('true'));
    fireEvent.click(within(status).getByRole('button', { name: /Learning/ }));
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(0));
    await waitFor(() => expect(document.querySelector('.hl-popup-state')?.textContent).toBe('Phrase forgottenUndo'));
  });

  it('numbers the keys by the buttons shown, and the pressed level\'s key forgets it', async () => {
    open(0, 2, 'El gato duerme mucho.');
    const status = await screen.findByRole('group', { name: 'Phrase status' });
    expect([...status.querySelectorAll('.key-chip')].map((chip) => chip.textContent)).toEqual(['1', '2']);
    act(() => handleKeydown(new KeyboardEvent('keydown', { key: '2', code: 'Digit2' })));
    await waitFor(() => expect(phraseStore.list('es')[0]?.level).toBe(2));
    act(() => handleKeydown(new KeyboardEvent('keydown', { key: '2', code: 'Digit2' })));
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(0));
  });
});
