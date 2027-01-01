import { renderHook } from '@testing-library/preact';
import { expect, it } from 'vitest';
import { useCardSentences } from '../src/app/components/practice/use-card-sentences';
import { saveRecord } from '../src/practice/store';

const signal = new AbortController().signal;

it('takes the definition from the sentence the card shows, also at Produce, and when the word comes back at an easier step', async () => {
  saveRecord('es', 'abuelo', { box: 2, due: 0, step: 3, level: 1, forms: { abuelo: 'r' }, lastForm: 'abuelo' });
  const formsFor = async () => [
    { form: 'abuelo', sentence: 'Mi abuelo duerme.', recency: 1 },
    { form: 'abuela', sentence: 'Mi abuela lee.', recency: 2 },
  ];
  let atProduce = true;
  const { findForSense, findSentence, sentenceOf } = renderHook(() => useCardSentences('es', { sentenceFor: () => 'Mi abuelo duerme.', formsFor }, () => atProduce)).result.current;
  expect(await findForSense('abuelo', 'es', signal)).toBe('Mi abuela lee.');
  atProduce = false;
  expect([await findSentence('abuelo', 'es', signal), sentenceOf('abuelo')]).toEqual(['Mi abuela lee.', 'Mi abuela lee.']);
});
