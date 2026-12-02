// Practising a word inside its phrases: the index from a dictionary form to its phrases, which cards are made, and a session that schedules them apart from the word and never changes a level.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findDialog } from './find-dialog';
import { answeredText, PracticeView } from '../src/app/components/PracticeView';
import { language, levels, modal } from '../src/app/state';
import { lookupWord } from '../src/dictionary/lookup';
import { DEFAULT_LEVELS, levelRank } from '../src/levels/config';
import { blankedWords, cardKey, phraseWordCards, phraseWordCardsOf, PHRASE_WORD_PRACTICE_KEY, type CardOptions } from '../src/practice/phrase-words';
import { practiceSentence } from '../src/practice/settings';
import { PRACTICE_KEY, records, PHRASE_PRACTICE_KEY } from '../src/practice/store';
import { grammarWords } from '../src/phrases/grammar-words';
import { phraseStore, type SavedPhrase } from '../src/phrases/store';
import { buildWordIndex, phrasesOfForm } from '../src/phrases/word-index';
import { wordIndex } from '../src/phrases/word-index-live';
import type { Level, LookupResult } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(), fetchLemmas: vi.fn(async () => new Map()) }));

const NOW = Date.UTC(2026, 10, 30, 9);

function phrase(text: string, extra: Partial<SavedPhrase> = {}): SavedPhrase {
  const words = text.toLowerCase().split(' ');
  return { language: 'es', id: words.join(' '), text, words, translation: `(${text})`, sentence: null, book: null, level: 1, saved: '2026-11-30T10:00:00.000Z', ...extra };
}

const FORMS: Record<string, string> = { mostraba: 'mostrar', mostraban: 'mostrar', señales: 'señal', dio: 'dar' };
const formOf = (word: string) => FORMS[word] ?? word;

function options(levelOf: Record<string, Level> = {}, kinds: CardOptions['kinds'] = ['gap', 'meaning', 'side']): CardOptions {
  return { formOf, levelOf: (form) => levelOf[form] ?? 0, rank: (level) => levelRank(DEFAULT_LEVELS, level), isGrammar: grammarWords('es'), kinds };
}

describe('the index from a dictionary form to its phrases', () => {
  it('lists each phrase holding a form, once, its variants too', () => {
    const a = phrase('no mostraba señales');
    const b = phrase('mostraban señales de vida');
    const c = phrase('sin darse cuenta', { variants: [{ text: 'se dio cuenta', words: ['dio', 'cuenta'], forms: ['dar', 'cuenta'], sentence: null, added: '' }] });
    const index = buildWordIndex([a, b, c], formOf);
    expect(phrasesOfForm(index, 'mostrar')).toEqual([a.id, b.id]);
    expect(index.get('mostrar')).toEqual([{ id: a.id, place: 1 }, { id: b.id, place: 0 }]);
    expect(index.get('dar')).toEqual([{ id: c.id, place: 0, variant: 0 }]);
    expect(phrasesOfForm(index, 'cuenta')).toEqual([c.id]);
    expect(phrasesOfForm(index, 'casa')).toEqual([]);
  });

  it('is kept up to date as phrases are saved, changed and removed', async () => {
    await phraseStore.load('es');
    for (const row of phraseStore.list('es')) await phraseStore.remove('es', row.id);
    await phraseStore.put(phrase('casa blanca'));
    expect(phrasesOfForm(wordIndex('es'), 'casa')).toEqual(['casa blanca']);
    await phraseStore.put(phrase('la casa vieja'));
    expect(phrasesOfForm(wordIndex('es'), 'casa').sort()).toEqual(['casa blanca', 'la casa vieja']);
    await phraseStore.put({ ...phrase('la casa vieja'), variants: [{ text: 'casa nueva', words: ['casa', 'nueva'], forms: ['casa', 'nueva'], sentence: null, added: '' }] });
    expect(phrasesOfForm(wordIndex('es'), 'nueva')).toEqual(['la casa vieja']);
    await phraseStore.remove('es', 'casa blanca');
    expect(phrasesOfForm(wordIndex('es'), 'casa')).toEqual(['la casa vieja']);
    expect(phrasesOfForm(wordIndex('es'), 'blanca')).toEqual([]);
    await phraseStore.remove('es', 'la casa vieja');
  });
});

