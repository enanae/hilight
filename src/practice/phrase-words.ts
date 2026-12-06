/**
 * "Words in phrases": practising a word for what it means inside the saved
 * phrases that contain it. Three kinds of card, each scheduled on its own
 * (schedule.ts) under its own key, apart from the word's own record and from
 * the whole phrase's card; none of them ever changes a word's or a phrase's
 * level.
 *
 * - gap: the phrase (or its sentence) with one word blanked, the phrase's
 *   translation as the hint; one per phrase and word.
 * - meaning: the phrase with the word marked; what does the word mean here?
 *   One per phrase and word, only for a phrase saved with a translation.
 * - side: every saved phrase with the word, side by side, translations
 *   hidden until turned; one per word, only for a word in two phrases or more.
 *
 * Which words of a phrase get cards: its content words (not grammar words,
 * src/phrases/grammar-words.ts, nor words set aside as surroundings) that are
 * not known yet, the less known first, at most three per phrase.
 */
import { effect, signal } from '@preact/signals';
import type { SavedPhrase } from '../phrases/db';
import { phrasesOfForm, type WordIndex } from '../phrases/word-index';
import { definitionText } from '../phrases/definition';
import { readStored, writeStored } from '../storage';
import { KNOWN, type Level } from '../types';

export const PHRASE_WORD_KINDS = ['gap', 'meaning', 'side'] as const;
export type PhraseWordKind = (typeof PHRASE_WORD_KINDS)[number];

/** At most this many words of one phrase get gap and meaning cards. */
export const WORDS_PER_PHRASE = 3;

/** The cards' records, in the shape of the word records (store.ts), by card key. */
export const PHRASE_WORD_PRACTICE_KEY = 'hilight-practice-phrase-words';
/** Which kinds the "Words in phrases" session uses. */
export const PHRASE_WORD_CARDS_KEY = 'hilight-practice-phrase-word-cards';
export const DEFAULT_PHRASE_WORD_CARDS: readonly PhraseWordKind[] = ['gap', 'side'];

/** The kinds a stored or restored value names, in their order; undefined when it names none or is not a list of kinds. */
export function cleanKinds(value: unknown): PhraseWordKind[] | undefined {
  if (typeof value !== 'string') return undefined;
  const parts = value.split(',').filter(Boolean);
  if (parts.length === 0 || !parts.every((p) => (PHRASE_WORD_KINDS as readonly string[]).includes(p))) return undefined;
  return PHRASE_WORD_KINDS.filter((kind) => parts.includes(kind));
}

/** The kinds as stored: "gap,side". An empty list is stored as "none". */
export const kindsText = (kinds: readonly PhraseWordKind[]): string => (kinds.length > 0 ? PHRASE_WORD_KINDS.filter((k) => kinds.includes(k)).join(',') : 'none');

const storedKinds = readStored(PHRASE_WORD_CARDS_KEY);
export const phraseWordCards = signal<readonly PhraseWordKind[]>(storedKinds === 'none' ? [] : (cleanKinds(storedKinds) ?? DEFAULT_PHRASE_WORD_CARDS));
effect(() => void writeStored(PHRASE_WORD_CARDS_KEY, kindsText(phraseWordCards.value)));

export interface PhraseWordCard {
  kind: PhraseWordKind;
  /** The card's key in its records: the kind, the dictionary form and (gap, meaning) the phrase's id, on lines of their own. */
  key: string;
  /** The word's dictionary form. */
  form: string;
  /** gap, meaning: the phrase, and the word's place among its words. */
  phraseId?: string;
  place?: number;
  /** side: the phrases holding the word, in the index's order. */
  phraseIds?: string[];
}

/** A card's key: no word or phrase id holds a line break. */
export const cardKey = (kind: PhraseWordKind, form: string, phraseId?: string): string =>
  phraseId === undefined ? `${kind}\n${form}` : `${kind}\n${form}\n${phraseId}`;

/** Whether an item of a session is one of these cards. */
export const isPhraseWordKey = (item: string): boolean => PHRASE_WORD_KINDS.some((kind) => item.startsWith(`${kind}\n`));

export interface CardOptions {
  /** The dictionary form a saved word follows. */
  formOf(word: string): string;
  /** The level of a dictionary form (0 when not saved). */
  levelOf(form: string): Level;
  /** A level's place in the reader's order: lower is less known. */
  rank(level: Level): number;
  /** Whether a word (with its dictionary form) is a grammar word. */
  isGrammar(word: string, form: string): boolean;
  kinds: readonly PhraseWordKind[];
}

/** The words of a phrase that get cards: content words not known yet, not set aside, each form once, the less known first, at most three. */
export function blankedWords(phrase: SavedPhrase, options: Pick<CardOptions, 'formOf' | 'levelOf' | 'rank' | 'isGrammar'>): { form: string; place: number }[] {
  const aside = new Set(phrase.aside ?? []);
  const seen = new Set<string>();
  const words: { form: string; place: number; rank: number }[] = [];
  phrase.words.forEach((word, place) => {
    const form = options.formOf(word);
    if (aside.has(place) || seen.has(form) || options.isGrammar(word, form)) return;
    seen.add(form);
    const level = options.levelOf(form);
    if (level === KNOWN) return;
    words.push({ form, place, rank: options.rank(level) });
  });
  // Array.prototype.sort is stable: words equally known keep the phrase's order.
  return words
    .sort((a, b) => a.rank - b.rank)
    .slice(0, WORDS_PER_PHRASE)
    .map(({ form, place }) => ({ form, place }));
}

/**
 * The cards of the kinds asked for, from the saved phrases (oldest first) and
 * the index of their words: each phrase's gap and meaning cards, then the
 * side-by-side cards of the words in two phrases or more.
 */
export function phraseWordCardsOf(phrases: readonly SavedPhrase[], index: WordIndex, options: CardOptions): PhraseWordCard[] {
  const kinds = new Set(options.kinds);
  const cards: PhraseWordCard[] = [];
  const byId = new Map(phrases.map((p) => [p.id, p]));
  for (const phrase of phrases) {
    for (const { form, place } of blankedWords(phrase, options)) {
      if (kinds.has('gap')) cards.push({ kind: 'gap', key: cardKey('gap', form, phrase.id), form, phraseId: phrase.id, place });
      // Without a definition there is nothing to compare the word's meaning here with.
      if (kinds.has('meaning') && definitionText(phrase)) cards.push({ kind: 'meaning', key: cardKey('meaning', form, phrase.id), form, phraseId: phrase.id, place });
    }
  }
  if (kinds.has('side')) {
    for (const [form, entries] of index) {
      const ids = phrasesOfForm(index, form).filter((id) => byId.has(id));
      if (ids.length < 2) continue;
      const first = byId.get(entries[0]!.id);
      const word = first && entries[0]!.variant === undefined ? first.words[entries[0]!.place]! : form;
      if (options.isGrammar(word, form) || options.levelOf(form) === KNOWN) continue;
      cards.push({ kind: 'side', key: cardKey('side', form), form, phraseIds: ids });
    }
  }
  return cards;
}
