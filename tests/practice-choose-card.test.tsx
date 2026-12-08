/** @vitest-environment jsdom */
// The Choose card (stories CH2, CH3, F1, F3): the definition, the sentence with a blank, three words in the band; a pick
// drops the right word into the blank with the tick, strikes a wrong pick, and the book beside is blurred meanwhile.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordCard } from '../src/app/components/practice/StepCard';
import { practiceAnswerHidden } from '../src/app/state';
import { CHOOSE, PRODUCE, type Step } from '../src/practice/steps';
import type { LookupResult } from '../src/types';
import type { ChooseCard } from '../src/app/choose-card';

afterEach(() => {
  cleanup();
  practiceAnswerHidden.value = false;
});

const found: LookupResult = { ok: true, entry: { word: 'hablar', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'to speak' }] } };
const CARD: ChooseCard = { sentence: 'Su hermano Tomás hablaba poco.', answer: 'hablaba', others: ['vivía', 'miraba'] };

function choose(onAnswer: (correct: boolean) => void = () => {}, card: ChooseCard | null = CARD, step: Step = CHOOSE) {
  render(
    <WordCard
      lang="es"
      word="hablar"
      level={1}
      step={step}
      result={found}
      choices={card ? ['vivía', 'hablaba', 'miraba'] : null}
      right={card ? 'hablaba' : null}
      choose={card}
      findSentence={() => CARD.sentence}
      languageName="Spanish"
      labelled={false}
      onAnswer={onAnswer}
      onShown={() => {}}
      onSkip={() => {}}
      onRetry={() => {}}
    />,
  );
}

const choices = () => [...document.querySelectorAll<HTMLButtonElement>('.practice-choice')];
const sentence = () => document.querySelector('.practice-sentence')!;

describe('the Choose card', () => {
  it('asks with the definition and a blank, and offers three words in the book\'s language', () => {
    choose();
    expect(document.querySelector('.practice-meaning')?.textContent).toBe('to speak');
    expect(document.querySelector('.practice-step')?.textContent).toBe('Choose');
    expect(sentence().querySelector('.practice-blank')).toBeTruthy();
    expect(sentence().textContent).not.toContain('hablaba');
    expect(choices().map((c) => c.querySelector('.practice-choice-text')!.textContent)).toEqual(['vivía', 'hablaba', 'miraba']);
    expect(choices().every((c) => c.classList.contains('book-lang') && c.getAttribute('lang') === 'es')).toBe(true);
    expect(screen.getByText('Choose a word first')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Which word?' })).toBeTruthy();
    expect((screen.getByRole('button', { name: /^Next/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('drops the right word into the blank, wearing its level, with the tick; Enter goes on', async () => {
    const onAnswer = vi.fn();
    choose(onAnswer);
    await act(() => void fireEvent.keyDown(document.body, { key: '2' }));
    expect(sentence().querySelector('.practice-blank')).toBeNull();
    expect(sentence().querySelector('.practice-mark')?.textContent).toBe('hablaba');
    expect(sentence().querySelector('[data-level="1"], .hl-word, [class*="level"]')).toBeTruthy();
    expect(choices()[1]!.classList.contains('right')).toBe(true);
    expect(choices()[1]!.textContent).toContain('✓');
    await act(() => void fireEvent.keyDown(document.body, { key: 'Enter' }));
    expect(onAnswer).toHaveBeenCalledWith(true);
  });

  it('strikes a wrong pick through, still shows the right one, and grades it wrong (F3)', async () => {
    const onAnswer = vi.fn();
    choose(onAnswer);
    await act(() => void fireEvent.click(choices()[0]!));
    expect(choices()[0]!.classList.contains('wrong')).toBe(true);
    expect(choices()[0]!.disabled).toBe(false);
    expect(choices()[1]!.classList.contains('right')).toBe(true);
    expect(sentence().querySelector('.practice-mark')?.textContent).toBe('hablaba');
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Next/ })));
    expect(onAnswer).toHaveBeenCalledWith(false);
  });

  it('blurs the book beside Practice until a word is picked (F1)', async () => {
    choose();
    expect(practiceAnswerHidden.value).toBe(true);
    await act(() => void fireEvent.click(choices()[1]!));
    expect(practiceAnswerHidden.value).toBe(false);
  });

  it('waits on grey bars while its words are looked for, with the book already blurred', () => {
    choose(() => {}, null);
    expect(document.querySelector('.practice-card .hl-placeholder')).toBeTruthy();
    expect(choices()).toHaveLength(0);
    expect(practiceAnswerHidden.value).toBe(true);
  });

  it('blurs the book at Produce until the word shows, too (F1)', async () => {
    choose(() => {}, null, PRODUCE);
    expect(practiceAnswerHidden.value).toBe(true);
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Show the word' })));
    expect(practiceAnswerHidden.value).toBe(false);
  });
});
