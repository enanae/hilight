import { describe, expect, it } from 'vitest';
import { pieceOf } from '../src/app/components/sort/sort-parts';

const isRosa = (key: string) => key === 'rosa';

describe('the piece of a sentence a sorted word is shown in', () => {
  it('centres on the word printed in lower case when the same sentence also has it as a name', () => {
    const sentence = 'Su vecina, doña Rosa, tenía un jardín muy grande con muchas flores de color rosa y blanco al fondo.';
    expect(pieceOf(sentence, 'es', isRosa)).toContain('color rosa');
  });

  it('keeps a name printed with a capital everywhere', () => {
    const sentence = 'Marta vivía en una casa pequeña junto al río Tajo y paseaba cada tarde por la orilla del agua clara.';
    expect(pieceOf(sentence, 'es', (key) => key === 'tajo')).toContain('Tajo');
  });
});
