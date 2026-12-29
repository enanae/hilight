import { describe, expect, it } from 'vitest';
import { countForms, fewForms } from '../src/forms/few-forms';
import type { LaidTable } from '../src/forms/paradigm-layout';

const card = (title: string, ...forms: string[]) => ({ title, seen: 0, cells: forms.map((form) => ({ label: '', short: '', form, met: 0 })) });
const table = (...cards: ReturnType<typeof card>[]): LaidTable => ({ groups: [{ name: 'Indicative', cards }], seen: 0, total: 0 });

describe('the few forms that say most about a word', () => {
  it('are the third person of a verb, one for each of its first tenses', () => {
    const verb = table(card('Present', 'canto', 'cantas', 'canta', 'cantamos'), card('Past', 'canté', 'cantaste', 'cantó', 'cantamos'));
    expect(fewForms([verb])).toEqual(['canta', 'cantó']);
    expect(countForms([verb])).toBe(7);
  });

  it('are all the forms of a noun', () => {
    expect(fewForms([table(card('Noun', 'casa', 'casas'))])).toEqual(['casa', 'casas']);
  });

  it('are none where there is no table', () => {
    expect(fewForms([])).toEqual([]);
  });
});
