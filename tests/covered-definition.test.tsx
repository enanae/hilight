/** A definition the word panel covers until the reader asks for it. */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { coverLearning, definition, language } from '../src/app/state';
import { vocabulary } from '../src/vocab/vocabulary';

beforeEach(() => void (definition.value = null));

afterEach(async () => {
  cleanup();
  definition.value = null;
  coverLearning.value = false;
  await vocabulary.set('es', [{ word: 'casa', level: 0 }]);
});

it('covers the definition of a word being learned until Show definition is pressed', async () => {
  await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
  coverLearning.value = true;
  language.value = 'es';
  render(<DefinitionPopup />);
  await act(() => {
    definition.value = { word: 'casa', anchor: new DOMRect(20, 100, 40, 20), result: { ok: true, entry: { word: 'casa', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'house' }] } } };
  });
  const panel = screen.getByRole('dialog');
  expect(panel.textContent).not.toContain('house');
  fireEvent.click(within(panel).getByRole('button', { name: /Show definition/ }));
  expect(panel.querySelector('.word-panel-low-gloss')?.textContent).toContain('house');
});
