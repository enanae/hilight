/** @vitest-environment jsdom */
// The Choose card (stories CH2, CH3, F1, F3): the definition, the sentence with a blank, three words in the band; a pick
// drops the right word into the blank , a wrong pick gets a cross, and the book beside is blurred meanwhile.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GivenAnswerContext, WordCard } from '../src/app/components/practice/StepCard';
import { practiceAnswerHidden } from '../src/app/state';
import { CHOOSE, PRODUCE, type Step } from '../src/practice/steps';
import type { LookupResult } from '../src/types';
import type { ChooseCard } from '../src/app/choose-card';

afterEach(() => {
  cleanup();
  practiceAnswerHidden.value = false;
});

const found: LookupResult = { ok: true, entry: { word: 'hablar', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'to speak' }] } };
const CARD: ChooseCard = { sentence: 'Su hermano Tomás hablaba poco.', answer: 'hablaba', others: [{ word: 'vivía', formOf: 'vivir', definition: 'to live' }, { word: 'miraba', formOf: 'mirar', definition: null }] };

function choose(onAnswer: (correct: boolean) => void = () => {}, card: ChooseCard | null = CARD, step: Step = CHOOSE, given: { knew: boolean; picked?: string } | null = null) {
  render(
    <GivenAnswerContext.Provider value={given}>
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
        onPickDefinition={() => {}}
    />
    </GivenAnswerContext.Provider>,
  );
}

const choices = () => [...document.querySelectorAll<HTMLButtonElement>('.practice-choice')];
const sentence = () => document.querySelector('.practice-sentence')!;

