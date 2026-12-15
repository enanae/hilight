// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { nextForm, rotates, withFormAnswer, type FormMet } from '../src/practice/form-rotation';
import { answerAtStep, isRecord, type PracticeRecord } from '../src/practice/schedule';
import { PRODUCE } from '../src/practice/steps';

const met = (form: string, recency: number): FormMet => ({ form, sentence: `… ${form} …`, recency });
const forms: FormMet[] = [met('hablaba', 1), met('hablaban', 3), met('habló', 2)];
const record = (forms: Record<string, string>, lastForm?: string): PracticeRecord => ({ box: 1, due: 0, forms, ...(lastForm && { lastForm }) });

describe('which form a Produce card asks for', () => {
  it('waits until one form of the word has been answered right', () => {
    expect(rotates(undefined)).toBe(false);
    expect(nextForm(forms, undefined)).toBeNull();
    expect(nextForm(forms, record({ hablaba: 'm' }, 'hablaba'))).toBeNull();
    expect(nextForm(forms, record({ hablaba: 'mr' }, 'hablaba'))).not.toBeNull();
  });

  it('never asks for the form asked last time while there is another', () => {
    expect(nextForm(forms, record({ hablaba: 'r' }, 'hablaba'))?.form).not.toBe('hablaba');
    expect(nextForm([met('hablaba', 1)], record({ hablaba: 'r' }, 'hablaba'))?.form).toBe('hablaba');
  });

  it('asks first for a form missed the last time it was asked', () => {
    expect(nextForm(forms, record({ hablaba: 'r', habló: 'rm', hablaban: 'r' }, 'hablaba'))?.form).toBe('habló');
  });

  it('then for the form asked least, the one met most recently when two are equal', () => {
    // hablaban and habló were never asked: hablaban was met later.
    expect(nextForm(forms, record({ hablaba: 'r' }, 'hablaba'))?.form).toBe('hablaban');
    expect(nextForm(forms, record({ hablaba: 'r', hablaban: 'r' }, 'hablaban'))?.form).toBe('habló');
  });

  it('keeps the last four answers per form and the form asked last', () => {
    const after = withFormAnswer({ box: 0, due: 0 }, record({ hablaba: 'rrrr' }), 'hablaba', false);
    expect(after.forms).toEqual({ hablaba: 'rrrm' });
    expect(after.lastForm).toBe('hablaba');
    expect(isRecord(after)).toBe(true);
  });

  it('keeps the forms over a miss at another step, which starts the rest of the record afresh', () => {
    const missed = answerAtStep(record({ hablaba: 'r' }, 'hablaba'), false, 10, PRODUCE, 1);
    expect(missed.forms).toEqual({ hablaba: 'r' });
    expect(missed.lastForm).toBe('hablaba');
  });

  it('reads a stored record with forms, and refuses a broken one', () => {
    expect(isRecord(record({ hablaba: 'rm' }, 'hablaba'))).toBe(true);
    expect(isRecord({ box: 1, due: 0, forms: { hablaba: 'x' } })).toBe(false);
  });
});
