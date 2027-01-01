/** @vitest-environment jsdom */
// One set of rules for every kind of card in Practice, as card-rules.e2e.mjs holds for the cards in the book. Until
// 27 Dec 2026 F did nothing on a phrase's card, a phrase's note was shown only when it had no definition, and a Choose
// card had no buttons at all while its words were looked for.
import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import type { JSX } from 'preact';
import { seenText } from './helpers/seen-on-card';
import { afterEach, describe, expect, it } from 'vitest';
import { DefinitionsSheet, closeDefinitionCheck } from '../src/app/components/practice/DefinitionsSheet';
import { PhraseDefinitionSheet, closePhraseDefinitionCheck } from '../src/app/components/practice/PhraseDefinitionSheet';
import { PhraseCard, WordCard, type PhraseCardProps, type WordCardProps } from '../src/app/components/practice/StepCard';
import { notes } from '../src/notes/notes';
import type { SavedPhrase } from '../src/phrases/store';
import { CHOOSE, PRODUCE, RECOGNISE, REMEMBER } from '../src/practice/steps';
import type { DictionaryEntry } from '../src/types';

const NOTE = 'the one from chapter two';
const SENTENCE = 'Se dio cuenta de la casa.';
const CASA: DictionaryEntry = { word: 'casa', phonetic: '', definitions: [{ partOfSpeech: 'noun', text: 'house' }] };
const ROW: SavedPhrase = { language: 'es', id: 'se dio cuenta', text: 'se dio cuenta', words: ['se', 'dio', 'cuenta'], translation: null, definition: { text: 'they realised', from: 'yours' }, sentence: SENTENCE, book: null, level: 1, saved: '', note: NOTE };

const answers = { onAnswer: () => {}, onShown: () => {} };
const word = (props: Pick<WordCardProps, 'step'> & Partial<WordCardProps>) => (
  <WordCard lang="es" word="casa" level={1} result={{ ok: true, entry: CASA }} choices={null} right={null} findSentence={() => SENTENCE} languageName="Spanish" labelled={false} onSkip={() => {}} onRetry={() => {}} onPickDefinition={() => {}} {...answers} {...props} />
);
const phrase = (props: Pick<PhraseCardProps, 'step'> & Partial<PhraseCardProps>) => (
  <PhraseCard lang="es" text={ROW.text} level={1} translation="they realised" sentence={SENTENCE} row={ROW} note={NOTE} choices={null} languageName="Spanish" {...answers} {...props} />
);
const meanings = { choices: ['house', 'dog', 'tree'], right: 'house' };
const phraseMeanings = { choices: ['they realised', 'at once', 'of course'], right: 'they realised' };
const noDefinition = { translation: null, row: { ...ROW, definition: null } as unknown as SavedPhrase };

/** Every kind of card: the word and the phrase at each step, while they are looked up, and a phrase without a definition. */
const CARDS: Record<string, { card: JSX.Element; hasDefinition: boolean; showsDefinitionAsAnswer?: true }> = {
  'a word at Recognise': { card: word({ step: RECOGNISE, ...meanings }), hasDefinition: true },
  'a word at Remember': { card: word({ step: REMEMBER }), hasDefinition: true, showsDefinitionAsAnswer: true },
  'a word at Choose': { card: word({ step: CHOOSE, choices: ['casa', 'mesa', 'silla'], right: 'casa', choose: { sentence: SENTENCE, answer: 'casa', others: [{ word: 'mesa', definition: 'table' }, { word: 'silla', definition: 'chair' }] } }), hasDefinition: true },
  'a word at Produce': { card: word({ step: PRODUCE }), hasDefinition: true },
  'a word at Recognise, looked up': { card: word({ step: RECOGNISE, result: null }), hasDefinition: false },
  'a word at Choose, looked up': { card: word({ step: CHOOSE, result: null }), hasDefinition: false },
  'a word at Choose, its words looked for': { card: word({ step: CHOOSE, choose: null }), hasDefinition: false },
  'a word at Produce, looked up': { card: word({ step: PRODUCE, result: null }), hasDefinition: false },
  'a word that could not be looked up': { card: word({ step: REMEMBER, result: { ok: false, reason: 'offline' } }), hasDefinition: false },
  'a phrase at Recognise': { card: phrase({ step: RECOGNISE, ...phraseMeanings }), hasDefinition: true },
  'a phrase at Remember': { card: phrase({ step: REMEMBER }), hasDefinition: true, showsDefinitionAsAnswer: true },
  'a phrase at Produce': { card: phrase({ step: PRODUCE }), hasDefinition: true },
  'a phrase without a definition, to pick': { card: phrase({ step: RECOGNISE, ...noDefinition, choices: [ROW.text, 'de pronto', 'por supuesto'], right: ROW.text }), hasDefinition: false },
  'a phrase without a definition, to recall': { card: phrase({ step: REMEMBER, ...noDefinition }), hasDefinition: false, showsDefinitionAsAnswer: true },
};

afterEach(() => {
  closeDefinitionCheck();
  closePhraseDefinitionCheck();
  cleanup();
});

async function show(card: JSX.Element): Promise<void> {
  render(
    <div class="practice-content">
      {card}
      <DefinitionsSheet />
      <PhraseDefinitionSheet />
    </div>,
  );
  await act(async () => {});
}

const press = (key: string) => act(async () => void fireEvent.keyDown(document.body, { key }));

/** Answers a card with choices, or shows the answer of one without: the key 1 does both. */
const answer = () => press('1');

const all = Object.entries(CARDS);
const withDefinition = all.filter(([, kind]) => kind.hasDefinition);
const answeredByDefinition = all.filter(([, kind]) => kind.showsDefinitionAsAnswer);

describe('every kind of card in Practice', () => {
  it.each(all)('%s has Previous and one button that goes on under it', async (_name, { card }) => {
    await show(card);
    expect(document.querySelectorAll('.practice-actions .practice-prev')).toHaveLength(1);
    expect(document.querySelectorAll('.practice-actions > :is(.btn-primary, .practice-not-known)')).toHaveLength(1);
  });

  it.each(withDefinition)('%s opens its definition to check it with F, once the answer is shown', async (_name, { card }) => {
    await show(card);
    await answer();
    await press('f');
    expect(document.querySelector('.practice-content [role="dialog"]')).not.toBeNull();
  });

  it.each(answeredByDefinition)("%s shows the reader's own note with the answer", async (_name, { card }) => {
    await notes.set('es', 'casa', NOTE);
    await show(card);
    expect(seenText()).not.toContain(NOTE);
    await answer();
    expect(document.querySelector('.practice-answer')?.textContent).toContain(NOTE);
  });
});
