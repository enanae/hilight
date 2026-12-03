import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { MeaningsView } from '../src/app/components/word-panel/MeaningsView';
import type { Sense } from '../src/app/components/word-panel/senses';

afterEach(cleanup);

describe('Meanings names the word class only where the meanings differ', () => {
  it('leaves it out when every meaning is the same class, as the heading names it', () => {
    const senses: Sense[] = [
      { text: 'house, home', partOfSpeech: 'Noun' },
      { text: 'household, family', partOfSpeech: 'Noun' },
    ];
    const { container } = render(<MeaningsView word="casa" entry={null} senses={senses} here={0} />);
    expect(container.querySelectorAll('.meanings-list em')).toHaveLength(0);
  });

  it('names each class when they differ', () => {
    const senses: Sense[] = [
      { text: 'dream', partOfSpeech: 'Noun' },
      { text: 'to dream', partOfSpeech: 'Verb' },
    ];
    const { container } = render(<MeaningsView word="sueño" entry={null} senses={senses} here={0} />);
    expect([...container.querySelectorAll('.meanings-list em')].map((em) => em.textContent?.trim())).toEqual(['Noun', 'Verb']);
  });
});
