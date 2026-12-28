/** @vitest-environment jsdom */
// What a card says once a wrong answer is picked (Ane, 28 Dec 2026): a cross on it, and over the answers the word it belongs to.
import { act, cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { WordCard } from '../src/app/components/practice/StepCard';
import { WrongAnswerLine } from '../src/app/components/practice/WrongAnswerLine';
import { phraseOption, wordOption } from '../src/app/components/practice/word-option';
import type { SavedPhrase } from '../src/phrases/store';
import { RECOGNISE } from '../src/practice/steps';
import { firstListed, phraseQuoted, shortened, type WordBehind } from '../src/practice/wrong-answer';
import type { DictionaryEntry } from '../src/types';

afterEach(cleanup);

const line = () => document.querySelector('.reason-line, .practice-wrong-line')?.textContent;
const say = (behind: WordBehind | undefined, picked: 'definition' | 'word', lang = 'es') => {
  cleanup();
  render(<WrongAnswerLine behind={behind} picked={picked} lang={lang} />);
  return line();
};

describe('the first thing a definition lists', () => {
  it.each([
    ['to pretend, to make believe, to put on (a feeling that is not real)', 'to pretend'],
    ['damn (rude), blast', 'damn (rude)'],
    ['to hang (a picture, the washing), to suspend', 'to hang (a picture, the washing)'],
    ['bright; clear', 'bright'],
    ['10,000', '10,000'],
    ['(marks the object)', '(marks the object)'],
    ['If something flows, it moves', 'If something flows, it moves'],
  ])('%s: %s', (definition, first) => expect(firstListed(definition)).toBe(first));

  it('is shortened for the line: the bracket goes first, and a word is never cut', () => {
    expect(shortened('damn (rude)', 24)).toBe('damn (rude)');
    expect(shortened('dog (an animal that barks, and is kept as a friend)', 24)).toBe('dog');
    expect(shortened('to load (to put a load on (a means of transport))', 24)).toBe('to load');
    expect(shortened('at once, immediately, without waiting', 24)).toBe('at once');
    expect(shortened('If you recycle, you put things through a process', 24)).toBe('If you recycle, you put…');
    expect(shortened('what trees are made of. It burns', 24)).toBe('what trees are made of…');
    expect(shortened('an opening in a wall or a roof with glass in it', 24)).toBe('an opening in a wall or…');
    expect(shortened('(marks the topic of the sentence: as for)', 24)).toBe('(marks the topic of the…');
  });

  it('leaves out the places for other words around a pattern, and a full stop', () => {
    expect(phraseQuoted('while …')).toBe('while');
    expect(phraseQuoted('… or something')).toBe('or something');
    expect(phraseQuoted('the more … the more …')).toBe('the more … the more');
    expect(phraseQuoted('Good morning.')).toBe('Good morning');
  });
});

describe('the line over the answers', () => {
  it('says which word a definition belongs to, and what a word is', () => {
    expect(say({ word: 'bolsillo', definition: 'pocket' }, 'definition')).toBe('“pocket” is bolsillo.');
    expect(say({ word: 'cama', definition: 'bed' }, 'word')).toBe('cama is “bed”.');
    expect(say({ word: 'vivía', formOf: 'vivir', definition: 'to live' }, 'word')).toBe('vivía is a form of vivir, “to live”.');
    expect(say({ word: 'vivía', formOf: 'vivir', definition: null }, 'word')).toBe('vivía is a form of vivir.');
  });

  it('is empty when nothing is known of the word, never "cama is"', () => {
    expect(say({ word: 'cama', definition: null }, 'word')).toBeUndefined();
    expect(say(undefined, 'definition')).toBeUndefined();
  });

  it('keeps an Arabic word apart, so that the sentence still runs from left to right', () => {
    say({ word: 'باب', definition: 'door' }, 'word', 'ar');
    const word = document.querySelector('bdi')!;
    expect([word.textContent, word.lang]).toEqual(['باب', 'ar']);
  });

  it('draws the place for the reader\'s word in the name of a pattern, not "+ infinitive"', () => {
    expect(say({ word: 'volver a + infinitive', definition: 'to do again', pattern: true }, 'definition')).toMatch(/^“to do again” is\s+volver a\s+do\.$/);
  });
});

describe('the word behind a definition', () => {
  const entry = (more: Partial<DictionaryEntry>): DictionaryEntry => ({ word: 'vivía', phonetic: '', definitions: [], ...more });

  it('is the word itself, or the dictionary form the definition is found under', () => {
    expect(wordOption('es', 'bolsillo', entry({ definitions: [{ partOfSpeech: 'Noun', text: 'pocket, pouch' }] }))[0]?.behind).toEqual({ word: 'bolsillo', definition: 'pocket' });
    const form = entry({ definitions: [{ partOfSpeech: 'Verb', text: 'imperfect of vivir', formOf: true }], lemma: 'vivir', lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to live' }] });
    expect(wordOption('es', 'vivía', form)[0]?.behind).toEqual({ word: 'vivir', definition: 'to live' });
    // baja is a form of bajo and of bajar: the definition says which.
    const two = entry({ lemma: 'bajar', lemmaDefinitions: [{ partOfSpeech: 'Adjective', text: 'low', of: 'bajo' }] });
    expect(wordOption('es', 'baja', two)[0]?.behind.word).toBe('bajo');
    expect(wordOption('es', 'nada', null)).toEqual([]);
    // A fixed expression the word was met in, and a form with a definition of its own.
    const luck = entry({ definitions: [{ partOfSpeech: '', text: 'mala suerte: bad luck', expression: 'mala suerte' }] });
    expect(wordOption('es', 'suerte', luck)[0]?.behind).toEqual({ word: 'mala suerte', definition: 'bad luck' });
    const purpose = entry({ definitions: [{ partOfSpeech: 'Adverb', text: 'on purpose', printed: 'apposta' }] });
    expect(wordOption('it', 'apporre', purpose)[0]?.behind.word).toBe('apposta');
  });

  it('is the phrase, for a phrase', () => {
    const row = { language: 'es', id: 'por cierto', text: 'por cierto', words: ['por', 'cierto'], translation: 'by the way', sentence: null, book: null, level: 1, saved: '' } as unknown as SavedPhrase;
    expect(phraseOption(row, (word) => word)[0]?.behind).toEqual({ word: 'por cierto', definition: 'by the way' });
  });
});

describe('a card with a wrong answer picked', () => {
  const nothing = () => {};
  const pick = async (choice: number) => {
    render(
      <WordCard
        lang="es" word="cocina" level={1} step={RECOGNISE}
        result={{ ok: true, entry: { word: 'cocina', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'kitchen' }] } }}
        choices={['pocket, pouch', 'kitchen', 'house']} right="kitchen"
        behind={new Map([['pocket, pouch', { word: 'bolsillo', definition: 'pocket' }]])}
        findSentence={() => null} languageName="Spanish" labelled={false}
        onAnswer={nothing} onShown={nothing} onSkip={nothing} onRetry={nothing} onPickDefinition={nothing}
      />,
    );
    const choices = [...document.querySelectorAll<HTMLButtonElement>('.practice-choice')];
    await act(() => void fireEvent.click(choices[choice]!));
    return choices.map((button) => button.querySelector('.practice-choice-cross') !== null);
  };

  it('has a cross on that answer alone, and the line; a screen reader hears it too', async () => {
    expect(await pick(0)).toEqual([true, false, false]);
    expect(line()).toBe('“pocket” is bolsillo.');
    expect(document.querySelector('.practice-choice.wrong')!.textContent).toContain('(your answer, not right)');
  });

  it('has neither when the right answer is picked', async () => {
    expect(await pick(1)).toEqual([false, false, false]);
    expect(line()).toBe('');
  });
});
