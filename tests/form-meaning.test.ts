import { describe, expect, it } from 'vitest';
import { formMeaning } from '../src/forms/form-meaning';
import type { FoundCard } from '../src/app/components/word-panel/FormCard';

const found = (title: string, place = 'yo'): FoundCard => ({ card: { title, cells: [] } as unknown as FoundCard['card'], group: '', place });

describe("what a verb's form adds, for the word panel's row (word panel family round, 17 Dec)", () => {
  it('says the meaning first and the grammar name last, in brackets', () => {
    expect(formMeaning(found('Imperfect'))).toBe('was doing, used to do (imperfect)');
    expect(formMeaning(found('Future'))).toBe('will do (future)');
    expect(formMeaning(found('Subjunctive II', 'ich'))).toBe('would do; were, after an “if” (subjunctive II)');
  });
  it('names a form with a name of its own', () => {
    expect(formMeaning(found('Infinitive, gerund and participle', 'gerund'))).toBe('doing (gerund)');
  });
  it('has nothing to say about the present, or a card it does not know', () => {
    expect(formMeaning(found('Present'))).toBeNull();
    expect(formMeaning(found('With particles', 'subject'))).toBeNull();
  });
});
