// @vitest-environment node
import { expect, it } from 'vitest';
import { otherHindiSpellings } from '../src/dictionary/hindi-spelling';

it('writes a nasal before its own consonant as a dot (मन्दिर: मंदिर "temple", 25 Dec 2026)', () => {
  expect(['मन्दिर', 'केन्द्रीय', 'सम्बन्ध', 'पाण्डव', 'मन्त्रों'].map(otherHindiSpellings)).toEqual([['मंदिर'], ['केंद्रीय'], ['संबंध'], ['पांडव'], ['मंत्रों']]);
});

it('writes the endings -ये and -यी as -ए and -ई', () => {
  expect(['इसलिये', 'हुयी', 'गयीं'].map(otherHindiSpellings)).toEqual([['इसलिए'], ['हुई'], ['गईं']]);
});

it('writes the past of a verb in -ाना with a य, the only spelling Wiktionary has for some (लगाई, बताए)', () => {
  expect(['लगाई', 'बताए', 'लगाईं'].map(otherHindiSpellings)).toEqual([['लगायी'], ['बताये'], ['लगायीं']]);
});

it('leaves every other word alone: a nasal before another consonant is said as written', () => {
  expect(['जन्म', 'उन्होंने', 'तुम्हारा', 'मंदिर', 'अन्य', 'कम'].flatMap(otherHindiSpellings)).toEqual([]);
});