describe('which words get cards', () => {
  it('content words not known yet, not grammar words, the less known first, at most three a phrase', () => {
    const row = phrase('la casa de piedra no mostraba señales de vida');
    // la, de, no: grammar words. casa known. piedra learning (1); mostraba, señales, vida unknown (0).
    const words = blankedWords(row, options({ casa: 2, piedra: 1 }));
    expect(words).toEqual([
      { form: 'mostrar', place: 5 },
      { form: 'señal', place: 6 },
      { form: 'vida', place: 8 },
    ]);
    // With fewer unknown words the learning one comes after them.
    expect(blankedWords(phrase('casa de piedra blanca'), options({ casa: 1, piedra: 1 })).map((w) => w.form)).toEqual(['blanca', 'casa', 'piedra']);
  });

  it('leaves out words set aside as surroundings', () => {
    const row = phrase('sin darse cuenta', { aside: [0] });
    expect(blankedWords(row, options()).map((w) => w.form)).toEqual(['darse', 'cuenta']);
  });

  it('gap and meaning cards per phrase and word; no meaning card without a translation; side by side only for a word in two phrases', () => {
    const a = phrase('no mostraba señales');
    const b = phrase('mostraban señales de vida', { translation: null });
    const c = phrase('casa blanca');
    const cards = phraseWordCardsOf([a, b, c], buildWordIndex([a, b, c], formOf), options());
    const keys = cards.map((card) => card.key);
    expect(keys).toEqual([
      cardKey('gap', 'mostrar', a.id),
      cardKey('meaning', 'mostrar', a.id),
      cardKey('gap', 'señal', a.id),
      cardKey('meaning', 'señal', a.id),
      cardKey('gap', 'mostrar', b.id),
      cardKey('gap', 'señal', b.id),
      cardKey('gap', 'vida', b.id),
      cardKey('gap', 'casa', c.id),
      cardKey('meaning', 'casa', c.id),
      cardKey('gap', 'blanca', c.id),
      cardKey('meaning', 'blanca', c.id),
      cardKey('side', 'mostrar'),
      cardKey('side', 'señal'),
    ]);
    expect(cards.find((card) => card.kind === 'side')?.phraseIds).toEqual([a.id, b.id]);
  });

  it('a word in three phrases gives three gap cards, each its own key; a known word none; only the kinds asked for', () => {
    const rows = [phrase('no mostraba nada'), phrase('mostraba señales'), phrase('lo mostraban todos')];
    const index = buildWordIndex(rows, formOf);
    const gaps = phraseWordCardsOf(rows, index, options({}, ['gap'])).filter((card) => card.form === 'mostrar');
    expect(new Set(gaps.map((card) => card.key)).size).toBe(3);
    expect(phraseWordCardsOf(rows, index, options({ mostrar: 2 }, ['gap', 'side'])).some((card) => card.form === 'mostrar')).toBe(false);
    expect(phraseWordCardsOf(rows, index, options({}, ['side'])).map((card) => card.kind)).toEqual(['side']);
  });
});

describe('the session-end text', () => {
  it('names what was practised', () => {
    expect(answeredText(['casa', 'perro'])).toBe('2 words');
    expect(answeredText(['phrase\nno mostraba'])).toBe('1 phrase');
    expect(answeredText(['casa', 'phrase\nno mostraba', 'phrase\nla casa'])).toBe('1 word and 2 phrases');
    expect(answeredText([cardKey('gap', 'mostrar', 'no mostraba'), cardKey('side', 'mostrar')])).toBe('2 cards');
  });
});

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: { book: signal(null), sectionIndex: signal(0), busy: signal(false), counts: signal({ 0: 0, 1: 0, 2: 0 }), partLabel: signal(null), rtl: signal(false), mount: vi.fn(() => () => {}), firstStop: vi.fn(() => null) },
    changeLanguage: vi.fn(async () => {}),
    retryDefinition: vi.fn(),
    pressedWordRect: () => null,
    pressedWordSpan: () => null,
    pressedWordScroller: () => null,
  };
});

