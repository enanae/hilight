/**
 * The endings Turkish writes onto a noun, for the word panel's row of parts (Ane, 18 Dec 2026: "any other languages
 * missing the same?"): evlerimizden "from our houses" is ev + -ler "more than one" + -imiz "our" + -den "from". The
 * lookup already finds the dictionary form (fallback-forms.ts, the form tables); this names what is after it.
 *
 * Turkish endings come in a fixed order: more than one, then whose, then the case. Many forms can be read two ways
 * (evin is "your house" or "of the house"; evleri is "their house", "his houses" or "the houses"), and the sentence
 * says which. So a row is shown only where the letters can be read one way: a guess would mislead.
 */
import type { WordPart } from '../families/word-parts';

type Slot = { name: string; pattern: RegExp; meaning: string };

const PLURAL: Slot[] = [{ name: 'plural', pattern: /^l[ae]r/u, meaning: 'more than one' }];

/** Whose it is. A third person's ending is followed by an n before a case ending (evinden: ev + -i + -nden). */
const OWNERS: Slot[] = [
  { name: 'my', pattern: /^[ıiuü]?m/u, meaning: 'my' },
  { name: 'your', pattern: /^[ıiuü]?n/u, meaning: 'your' },
  { name: 'his', pattern: /^s?[ıiuü]/u, meaning: 'his, her, its' },
  { name: 'our', pattern: /^[ıiuü]?m[ıiuü]z/u, meaning: 'our' },
  { name: 'your-plural', pattern: /^[ıiuü]?n[ıiuü]z/u, meaning: 'your (plural)' },
  { name: 'their', pattern: /^l[ae]r[ıi]/u, meaning: 'their' },
];
const THIRD_PERSON = new Set(['his', 'their']);

const CASES: Slot[] = [
  { name: 'object', pattern: /^y?[ıiuü]/u, meaning: 'the (object)' },
  { name: 'to', pattern: /^y?[ae]/u, meaning: 'to' },
  { name: 'in', pattern: /^[dt][ae]/u, meaning: 'in, at, on' },
  { name: 'from', pattern: /^[dt][ae]n/u, meaning: 'from' },
  { name: 'of', pattern: /^n?[ıiuü]n/u, meaning: 'of' },
  { name: 'with', pattern: /^y?l[ae]/u, meaning: 'with' },
];

/** The case endings after a third person's "his" or "their": each starts with n (evini, evine, evinde, evinden, evinin). */
const CASES_AFTER_THIRD: Slot[] = [
  { name: 'object', pattern: /^n[ıiuü]/u, meaning: 'the (object)' },
  { name: 'to', pattern: /^n[ae]/u, meaning: 'to' },
  { name: 'in', pattern: /^nd[ae]/u, meaning: 'in, at, on' },
  { name: 'from', pattern: /^nd[ae]n/u, meaning: 'from' },
  { name: 'of', pattern: /^n[ıiuü]n/u, meaning: 'of' },
  { name: 'with', pattern: /^y?l[ae]/u, meaning: 'with' },
];

type Reading = { letters: string; slot: Slot }[];

/** Every way the letters after the word read as endings in their order; [] when none does. */
function readings(rest: string, stemEndsInOwner = false): Reading[] {
  const found: Reading[] = [];
  const step = (at: number, stage: number, owner: string | null, sofar: Reading) => {
    if (at === rest.length) {
      if (sofar.length > 0) found.push(sofar);
      return;
    }
    const stages = [PLURAL, OWNERS, owner && THIRD_PERSON.has(owner) ? CASES_AFTER_THIRD : CASES];
    for (let next = stage; next < stages.length; next++) {
      for (const slot of stages[next]!) {
        const match = slot.pattern.exec(rest.slice(at));
        if (!match || match[0] === '') continue;
        step(at + match[0].length, next + 1, next === 1 ? slot.name : owner, [...sofar, { letters: match[0], slot }]);
      }
    }
  };
  step(0, 0, null, []);
  // A word that ends in "its" itself (Eminönü, a compound: the front of Önü) takes the n before a case ending too:
  // Eminönü'nde. Read so as well, which makes the letters read two ways where they also read as "your".
  if (stemEndsInOwner) step(0, 2, 'his', []);
  return found;
}

