/**
 * Words that are two words joined, a preposition and an article ("del" is de + el, "au" is à + le, "im" is in + dem).
 * A phrase or an expression is read through them as their two words: "por debajo del metro" holds the saved phrase
 * "por debajo de" (Ane, 10 Dec), and "a través del vidrio" the expression "a través de".
 */
import { primary } from '../forms/table';

/** Words that are two words joined: a preposition and an article. */
const JOINED: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  es: { del: ['de', 'el'], al: ['a', 'el'] },
  fr: { du: ['de', 'le'], des: ['de', 'les'], au: ['à', 'le'], aux: ['à', 'les'] },
  it: {
    del: ['di', 'il'], dello: ['di', 'lo'], della: ['di', 'la'], dei: ['di', 'i'], degli: ['di', 'gli'], delle: ['di', 'le'],
    al: ['a', 'il'], allo: ['a', 'lo'], alla: ['a', 'la'], ai: ['a', 'i'], agli: ['a', 'gli'], alle: ['a', 'le'],
    nel: ['in', 'il'], nello: ['in', 'lo'], nella: ['in', 'la'], nei: ['in', 'i'], negli: ['in', 'gli'], nelle: ['in', 'le'],
    dal: ['da', 'il'], dallo: ['da', 'lo'], dalla: ['da', 'la'], dai: ['da', 'i'], dagli: ['da', 'gli'], dalle: ['da', 'le'],
    sul: ['su', 'il'], sullo: ['su', 'lo'], sulla: ['su', 'la'], sui: ['su', 'i'], sugli: ['su', 'gli'], sulle: ['su', 'le'],
  },
  pt: {
    do: ['de', 'o'], da: ['de', 'a'], dos: ['de', 'os'], das: ['de', 'as'], no: ['em', 'o'], na: ['em', 'a'], nos: ['em', 'os'], nas: ['em', 'as'],
    ao: ['a', 'o'], aos: ['a', 'os'], à: ['a', 'a'], às: ['a', 'as'], pelo: ['por', 'o'], pela: ['por', 'a'], pelos: ['por', 'os'], pelas: ['por', 'as'],
  },
  de: { am: ['an', 'dem'], im: ['in', 'dem'], zum: ['zu', 'dem'], zur: ['zu', 'der'], vom: ['von', 'dem'], beim: ['bei', 'dem'], ins: ['in', 'das'], ans: ['an', 'das'] },
};

/** The words a printed word stands for, in order: its two words when it is two joined, else the word itself (lower case). */
export function partsOf(word: string, language: string): readonly string[] {
  const joined = JOINED[primary(language)];
  return (joined && joined[word.toLocaleLowerCase(language)]) ?? [word];
}

