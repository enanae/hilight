/** @vitest-environment jsdom */
// Where a level starts in practice (R21 C): a written list for each level;
// and a few words around the sample word for the small card.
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
  it('writes out what a level\'s words can start with, and marks the one chosen', async () => {
    const learning = levels.value.find((level) => level.name === 'Learning')!;
    render(<PracticeStart level={learning} />);
    const cells = within(screen.getByRole('group', { name: 'Learning words start with' })).getAllByRole('button');
    expect(cells.map((cell) => cell.textContent)).toEqual(['Picking the definition', 'Remembering the definition', 'Picking the word', 'Remembering the word', 'Not in Practice']);
    const chosen = () => cells.filter((cell) => cell.getAttribute('aria-pressed') === 'true').map((cell) => cell.textContent);
    expect(chosen()).toEqual(['Picking the definition']);
    await act(() => void fireEvent.click(cells[2]!));
    expect(chosen()).toEqual(['Picking the word']);
    expect(sampleLevel.value).toBe(learning.id);
    await act(() => void fireEvent.click(cells[4]!));
    expect(chosen()).toEqual(['Not in Practice']);
    expect(screen.getByText(/^Learning words are also left out/)).toBeTruthy();
  });
});

describe('the small card\'s sentence', () => {
  it('keeps two words either side of the word', () => {
    expect(aroundWord('Marta vivía en una casa pequeña junto al río.', 'casa', 'es')).toEqual({ before: 'en una ', word: 'casa', after: ' pequeña junto' });
    expect(aroundWord('Casa grande.', 'casa', 'es')).toEqual({ before: '', word: 'Casa', after: ' grande.' });
    expect(aroundWord('Nada aquí.', 'casa', 'es')).toBeNull();
  });
});
