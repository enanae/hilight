import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { retryDefinition } from '../src/app/actions';
import { MeaningsView } from '../src/app/components/word-panel/MeaningsView';
import type { Sense } from '../src/app/components/word-panel/senses';

vi.mock('../src/app/actions', () => ({ retryDefinition: vi.fn() }));

afterEach(cleanup);

describe('Meanings names the word class only where the meanings differ', () => {
  it('leaves it out when every meaning is the same class, as the heading names it', () => {
    const senses: Sense[] = [
      { text: 'house, home', partOfSpeech: 'Noun' },
      { text: 'household, family', partOfSpeech: 'Noun' },
    ];
    const { container } = render(<MeaningsView word="casa" entry={null} result={null} senses={senses} here={0} />);
    expect(container.querySelectorAll('.meanings-list em')).toHaveLength(0);
  });

  it('names each class when they differ', () => {
    const senses: Sense[] = [
      { text: 'dream', partOfSpeech: 'Noun' },
      { text: 'to dream', partOfSpeech: 'Verb' },
    ];
    const { container } = render(<MeaningsView word="sueño" entry={null} result={null} senses={senses} here={0} />);
    expect([...container.querySelectorAll('.meanings-list em')].map((em) => em.textContent?.trim())).toEqual(['Noun', 'Verb']);
  });
});

describe('the Define tab of a lookup that failed (edge paths, situations 3)', () => {
  it('says the dictionary could not be reached, with Try again, not that the word has no definitions', () => {
    const { container, getByRole } = render(<MeaningsView word="casa" entry={null} result={{ ok: false, reason: 'offline' }} senses={[]} here={0} />);
    expect(container.textContent).toContain('Could not reach the dictionary.');
    expect(container.textContent).not.toContain('No definitions');
    getByRole('button', { name: 'Try again' }).click();
    expect(retryDefinition).toHaveBeenCalled();
  });

  it('says the dictionary took too long when it did', () => {
    const { container } = render(<MeaningsView word="casa" entry={null} result={{ ok: false, reason: 'timeout' }} senses={[]} here={0} />);
    expect(container.textContent).toContain('The dictionary took too long to answer.');
  });

  it('says a word has no definitions only when the dictionary said so', () => {
    expect(render(<MeaningsView word="casa" entry={null} result={null} senses={[]} here={0} />).container.textContent).toBe('Looking up…');
    cleanup();
    expect(render(<MeaningsView word="casa" entry={null} result={{ ok: false, reason: 'not-found' }} senses={[]} here={0} />).container.textContent).toBe('Could not find a definition for this word.');
  });
});
