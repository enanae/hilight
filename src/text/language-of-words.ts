/**
 * The language of a text in the Latin alphabet, told by its most common little words (story O2). A book's own
 * label is often wrong: a Spanish book from an online library may say it is English. Only a clear answer is given,
 * so that a book's label stands unless its text plainly says otherwise.
 */
import { wordKeyOf } from './word-key';


/** The commonest words of each language, chosen so that each list has words the others lack. */
const COMMON_WORDS: Record<string, string> = {
  en: 'the and of to is was that with he she it you his her which this have not but are were for had they',
  es: 'el la los las de que y en un una por con para del se no su al lo como más pero sus le ya era muy',
  fr: 'le la les de des et est un une du que qui dans pour pas ne il elle au sur avec se ce son sa était',
  de: 'der die das und ist nicht ein eine zu den dem mit sich auf des von er sie es ich war auch aber',
  it: 'il lo la gli le di che e è un una per non con del della si da in al come ma era sono',
  pt: 'o a os as de que e um uma não do da em para com se por mais no na ao foi era seu sua',
  nl: 'de het een en van ik te dat die in is niet op hij zij met voor was maar ze er aan',
  sv: 'och att det som en är på av för med till den inte har de jag om var så han hon ett',
  nb: 'og i det som en er på av for med til den ikke har de jeg om var så han hun et å',
  da: 'og i det som en er på af for med til den ikke har de jeg om var så han hun et at',
  fi: 'ja on ei se että oli hän mutta kun niin myös ole mitä joka tämä kuin olen sen nyt vain',
  tr: 've bir bu da de için ile ne çok gibi daha o ama var değil ben sen mi olan kadar',
  uk: 'і в не на що я з він як це до та але за у вона вони ми ти ви був було було його її від про ще вже',
  id: 'yang dan di dengan untuk dari ini itu tidak dia mereka akan ke pada ada adalah juga sudah saya aku kami karena bisa seperti oleh',
  pl: 'i w nie się na z że do to jest jak a ale o co po tak od za był jego',
  vi: 'và của là có không một những được người cho trong với các này đã khi như thì mà để',
};

const WORDS = new Map(Object.entries(COMMON_WORDS).map(([language, words]) => [language, new Set(words.split(' '))]));

/** Words a sample has at least before its language is told. */
const MIN_WORDS = 50;
/** The share of a sample's words that are common words of the language told, at least. */
const MIN_SHARE = 0.15;
/** How many times the runner-up's count the winner's must be, at least: Danish and Norwegian, say, stay untold. */
const MARGIN = 1.4;

/**
 * The sample's words as the lists write them: keyed by no language's rules (src/text/word-key.ts): composed (a
 * Vietnamese or Turkish book may store "ủ" or "ç" as a letter and a separate mark), lower case, the Turkish İ as i.
 */
function wordsOf(sample: string): string[] {
  return wordKeyOf(sample, 'und').match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
}

/** How far ahead of a third language two close ones must be (Swedish shares many of their little words too). */
const CLOSE_MARGIN = 1.15;

/**
 * Languages that share their common words, each with little words the other spells its own way: Danish af, at, mig,
 * efter, blev for Norwegian av, å, meg, etter, ble. Told apart by these when the common words leave them level.
 */
const CLOSE: Record<string, { other: string; own: Set<string> }> = {
  da: { other: 'nb', own: new Set('af at mig dig sig nu efter noget blev havde lidt hende hvad mod'.split(' ')) },
  nb: { other: 'da', own: new Set('av å meg deg seg nå etter noe ble hadde litt henne hva mot'.split(' ')) },
};

/**
 * Of two close languages level on common words, the one whose own spellings the sample has more of; null when those
 * do not tell either. A Danish text file opened as Spanish when Danish and Norwegian stayed untold (red team 21 Dec, F1).
 */
function closeWinner(words: readonly string[], first: string, second: string): string | null {
  if (CLOSE[first]?.other !== second) return null;
  const own = (language: string) => words.filter((word) => CLOSE[language]!.own.has(word)).length;
  const [a, b] = [own(first), own(second)];
  if (a === b) return null;
  return a > b ? first : second;
}

/** The language of a sample of text by its common words, or null when the sample is short or no language clearly wins. */
export function languageOfWords(sample: string): string | null {
  const words = wordsOf(sample);
  if (words.length < MIN_WORDS) return null;
  const counts = [...WORDS].map(([language, common]) => ({ language, count: words.filter((word) => common.has(word)).length }));
  counts.sort((a, b) => b.count - a.count);
  const [first, second, third] = counts;
  if (!first || first.count < words.length * MIN_SHARE) return null;
  if (!second || first.count >= second.count * MARGIN) return first.language;
  // Level with a close language, and clearly ahead of every other: their own spellings tell them apart.
  return !third || first.count >= third.count * CLOSE_MARGIN ? closeWinner(words, first.language, second.language) : null;
}
