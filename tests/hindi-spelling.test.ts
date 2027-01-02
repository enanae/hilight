// @vitest-environment node
import { expect, it } from 'vitest';
import { otherHindiSpellings } from '../src/dictionary/hindi-spelling';

const first = (word: string) => otherHindiSpellings(word)[0];

it('writes a nasal before its own consonant as a dot (मन्दिर: मंदिर "temple", 25 Dec 2026)', () => {
  expect(['मन्दिर', 'केन्द्रीय', 'सम्बन्ध', 'पाण्डव', 'मन्त्रों'].map(first)).toEqual(['मंदिर', 'केंद्रीय', 'संबंध', 'पांडव', 'मंत्रों']);
});

it('writes the endings -ये and -यी as -ए and -ई', () => {
  expect(['इसलिये', 'हुयी', 'गयीं'].map(first)).toEqual(['इसलिए', 'हुई', 'गईं']);
});

it('writes the past of a verb in -ाना with a य, the only spelling Wiktionary has for some (लगाई, बताए)', () => {
  expect(['लगाई', 'बताए', 'लगाईं'].map(first)).toEqual(['लगायी', 'बताये', 'लगायीं']);
});

it('writes a polite request, and what may or will be done, with a य (सुनिए, बताएं, आएँगे)', () => {
  expect(['सुनिए', 'जाइए', 'आएँगे', 'बताएं'].map(first)).toEqual(['सुनिये', 'जाइये', 'आयेंगे', 'बतायें']);
});

it('takes off a nasal dot printed at the end by mistake, not that of -ों', () => {
  expect(['थें', 'जातें'].map((word) => otherHindiSpellings(word).at(-1))).toEqual(['थे', 'जाते']);
  expect(otherHindiSpellings('लड़कों')).not.toContain('लड़को');
});

it('writes a dot as the nasal sign ँ (झांसी: झाँसी), and leaves out signs without a width', () => {
  expect(['झांसी', 'राज्\u200dय'].map(first)).toEqual(['झाँसी', 'राज्य']);
});

it('leaves every other word alone: a nasal before another consonant is said as written', () => {
  expect(['जन्म', 'तुम्हारा', 'अन्य', 'कम'].flatMap(otherHindiSpellings)).toEqual([]);
});
