/** @vitest-environment jsdom */
// A card names the word as its sentence prints it where the definition is for that form: "on purpose" is apposta, and
// the word is saved as apporre, "to affix" (28 Dec 2026).
import { cleanup, render } from '@testing-library/preact';
import { afterEach, expect, it } from 'vitest';
import { WordCard } from '../src/app/components/practice/StepCard';
import { RECOGNISE } from '../src/practice/steps';
import type { Definition } from '../src/types';

afterEach(cleanup);

function headingWith(definitions: Definition[]): string | null | undefined {
  render(
    <WordCard
      lang="it"
      word="apporre"
      level={1}
      step={RECOGNISE}
      result={{ ok: true, entry: { word: 'apporre', phonetic: '', definitions } }}
      choices={['on purpose', 'to affix', 'soon']}
      right={definitions[0]!.text}
      findSentence={() => 'L’ha fatto apposta.'}
      languageName="Italian"
      labelled={false}
      onAnswer={() => {}}
      onShown={() => {}}
      onSkip={() => {}}
      onRetry={() => {}}
      onPickDefinition={() => {}}
    />,
  );
  return document.querySelector('.practice-word')?.textContent;
}

const saved: Definition = { partOfSpeech: 'Verb', text: 'to affix' };

it('names the printed form beside that form’s definition', () => {
  expect(headingWith([{ partOfSpeech: 'Adverb', text: 'on purpose', printed: 'apposta' }, saved])).toBe('apposta');
});

it('names the saved word beside its own definition', () => {
  expect(headingWith([saved])).toBe('apporre');
});
