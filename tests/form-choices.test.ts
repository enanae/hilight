// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/phrases/forms', () => ({
  entryForms: (_language: string, word: string) => [word],
  forms: { candidates: (_language: string, word: string) => (word === 'schwester' ? ['Schwester'] : word === 'fue' ? ['ser', 'ir'] : []) },
}));
vi.mock('../src/vocab/vocabulary', () => ({ vocabulary: { levelWord: (_language: string, word: string) => word } }));

const { formChoices } = await import('../src/app/components/word-panel/form-choices');
const entry = { word: 'x', definitions: [] } as never;

describe('the dictionary forms offered for a word', () => {
  it('offers no choice between a German noun and its own lower-case key', () => {
    expect(formChoices('de', 'schwester', 'Schwester', entry)).toBeNull();
  });

  it('still offers two different words', () => {
    expect(formChoices('es', 'fue', 'fue', entry)?.offered).toEqual(['fue', 'ser', 'ir']);
  });
});