describe('a "Words in phrases" session', () => {
  beforeEach(async () => {
    language.value = 'es';
    levels.value = DEFAULT_LEVELS;
    practiceSentence.value = false;
    phraseWordCards.value = ['gap', 'side'];
    vi.mocked(lookupWord).mockImplementation(async (_lang, word): Promise<LookupResult> => ({ ok: true, entry: { word, phonetic: '', definitions: [{ partOfSpeech: 'noun', text: `meaning of ${word}` }] } }));
    await phraseStore.load('es');
    for (const row of phraseStore.list('es')) await phraseStore.remove('es', row.id);
    await phraseStore.put(phrase('piedra blanca', { saved: '2026-11-30T10:00:00.000Z' }));
    await phraseStore.put(phrase('piedra gris', { saved: '2026-11-30T11:00:00.000Z', translation: null, sentence: 'Una piedra gris en el camino.' }));
    await vocabulary.set('es', [{ word: 'piedra', level: 1 }]);
  });

  afterEach(async () => {
    cleanup();
    modal.value = null;
    await vocabulary.set('es', vocabulary.saved('es').map(({ word }) => ({ word, level: 0 })));
    localStorage.clear();
  });

  it('gives gap cards and a side-by-side card; answers go to their own records, not the word\'s, and no level changes', async () => {
    render(<PracticeView now={() => NOW} sentenceFor={() => null} />);
    await findDialog('Practice');
    fireEvent.click(await screen.findByRole('button', { name: 'Words in phrases' }));
    // blanca, piedra (piedra blanca); gris, piedra (piedra gris); piedra side by side.
    expect(screen.getByRole('status').textContent).toBe('5 cards ready to practise today.');
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));

    const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      const card = await waitFor(() => document.querySelector<HTMLElement>('.practice-phrase-word')!);
      seen.push(card.dataset.kind!);
      if (card.dataset.kind === 'gap') {
        expect(card.querySelector('.practice-blank')).not.toBeNull();
        // The hint: the translation; the phrase saved without one shows its sentence.
        expect(card.textContent).toMatch(/\(piedra blanca\)|Una .*gris en el camino|Una piedra ___ en el camino/);
      } else {
        expect(card.querySelectorAll('.practice-side-list li')).toHaveLength(2);
        expect(card.querySelector('.practice-translation-text')).toBeNull();
      }
      fireEvent.click(screen.getByRole('button', { name: /Show answer/ }));
      if (card.dataset.kind === 'side') expect(card.querySelectorAll('.practice-translation-text')).toHaveLength(2);
      fireEvent.click(screen.getByRole('button', { name: /Knew it/ }));
    }
    await screen.findByText(/Session done\. 5 cards, 5 known, 0 missed\./);
    expect(seen.filter((k) => k === 'gap')).toHaveLength(4);
    expect(seen.filter((k) => k === 'side')).toHaveLength(1);

    const stored = records('es', PHRASE_WORD_PRACTICE_KEY);
    expect(Object.keys(stored).sort()).toEqual(
      [cardKey('gap', 'blanca', 'piedra blanca'), cardKey('gap', 'piedra', 'piedra blanca'), cardKey('gap', 'gris', 'piedra gris'), cardKey('gap', 'piedra', 'piedra gris'), cardKey('side', 'piedra')].sort(),
    );
    expect(Object.values(stored).every((r) => r.box === 1)).toBe(true);
    // The word's own record and the phrases' own records are untouched; so are the levels.
    expect(records('es', PRACTICE_KEY)).toEqual({});
    expect(records('es', PHRASE_PRACTICE_KEY)).toEqual({});
    expect(vocabulary.level('es', 'piedra')).toBe(1);
    expect(vocabulary.level('es', 'blanca')).toBe(0);
    expect(phraseStore.list('es').map((p) => p.level)).toEqual([1, 1]);

    // Scheduled apart: nothing of these is due the next session, while the word itself still is.
    fireEvent.click(screen.getByRole('button', { name: 'Practise again' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Words in phrases' }));
    expect(screen.getByRole('status').textContent).toBe('Nothing to practise today.');
    fireEvent.click(screen.getByRole('button', { name: 'Saved words' }));
    expect(screen.getByRole('status').textContent).toMatch(/^3 cards ready/);
  });
});
