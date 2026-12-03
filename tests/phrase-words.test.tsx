// Practising a word inside its phrases: the index from a dictionary form to its phrases, and which cards are made.
import { describe, expect, it, vi } from 'vitest';
import { answeredText } from '../src/app/components/PracticeView';
import { DEFAULT_LEVELS, levelRank } from '../src/levels/config';
import { blankedWords, cardKey, phraseWordCardsOf, type CardOptions } from '../src/practice/phrase-words';
import { grammarWords } from '../src/phrases/grammar-words';
import { phraseStore, type SavedPhrase } from '../src/phrases/store';
import { buildWordIndex, phrasesOfForm } from '../src/phrases/word-index';
import { wordIndex } from '../src/phrases/word-index-live';
import type { Level } from '../src/types';

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(), fetchLemmas: vi.fn(async () => new Map()) }));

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
  });
});

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: { book: signal(null), sectionIndex: signal(0), busy: signal(false), counts: signal({ 0: 0, 1: 0, 2: 0 }), partLabel: signal(null), rtl: signal(false), mount: vi.fn(() => () => {}), firstStop: vi.fn(() => null) },
    changeLanguage: vi.fn(async () => {}),
    retryDefinition: vi.fn(),
    pressedWordRect: () => null,
    pressedSentenceRect: () => null,
    pressedWordSpan: () => null,
    pressedWordScroller: () => null,
  };
});
