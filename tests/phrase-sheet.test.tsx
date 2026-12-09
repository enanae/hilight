import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { defineWord } from '../src/app/actions';
import { handleKeydown } from '../src/app/shortcuts';
import { coverLearning, definition, language, toasts } from '../src/app/state';
import { clearPopupUndo, popupUndo } from '../src/app/popup-undo';
import { headerNote } from '../src/app/panel-state';
import { sentenceAround } from '../src/app/sentence';
import { closePopup, MAX_PHRASE_WORDS, openPhrase, openSentence, phrase, phraseRange, phraseText } from '../src/phrases/selection';
import { phraseStore } from '../src/phrases/store';
import { forgetPhraseLookups } from '../src/phrases/dictionary';
import { highlightWords } from '../src/reader/highlighter';
import { vocabulary } from '../src/vocab/vocabulary';
import type { DictionaryEntry, LookupResult } from '../src/types';

const route = vi.hoisted(() => ({
  translationSupport: vi.fn(async (): Promise<unknown> => 'ready'),
  translate: vi.fn(async (text: string) => `[${text}]`),
  translationLink: () => 'https://translate.example/',
  targetLanguage: () => 'en',
  knownTranslation: () => null,
}));
vi.mock('../src/translate/translator', () => route);

const dictionary = vi.hoisted(() => ({
  meanings: {} as Record<string, string>,
  phrases: {} as Record<string, string>,
  running: 0,
  most: 0,
  calls: [] as string[],
}));
vi.mock('../src/dictionary/lookup', () => ({
  dictionaryAnsweredLately: () => false,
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
  // A phrase's own entry (PD2): from `phrases`, as found under the first form that has one.
  lookupExact: vi.fn(async (_lang: string, forms: readonly string[]): Promise<LookupResult> => {
    const form = forms.find((f) => dictionary.phrases[f]);
    if (!form) return { ok: false, reason: 'not-found' };
    return { ok: true, entry: { word: form, phonetic: '', definitions: [{ partOfSpeech: 'phrase', text: dictionary.phrases[form]! }] } };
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
  dictionary.phrases = {};
  forgetPhraseLookups();
  dictionary.running = 0;
  dictionary.most = 0;
  dictionary.calls = [];
  route.translationSupport.mockImplementation(async () => 'ready');
});

afterEach(async () => {
  act(() => closePopup());
  cleanup();
  root?.remove();
  vi.clearAllMocks();
  // A phrase closed without a level is kept as Unknown (story M4): each test starts with none saved.
  await new Promise((resolve) => setTimeout(resolve));
  for (const lang of ['es', 'fr']) for (const row of phraseStore.list(lang)) await phraseStore.remove(lang, row.id);
  toasts.value = [];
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

/** Pick one of the panel's tabs. */
function tab(name: string): void {
  fireEvent.click(within(screen.getByRole('tablist', { name: 'Show' })).getByRole('tab', { name }));
}

describe('the phrase sheet', () => {
  function open(from: number, to: number, ...paragraphs: string[]): HTMLElement[] {
    const words = book(...paragraphs);
    act(() => void openPhrase(words[from]!, words[to]!));
    render(<DefinitionPopup />);
    return words;
  }

  it('shows the phrase, its translation in Here, and in Words one line per word with its first definition', async () => {
    const words = open(0, 2, 'El gato duerme mucho.');
    expect(screen.getByRole('dialog', { name: 'Phrase: El gato duerme' })).toBeTruthy();
    await screen.findByText('[El gato duerme]');
    expect(route.translate).toHaveBeenCalledWith('El gato duerme', 'es', 'en', expect.any(Function));
    expect(document.querySelector('.here-context mark')?.textContent).toBe('El gato duerme');
    tab('Words');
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

  it('lists every word in Words with its own mark, known ones too', async () => {
    await vocabulary.set('es', [{ word: 'el', level: 2 }]);
    try {
      open(0, 2, 'El gato duerme mucho.');
      tab('Words');
      await screen.findByText('sleeps');
      expect([...document.querySelectorAll('.phrase-word .phrase-word-head')].map((head) => head.textContent)).toEqual(['El', 'gato', 'duerme']);
      expect(document.querySelector('.phrase-word .level-mark')?.getAttribute('data-level')).toBe('2');
    } finally {
      await vocabulary.set('es', []);
    }
  });

  it('has the word panel\'s band: four tabs, the levels with none picked, and ‹ Close ›', async () => {
    open(0, 2, 'El gato duerme mucho.');
    await screen.findByText('[El gato duerme]');
    expect([...document.querySelectorAll('.word-panel-tabs button')].map((b) => b.textContent)).toEqual(['Context', 'Words', 'Forms', 'Note']);
    const levels = await screen.findByRole('group', { name: 'Phrase level' });
    expect(levels.querySelector('[aria-pressed="true"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
    expect(document.querySelector('.word-panel-class')?.textContent).toBe('phrase');
  });

  it('looks the words up at most two at a time', async () => {
    dictionary.meanings = {};
    open(0, 9, 'uno dos tres cuatro cinco seis siete ocho nueve diez');
    tab('Words');
    await waitFor(() => expect(dictionary.calls).toHaveLength(10));
    await waitFor(() => expect(screen.getAllByText('No definition found')).toHaveLength(10));
    expect(dictionary.most).toBe(2);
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
    tab('Words');
    fireEvent.click(await screen.findByText('cat'));
    expect(definition.value?.word).toBe('gato');
    await screen.findByRole('dialog', { name: 'Definition of gato' });
    fireEvent.click(screen.getByRole('button', { name: /^Back to the phrase / }));
    await screen.findByRole('dialog', { name: 'Phrase: El gato duerme' });
    expect(words[1]!.classList.contains('hl-phrase')).toBe(true);
  });

  it('closes the phrase when the word opened from it is closed', async () => {
    open(0, 2, 'El gato duerme.');
    tab('Words');
    fireEvent.click(await screen.findByText('cat'));
    act(() => void (definition.value = null));
    expect(phrase.value).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says so when the phrase was cut at 12 words or at the end of the paragraph', () => {
    const many = Array.from({ length: 14 }, (_, i) => `w${i}`).join(' ');
    open(0, 13, many);
    expect(screen.getByText('A phrase can be up to 12 words long.')).toBeTruthy();
    cleanup();
    open(1, 4, 'El gato duerme.', 'Y sueña mucho.');
    expect(screen.getByText('A phrase cannot go past the end of a paragraph.')).toBeTruthy();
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

  it('translates a sentence of more than 12 words with its punctuation, and saves it whole, saying so in the sheet only', async () => {
    const text = '«Uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince.»';
    sentence(3, `${text} Otra.`);
    await screen.findByText(`[${text}]`);
    expect(route.translate).toHaveBeenCalledWith(text, 'es', 'en', expect.any(Function));
    // Not cut, so nothing says it was.
    expect(screen.queryByText('A phrase can be up to 12 words long.')).toBeNull();
    const status = await screen.findByRole('group', { name: 'Phrase level' });
    fireEvent.click(within(status).getByRole('button', { name: /Learning/ }));
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    // No message after a level (Ane, 9 Dec).
    expect(headerNote.value).toBeNull();
    const saved = phraseStore.list('es');
    expect(saved).toHaveLength(1);
    expect(saved[0]!.words).toHaveLength(15);
    expect(saved[0]!.text).toBe(text);
    expect(saved[0]!.translation).toBe(`[${text}]`);
    expect(document.querySelector('.panel-message-line')).toBeNull();
    expect(toasts.value).toEqual([]);
    // No Undo after a level (Ane, 9 Dec): another level or Forget changes it.
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull();
  });

  it('shows a sentence of one word with its translation, no level to pick, and its word in Words', async () => {
    const words = sentence(1, 'Antes. ¡Sí! Después.');
    await screen.findByText('[¡Sí!]');
    expect(document.querySelector('.word-panel-levels-none')).not.toBeNull();
    tab('Words');
    fireEvent.click(document.querySelector<HTMLElement>('.phrase-word')!);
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
    expect(screen.getByText('A phrase cannot go past the end of a paragraph.')).toBeTruthy();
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

  it('is named for the words on the page when a saved phrase is met again in another wording', async () => {
    const words = book('El gato duerme mucho. Los gatos duermen.');
    await phraseStore.put({ language: 'es', id: 'el gato', text: 'El gato', words: ['el', 'gato'], translation: null, sentence: null, book: null, level: 1, saved: new Date().toISOString() });
    act(() => void openPhrase(words[4]!, words[5]!, { savedId: 'el gato' }));
    render(<DefinitionPopup />);
    expect(screen.getByRole('dialog', { name: 'Phrase: Los gatos' })).toBeTruthy();
    // It shows the saved phrase's level.
    const status = await screen.findByRole('group', { name: 'Phrase level' });
    await waitFor(() => expect(within(status).getByRole('button', { name: /Learning/ }).getAttribute('aria-pressed')).toBe('true'));
  });

  it('saves with a level, shows no message (Ane, 9 Dec), and raises no toast when the panel closes', async () => {
    open(0, 2, 'El gato duerme mucho.');
    expect(screen.queryByRole('button', { name: 'Save phrase' })).toBeNull();
    const status = await screen.findByRole('group', { name: 'Phrase level' });
    expect(status.querySelector('[aria-pressed="true"]')).toBeNull();
    fireEvent.click(within(status).getByRole('button', { name: /Learning/ }));
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    expect(phraseStore.list('es')[0]!.level).toBe(1);
    expect(document.querySelector('.panel-message-line')).toBeNull();
    expect(within(status).getByRole('button', { name: /Learning/ }).getAttribute('aria-pressed')).toBe('true');
    // Saved: the levels stay for choosing another.
    expect(screen.getByRole('group', { name: 'Phrase level' })).toBeTruthy();
    act(() => closePopup());
    expect(toasts.value).toEqual([]);
  });

  it('does not save a phrase closed without a level (Ane, 4 Dec, in place of story M4)', async () => {
    open(0, 2, 'El gato duerme mucho.');
    await screen.findByRole('group', { name: 'Phrase level' });
    act(() => closePopup());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(phraseStore.list('es')).toHaveLength(0);
    expect(toasts.value).toHaveLength(0);
  });

  it('saves as Unknown too, and forgets from the foot of Words with an undo', async () => {
    open(0, 2, 'El gato duerme mucho.');
    fireEvent.click(within(await screen.findByRole('group', { name: 'Phrase level' })).getByRole('button', { name: /Unknown/ }));
    await waitFor(() => expect(phraseStore.list('es')[0]?.level).toBe(0));
    tab('Words');
    fireEvent.click(await screen.findByRole('button', { name: 'Forget this phrase' }));
    await waitFor(() => expect(popupUndo.value?.message).toBe('Phrase forgotten'));
    expect(phraseStore.list('es')).toHaveLength(0);
  });

  it('saves a phrase not saved yet with its first note, as Unknown', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      open(0, 2, 'El gato duerme mucho.');
      tab('Note');
      const field = screen.getByRole('textbox', { name: 'Note about El gato duerme' });
      fireEvent.input(field, { target: { value: 'a cat that sleeps' } });
      await act(async () => void vi.advanceTimersByTime(600));
      await waitFor(() => expect(phraseStore.list('es')[0]?.note).toBe('a cat that sleeps'));
      expect(phraseStore.list('es')[0]!.level).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('takes the number keys for the levels, with their chips on the buttons', async () => {
    open(0, 2, 'El gato duerme mucho.');
    const status = await screen.findByRole('group', { name: 'Phrase level' });
    expect([...status.querySelectorAll('.key-chip')].map((chip) => chip.textContent)).toEqual(['1', '2', '3', 'I']);
    act(() => handleKeydown(new KeyboardEvent('keydown', { key: '3', code: 'Digit3' })));
    await waitFor(() => expect(phraseStore.list('es')[0]?.level).toBe(2));
    act(() => handleKeydown(new KeyboardEvent('keydown', { key: '2', code: 'Digit2' })));
    await waitFor(() => expect(phraseStore.list('es')[0]?.level).toBe(1));
  });

  it('has Previous and Next under the levels, as a word\'s popup has', async () => {
    open(1, 2, 'El gato duerme mucho.');
    const moves = screen.getByRole('group', { name: 'Step through words' });
    expect(within(moves).getByRole('button', { name: /Previous/ })).toBeTruthy();
    expect(within(moves).getByRole('button', { name: /Next/ })).toBeTruthy();
  });

  it('keeps a translation made later on a phrase saved without one', async () => {
    route.translationSupport.mockImplementation(async () => 'none');
    open(0, 1, 'El gato duerme mucho.');
    fireEvent.click(within(await screen.findByRole('group', { name: 'Phrase level' })).getByRole('button', { name: /Learning/ }));
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    expect(phraseStore.list('es')[0]!.translation).toBeNull();
    act(() => closePopup());
    cleanup();
    route.translationSupport.mockImplementation(async () => 'ready');
    // With the test on Learning words turned on (a setting, off unless chosen: Ane, 8 Dec), a Learning phrase opens on
    // Recall, its translation covered.
    coverLearning.value = true;
    onTestFinished(() => void (coverLearning.value = false));
    open(0, 1, 'El gato duerme mucho.');
    fireEvent.click(await screen.findByRole('button', { name: 'Show translation' }));
    await screen.findByText('[El gato]');
    await waitFor(() => expect(phraseStore.list('es')[0]!.translation).toBe('[El gato]'));
  });
});

describe('a phrase with no translation (stories PD1 to PD4)', () => {
  function open(from: number, to: number, ...paragraphs: string[]): HTMLElement[] {
    const words = book(...paragraphs);
    act(() => void openPhrase(words[from]!, words[to]!));
    render(<DefinitionPopup />);
    return words;
  }
  const pick = async (name: RegExp) => fireEvent.click(within(await screen.findByRole('group', { name: 'Phrase level' })).getByRole('button', { name }));

  it("shows the phrase's dictionary entry first, headed by its form and labelled, and saves it with the phrase", async () => {
    dictionary.phrases = { 'echar de menos': 'to miss (someone or something)' };
    // The words' dictionary forms come from the lemma cache: "echo" is a form of echar.
    const { forms } = await import('../src/phrases/forms');
    forms.learn('es', 'echo', 'echar');
    open(0, 2, 'Echo de menos el mar.');
    const line = await screen.findByText('echar de menos: to miss (someone or something)');
    expect(line.parentElement?.textContent).toContain('Dictionary');
    // The device translates too: the translation sits under the entry, labelled.
    await screen.findByText('[Echo de menos]');
    expect(document.querySelector('.phrase-definition-under')?.textContent).toBe('Translation[Echo de menos]');
    await pick(/Learning/);
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    const row = phraseStore.list('es')[0]!;
    expect(row.definition).toEqual({ text: 'to miss (someone or something)', from: 'dictionary', head: 'echar de menos' });
    expect(row.translation).toBe('[Echo de menos]');
  });

  it('says why there is none, and keeps a definition written before the level is picked as Yours', async () => {
    route.translationSupport.mockImplementation(async () => 'none');
    open(0, 1, 'El gato duerme mucho.');
    await screen.findByText('No definition yet: no translator for Spanish in this browser.');
    fireEvent.click(screen.getByRole('button', { name: 'Add a definition' }));
    fireEvent.input(screen.getByRole('textbox', { name: 'Your definition' }), { target: { value: '  the  cat ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    const shown = await screen.findByText('the cat');
    expect(shown.parentElement?.textContent).toContain('Yours');
    // Not saved by writing it (Ane's rule): only a level saves the phrase.
    expect(phraseStore.list('es')).toHaveLength(0);
    await pick(/Unknown/);
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    expect(phraseStore.list('es')[0]!.definition).toEqual({ text: 'the cat', from: 'yours' });
  });

  it('offers Change for a saved definition, whose box keeps the new one as Yours; an empty box keeps nothing', async () => {
    open(0, 1, 'El gato duerme mucho.');
    await screen.findByText('[El gato]');
    await pick(/Known/);
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    const box = screen.getByRole('textbox', { name: 'Your definition' }) as HTMLInputElement;
    expect(box.value).toBe('[El gato]');
    fireEvent.input(box, { target: { value: '' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(phraseStore.list('es')[0]!.definition).toBeUndefined();
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    fireEvent.input(screen.getByRole('textbox', { name: 'Your definition' }), { target: { value: 'the cat' } });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Your definition' }), { key: 'Enter' });
    await waitFor(() => expect(phraseStore.list('es')[0]!.definition).toEqual({ text: 'the cat', from: 'yours' }));
    // The translation is kept, under nothing: the reader's own comes first.
    expect(phraseStore.list('es')[0]!.translation).toBe('[El gato]');
  });

  it('says a phone is offline, and that the translation comes when it is back', async () => {
    route.translationSupport.mockImplementation(async () => ({ kind: 'ask', downloadMb: 42, memoryMb: 196 }));
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      open(0, 1, 'El gato duerme mucho.');
      await screen.findByText('No definition yet: you are offline. It is added when you are back online.');
      expect(screen.getByRole('button', { name: 'Add a definition' })).toBeTruthy();
    } finally {
      online.mockRestore();
    }
  });

  it('after No thanks, says the download is needed, with Download, Google Translate and Add a definition', async () => {
    route.translationSupport.mockImplementation(async () => ({ kind: 'ask', downloadMb: 42, memoryMb: 196 }));
    open(0, 1, 'El gato duerme mucho.');
    fireEvent.click(await screen.findByRole('button', { name: 'No thanks' }));
    await screen.findByText('No definition yet: download needed (42 MB).');
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy();
    expect(screen.getByText('Open the phrase in Google Translate')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add a definition' })).toBeTruthy();
  });
});

