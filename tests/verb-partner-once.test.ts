import { describe, expect, it } from 'vitest';
import { factsBesideParts, type WordShown } from '../src/app/components/word-panel/LowLine';

const rozejrzala = {
  facts: { base: 'rozejrzeć', after: 'imperfective rozglądać' },
  name: null,
  verbParts: { kind: 'form of', word: 'rozejrzeć', verb: 'rozglądać', pronoun: 'się' },
} as unknown as WordShown;

describe('the ongoing verb of a finished Polish verb', () => {
  it('is left out beside the word where the line under it says it', () => {
    expect(factsBesideParts(rozejrzala).after).toBeNull();
  });

  it('stays beside the word where no line says it, as in a phrase the reader has marked', () => {
    expect(factsBesideParts({ ...rozejrzala, marked: {} } as unknown as WordShown).after).toBe('imperfective rozglądać');
  });
});
