/** @vitest-environment jsdom */
// Where a level starts in practice (R21 C): circles in joined cells, each named; the sentence ends with the chosen
// step; and a few words around the sample word for the small card.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { PracticeStart, sampleLevel } from '../src/app/components/settings/PracticeStart';
import { aroundWord } from '../src/app/components/settings/StepSample';
import { chosenStartSteps } from '../src/practice/settings';
import { levels } from '../src/app/state';

afterEach(() => {
  cleanup();
  chosenStartSteps.value = {};
  sampleLevel.value = null;
});

describe('the step chooser', () => {
  it('draws each step as its circle, each with its name under it (F-035), and ends the sentence with the chosen step', async () => {
    const learning = levels.value.find((level) => level.name === 'Learning')!;
    render(<PracticeStart level={learning} />);
    const group = screen.getByRole('group', { name: 'In practice, Learning words start at' });
    const cells = within(group).getAllByRole('button');
    expect(cells.map((cell) => cell.textContent)).toEqual(['Recognise', 'Remember', 'Choose', 'Produce', 'Left out']);
    expect(cells.every((cell) => cell.querySelector('svg') && cell.querySelector('.level-practice-step-name'))).toBe(true);
    const sentence = () => document.querySelector('.level-practice .book-switch-label')!.textContent;
    expect(sentence()).toBe('In practice, Learning words start at Recognise');
    await act(() => void fireEvent.click(within(group).getByRole('button', { name: 'Choose' })));
    expect(sentence()).toBe('In practice, Learning words start at Choose');
    expect(sampleLevel.value).toBe(learning.id);
    await act(() => void fireEvent.click(within(group).getByRole('button', { name: 'Left out' })));
    expect(sentence()).toBe('In practice, Learning words are left out');
  });
});

describe('the small card\'s sentence', () => {
  it('keeps two words either side of the word', () => {
    expect(aroundWord('Marta vivía en una casa pequeña junto al río.', 'casa', 'es')).toEqual({ before: 'en una ', word: 'casa', after: ' pequeña junto' });
    expect(aroundWord('Casa grande.', 'casa', 'es')).toEqual({ before: '', word: 'Casa', after: ' grande.' });
    expect(aroundWord('Nada aquí.', 'casa', 'es')).toBeNull();
  });
});