describe('the Choose card', () => {
  it('asks with the definition, the sentence and its gap under it, and offers three words in the book\'s language', () => {
    choose();
    // What is asked about leads, large, as on every card (Ane, 29 Dec).
    const meaning = document.querySelector('.practice-meaning')!;
    expect(meaning.textContent).toBe('to speak');
    expect(sentence().compareDocumentPosition(meaning) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    // The three words side by side, unlike Recognise's three meanings.
    expect(document.querySelector('.practice-choices')!.classList.contains('practice-choice-words')).toBe(true);
    expect(sentence().querySelector('.practice-blank')).toBeTruthy();
    expect(sentence().textContent).not.toContain('hablaba');
    expect(choices().map((c) => c.querySelector('.practice-choice-text')!.textContent)).toEqual(['vivía', 'hablaba', 'miraba']);
    expect(choices().every((c) => c.classList.contains('book-lang') && c.getAttribute('lang') === 'es')).toBe(true);
    expect(screen.getByRole('group', { name: 'Which word?' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Next/ })).toBeNull();
  });

  it('“I don’t know” shows the right word with no cross, and Next counts the card as missed (Ane, 29 Dec)', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const onAnswer = vi.fn();
    choose(onAnswer);
    const notKnown = () => screen.getByRole('button', { name: /^I don’t know/ });
    // It stands where the button of the card before was: a press this soon was meant for that one.
    now.mockReturnValue(1499);
    await act(() => void fireEvent.click(notKnown()));
    expect(choices().some((c) => c.classList.contains('right'))).toBe(false);
    now.mockReturnValue(1500);
    await act(() => void fireEvent.click(notKnown()));
    now.mockRestore();
    expect(choices().map((c) => c.classList.contains('right'))).toEqual([false, true, false]);
    expect(document.querySelector('.practice-choice.wrong')).toBeNull();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Next/ })));
    expect(onAnswer).toHaveBeenCalledWith(false, '');
  });

  it('back on a card the reader did not know, it is still answered', () => {
    choose(() => {}, CARD, CHOOSE, { knew: false, picked: '' });
    expect(choices()[1]!.classList.contains('right')).toBe(true);
    expect(screen.getByRole('button', { name: /^Next/ })).toBeTruthy();
  });

  it('drops the right word into the blank, wearing its level, outlined with no tick; Enter goes on', async () => {
    const onAnswer = vi.fn();
    choose(onAnswer);
    await act(() => void fireEvent.keyDown(document.body, { key: '2' }));
    expect(sentence().querySelector('.practice-blank')).toBeNull();
    expect(sentence().querySelector('.practice-mark')?.textContent).toBe('hablaba');
    expect(sentence().querySelector('[data-level="1"], .hl-word, [class*="level"]')).toBeTruthy();
    expect(choices()[1]!.classList.contains('right')).toBe(true);
    // The outline shows the right one, with no tick beside it (Ane, 10 Dec); a screen reader hears "right".
    expect(choices()[1]!.textContent).not.toContain('✓');
    expect(choices()[1]!.textContent).toContain('(the right answer)');
    await act(() => void fireEvent.keyDown(document.body, { key: 'Enter' }));
    expect(onAnswer).toHaveBeenCalledWith(true, 'hablaba');
  });

  it('back on the card with Previous, shows the pick made before and the right word, and Next gives the same answer (Ane, 10 Dec)', async () => {
    const onAnswer = vi.fn();
    choose(onAnswer, CARD, CHOOSE, { knew: false, picked: 'vivía' });
    expect(choices()[0]!.classList.contains('wrong')).toBe(true);
    expect(choices()[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(choices()[1]!.classList.contains('right')).toBe(true);
    expect(sentence().querySelector('.practice-mark')?.textContent).toBe('hablaba');
    // The pick stays: another choice is greyed out, not picked.
    expect(choices()[2]!.disabled).toBe(true);
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Next/ })));
    expect(onAnswer).toHaveBeenCalledWith(false, 'vivía');
  });

  it('puts a cross on a wrong pick, still shows the right one, and grades it wrong (F3)', async () => {
    const onAnswer = vi.fn();
    choose(onAnswer);
    await act(() => void fireEvent.click(choices()[0]!));
    expect(choices()[0]!.classList.contains('wrong')).toBe(true);
    expect(choices()[0]!.disabled).toBe(false);
    expect(choices()[1]!.classList.contains('right')).toBe(true);
    expect(sentence().querySelector('.practice-mark')?.textContent).toBe('hablaba');
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Next/ })));
    expect(onAnswer).toHaveBeenCalledWith(false, 'vivía');
  });

  it('blurs the book beside Practice until a word is picked (F1)', async () => {
    choose();
    expect(practiceAnswerHidden.value).toBe(true);
    await act(() => void fireEvent.click(choices()[1]!));
    expect(practiceAnswerHidden.value).toBe(false);
  });

  it('waits on a grey sentence with its gap while its words are looked for, with the book already blurred', () => {
    choose(() => {}, null);
    expect(document.querySelector('.practice-card .hl-placeholder .practice-blank')).toBeTruthy();
    expect(document.querySelector('.practice-meaning')?.textContent).toBe('to speak');
    expect(choices()).toHaveLength(0);
    expect(practiceAnswerHidden.value).toBe(true);
  });

  it('while the word is still looked up, waits as a Choose card and never shows the word it asks for (R21 C)', () => {
    render(
      <WordCard
        lang="es"
        word="hablar"
        level={1}
        step={CHOOSE}
        result={null}
        choices={null}
        right={null}
        choose={null}
        findSentence={() => CARD.sentence}
        languageName="Spanish"
        labelled={false}
        onAnswer={() => {}}
        onShown={() => {}}
        onSkip={() => {}}
        onRetry={() => {}}
        onPickDefinition={() => {}}
      />,
    );
    expect(document.querySelector('.practice-word')).toBeNull();
    expect(document.querySelector('.practice-card')!.textContent).not.toContain('hablar');
    expect(document.querySelector('.practice-card .hl-placeholder .practice-blank')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show the definition' })).toBeNull();
    expect(practiceAnswerHidden.value).toBe(true);
  });

  it('blurs the book at Produce until the word shows, too (F1)', async () => {
    choose(() => {}, null, PRODUCE);
    expect(practiceAnswerHidden.value).toBe(true);
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Show the word' })));
    expect(practiceAnswerHidden.value).toBe(false);
  });
});
