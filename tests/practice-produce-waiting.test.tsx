/** @vitest-environment jsdom */
// A Produce card whose definition is still looked up never shows the word it asks for (Ane, 10 Dec), nor the sentence with
// its gap: without a definition it becomes Remember's card, and no card turns into another while the reader looks at it.
import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { WordCard } from '../src/app/components/practice/StepCard';
import { practiceAnswerHidden } from '../src/app/state';
import { PRODUCE } from '../src/practice/steps';
import type { LookupResult } from '../src/types';

afterEach(() => {
  cleanup();
  practiceAnswerHidden.value = false;
});

function produce(result: LookupResult | null) {
  return render(
    <WordCard
      lang="es"
      word="ahí"
      level={1}
      step={PRODUCE}
      result={result}
      choices={null}
      right={null}
      findSentence={() => 'Las lechuzas no son nada comparadas con los rumores que corren por ahí.'}
      languageName="Spanish"
      labelled={false}
      onAnswer={() => {}}
      onShown={() => {}}
      onSkip={() => {}}
      onRetry={() => {}}
      onPickDefinition={() => {}}
    />,
  );
}

describe('a Produce card still looked up', () => {
  it('hides the word and its sentence, says that it is looked up, and keeps the place of the button', () => {
    produce(null);
    expect(document.querySelector('.practice-word')).toBeNull();
    expect(document.querySelector('.practice-sentence')).toBeNull();
    expect(document.body.textContent).not.toMatch(/Show the definition/);
    const show = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Show the word');
    expect(show?.disabled).toBe(true);
    expect(document.querySelector('.reason-line')!.textContent).toBe('Looking up…');
    expect(practiceAnswerHidden.value).toBe(true);
  });

  it('keeps its Show the word button once the definition comes', () => {
    const { rerender } = produce(null);
    const before = document.querySelector('.practice-show')!.textContent;
    const found: LookupResult = { ok: true, entry: { word: 'ahí', phonetic: '', definitions: [{ partOfSpeech: 'Adverb', text: 'there' }] } };
    rerender(
      <WordCard lang="es" word="ahí" level={1} step={PRODUCE} result={found} choices={null} right={null} findSentence={() => null} languageName="Spanish" labelled={false} onAnswer={() => {}} onShown={() => {}} onSkip={() => {}} onRetry={() => {}} onPickDefinition={() => {}} />,
    );
    expect(document.querySelector('.practice-show')!.textContent).toBe(before);
    expect(document.querySelector('.practice-meaning')!.textContent).toBe('there');
  });
});
