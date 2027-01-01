/** @vitest-environment jsdom */
// Practice opened from Home with no language pack in use: "寝る" is not found in "妹は寝ている". The Produce card showed
// that sentence whole, answer and all, and Show the word then showed nothing (simulated readers, 27 Dec 2026).
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { seen } from './helpers/seen-on-card';
import { afterEach, describe, expect, it } from 'vitest';
import { WordCard } from '../src/app/components/practice/StepCard';
import { practiceAnswerHidden } from '../src/app/state';
import { PRODUCE } from '../src/practice/steps';

afterEach(() => {
  cleanup();
  practiceAnswerHidden.value = false;
});

function produce(word: string, meaning: string, sentence: string, lang = 'ja') {
  const result = { ok: true as const, entry: { word, phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: meaning }] } };
  render(
    <WordCard lang={lang} word={word} level={1} step={PRODUCE} result={result} choices={null} right={null} findSentence={() => sentence} languageName="" labelled={false} onAnswer={() => {}} onShown={() => {}} onSkip={() => {}} onRetry={() => {}} onPickDefinition={() => {}} />,
  );
}

const sentenceShown = () => seen('.practice-sentence')?.textContent ?? null;

describe('a Produce card whose word is not found in its sentence', () => {
  it('leaves the sentence out until the word is shown, then shows both', () => {
    produce('寝る', 'to sleep', '妹は寝ている。');
    expect(sentenceShown()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Show the word/ }));
    expect(document.querySelector('.practice-word')?.textContent).toContain('寝る');
    expect(sentenceShown()).toBe('妹は寝ている。');
  });

  it('keeps the gap for a word that is found', () => {
    produce('piel', 'skin', 'El brillo de su piel.', 'es');
    expect(sentenceShown()).toBe('El brillo de su ___.');
  });
});
