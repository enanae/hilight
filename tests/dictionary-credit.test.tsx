/** Under a word's definitions stands where they come from: each dictionary that gave one, and no other. */
import { render, screen } from '@testing-library/preact';
import { describe, expect, it } from 'vitest';
import { DictionaryCredit } from '../src/app/components/DictionaryCredit';
import type { DictionaryEntry } from '../src/types';

const entry = (simple: boolean): DictionaryEntry => ({
  word: 'letter',
  phonetic: '',
  definitions: [...(simple ? [{ partOfSpeech: 'Noun', text: 'a written message.', simple: true as const }] : []), { partOfSpeech: 'Noun', text: 'A symbol in an alphabet.' }],
});

describe('the credit under the definitions', () => {
  it('names Simple English Wiktionary where the word has simple definitions', () => {
    const { container } = render(<DictionaryCredit entry={entry(true)} lang="en" class="credit" />);
    expect(container.textContent).toBe('From Simple English Wiktionary and Wiktionary');
    expect(screen.getByText('Simple English Wiktionary').getAttribute('href')).toBe('https://simple.wiktionary.org/wiki/letter');
  });

  it('names Wiktionary alone elsewhere', () => {
    expect(render(<DictionaryCredit entry={entry(false)} lang="en" class="credit" />).container.textContent).toBe('From Wiktionary');
  });
});