/** A word's last consonant softened before a vowel: kitap, kitabı; ağaç, ağacı; renk, rengi. */
const SOFTENED: Record<string, string[]> = { p: ['b'], ç: ['c'], t: ['d'], k: ['ğ', 'g'] };

/** The spellings the dictionary form takes inside a longer word. */
function stems(word: string): string[] {
  const last = word.slice(-1);
  return [word, ...(SOFTENED[last] ?? []).map((soft) => word.slice(0, -1) + soft)];
}

/** Pronouns change shape before their endings (bunu, bana, benim), which the noun endings would misread. */
const PRONOUNS = new Set(['ben', 'sen', 'o', 'biz', 'siz', 'onlar', 'bu', 'şu', 'kendi', 'hepsi', 'biri', 'kim', 'ne', 'hangi', 'birbiri']);

/** Nouns in -ma and -me that are things of their own: dondurmadan is "from the ice cream" more often than "without freezing". */
const THINGS = new Set([
  'dondurma', 'sözleşme', 'dolma', 'kıyma', 'anlaşma', 'açıklama', 'uygulama', 'araştırma', 'düzenleme', 'inceleme', 'yarışma', 'görüşme', 'ödeme', 'gelişme',
  'basma', 'yazma', 'konuşma', 'karşılaşma', 'buluşma', 'oylama',
]);

/**
 * A verb with -meden, -madan: beklemeden is bekle + "without doing", and was bekleme + "from" (28 Dec 2026). `isVerb`:
 * whether a spelling is a verb's dictionary form (kelimeden is "from the word": there is no kelimek).
 */
export function turkishWithout(printed: string, isVerb: (infinitive: string) => boolean): WordPart[] | null {
  const [, stem, ending] = /^(.{2,})(m[ae]d[ae]n)$/u.exec(printed.toLocaleLowerCase('tr')) ?? [];
  if (!stem || !ending || THINGS.has(stem + ending.slice(0, 2)) || !isVerb(`${stem}${ending.slice(0, 2)}k`)) return null;
  return [{ text: stem, meaning: null }, { text: `-${ending}`, meaning: 'without doing; before doing (gelmeden önce: before coming)' }];
}

/**
 * The endings of a Turkish word as printed after `word`, its dictionary form: the word, then each ending with a hyphen
 * before it and what it adds. Null when the print is the word itself, does not start with it, or its endings read more
 * than one way or not at all. Only for a noun or adjective (`partOfSpeech`, the dictionary's word class).
 */
export function turkishPieces(printed: string, word: string, partOfSpeech: string | null = null): WordPart[] | null {
  // Only nouns and adjectives: a verb's endings are other endings (yapma, süze; held-out check, 18 Dec 2026).
  if (!/^(?:noun|proper noun|adjective)$/iu.test(partOfSpeech ?? '') || PRONOUNS.has(word.toLocaleLowerCase('tr'))) return null;
  // A name keeps its endings after an apostrophe: İstanbul'da.
  const lower = printed.replace(/['’]/gu, '').toLocaleLowerCase('tr');
  const base = word.toLocaleLowerCase('tr');
  if ([...base].length < 2) return null;
  const stem = stems(base).find((spelling) => lower.startsWith(spelling) && lower.length > spelling.length);
  if (!stem) return null;
  const all = readings(lower.slice(stem.length), /[ıiuü]$/u.test(stem));
  const shown = new Set(all.map((reading) => reading.map((piece) => `${piece.letters}:${piece.slot.meaning}`).join('|')));
  if (shown.size !== 1) return null;
  return [{ text: word, meaning: null }, ...all[0]!.map((piece) => ({ text: `-${piece.letters}`, meaning: piece.slot.meaning }))];
}
