/**
 * What a fixed expression means in its sentence.
 *
 * Where its dictionary definition is a machine translation of another dictionary's explanation (Bokmålsordboka's,
 * src/phrases/expressions.ts `machine`): those come out wrong too often to show as if certain: "den dag i dag" (to this
 * day) was "yet", "i veien" (in the way) "in the road" (Ane, 11 Dec). The sentence's own translation, with the
 * expression's words marked, says how the engine read them there; that part is used where it can be read and trusted
 * (translate-phrase.ts phraseInSentence), the machine definition elsewhere.
 *
 * Where it is an idiom whose words also make a plain phrase (a verb and a noun: "bajar la cabeza", to follow orders,
 * is also to lower one's head; "bussare alla porta", to come closer, also to knock at the door; 14 Dec comparison):
 * its words' own meanings come first and the idiom after them (`uncertain`), unless the sentence's translation has a
 * word of the idiom's definition ("vale la pena": "it's worth it"). An idiom is never left out: it is still offered.
 *
 * Nothing is downloaded or asked: only a translation this device can already make.
 */
import { useEffect, useState } from 'preact/hooks';
import type { ExpressionAt } from '../phrases/expressions';
import { grammarWords } from '../phrases/grammar-words';
import { grammarLists } from '../text/grammar-lists';
import { phraseInSentence } from '../phrases/translate-phrase';
import { targetLanguage, translate, translationSupport } from '../translate/translator';

/** The expression's part of its sentence's translation, where it is machine-defined and that part can be read; else null. */
export async function expressionInItsSentence(expression: ExpressionAt, sentence: string | null, from: string): Promise<string | null> {
  if (!expression.machine || !sentence) return null;
  const to = targetLanguage(from);
  if ((await translationSupport(from, to)) !== 'ready') return null;
  return phraseInSentence(expression.printed, sentence, from, to).catch(() => null);
}

/** English words too common to tell an idiom's definition from a plain phrase ("to", "one's", "someone"). */
const COMMON = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'onto', 'that', 'this', 'one', "one's", 'oneself', 'someone', "someone's", 'something', 'somebody', 'be', 'get', 'make', 'have', 'take', 'give', 'out', 'off', 'not']);

/** A text's English words, lower case, without the common ones above. */
function contentWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z'’]+/gu) ?? []).filter((word) => word.length > 2 && !COMMON.has(word));
}

/** Whether `words` stand in `text`, as words, allowing an English plural or verb ending ("doors", "knocked"). */
function standsIn(word: string, text: string): boolean {
  return new RegExp(`\\b${word.replace(/[^a-z']/gu, '')}(?:s|es|ed|d)?\\b`, 'u').test(text.toLowerCase());
}

/**
 * The nouns of a verb idiom that could be meant as they stand: each after an article ("la cabeza", "alla porta", "le
 * voile"), as a plain phrase has it. An idiom whose noun goes bare is a fixed verb ("darse cuenta", "tener lugar",
 * "hacer caso"), never read word by word. Only for a verb's idiom: its definition begins "to".
 */
function plainWords(expression: ExpressionAt, from: string): string[] {
  if (expression.pattern || expression.machine || !/^(?:\(not\) )?to\s/iu.test(expression.definition)) return [];
  const lists = grammarLists(from);
  const grammar = grammarWords(from);
  const words = expression.printed.toLocaleLowerCase(from).replaceAll('’', "'").split(/\s+/u);
  const nouns: string[] = [];
  words.forEach((printed, i) => {
    if (i === 0) return;
    // An article joined to the noun ("l'aria") or standing before it ("la", "alla").
    const elided = /^([\p{L}]+')(.+)$/u.exec(printed);
    const [before, word] = elided ? [elided[1]!, elided[2]!] : [words[i - 1]!, printed];
    const article = lists.has('articles', before) || lists.has('articles-or-pronouns', before) || lists.has('joined', before);
    if (article && word.length > 2 && !grammar(word)) nouns.push(word.replace(/[^\p{L}\p{M}'-]/gu, ''));
  });
  return nouns;
}

/** Whether the idiom may be meant word by word: then its words' own meanings come first until its sentence says. */
export function mayBeLiteral(expression: ExpressionAt, from: string): boolean {
  return plainWords(expression, from).length > 0;
}

/**
 * Whether the sentence's translation reads the idiom as the idiom: a word of its definition stands in it ("vale la
 * pena": "it's worth it"). False where it does not, which it also does not where the engine translates an idiom it
 * knows in other words ("dar la talla": "give the size"), so it is no proof that the words are meant as they stand.
 * True for an idiom that cannot be meant word by word; null where this device cannot translate.
 */
export async function idiomInSentence(expression: ExpressionAt, sentence: string | null, from: string): Promise<boolean | null> {
  if (!mayBeLiteral(expression, from)) return true;
  if (!sentence) return null;
  const to = targetLanguage(from);
  if ((await translationSupport(from, to)) !== 'ready') return null;
  const whole = await translate(sentence, from, to);
  if (!whole) return null;
  return contentWords(expression.definition.replace(/^\(not\) /u, '')).some((word) => standsIn(word, whole));
}

/**
 * The expression as its sentence reads it (see above): with its definition read off the translation where that is
 * better, and `uncertain` where it may be meant word by word and its sentence's translation does not show it is not.
 * It is never left out: the engine's word-by-word reading of an idiom it knows in other words looks the same as a
 * plain phrase (held-out UD text, 14 Dec: of 7 Spanish matches read word by word, 5 were the idiom).
 */
export async function expressionForSentence(expression: ExpressionAt, sentence: string | null, from: string): Promise<ExpressionAt> {
  const idiom = await idiomInSentence(expression, sentence, from).catch(() => null);
  if (idiom !== true) return { ...expression, uncertain: true };
  const read = await expressionInItsSentence(expression, sentence, from);
  return read ? { ...expression, definition: read } : expression;
}

/** expressionForSentence for a screen: the expression as given at once (uncertain where it may be literal), then as its sentence reads it once known. */
export function useExpressionForSentence<T extends ExpressionAt>(expression: T | null, sentence: string | null, from: string): T | null {
  const [read, setRead] = useState<{ key: string; expression: ExpressionAt } | null>(null);
  const key = expression ? `${from}\n${expression.printed}\n${expression.definition}\n${sentence ?? ''}` : '';
  useEffect(() => {
    if (!expression || (!expression.machine && !mayBeLiteral(expression, from))) return;
    let live = true;
    void expressionForSentence(expression, sentence, from).then((found) => live && setRead({ key, expression: found }));
    return () => void (live = false);
  }, [key]);
  if (!expression) return null;
  if (read && read.key === key) return { ...expression, ...read.expression } as T;
  return mayBeLiteral(expression, from) ? { ...expression, uncertain: true } : expression;
}
