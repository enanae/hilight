/**
 * The word's sentence, translated, helping its definition on every screen that shows one (the word panel, Sort,
 * Practice and the Vocabulary word page) and in every language:
 * - when the dictionary has several senses, the one that fits the word's part of the translation comes first
 *   (sense-fit.ts);
 * - when the dictionary has none, the word's part of the translation stands in for a definition, marked as coming
 *   from the sentence translation (FromSentence.tsx).
 *
 * The word's part of the translation comes from the on-device engine's own word alignment (translateWord), trusted
 * only when marking the word left the translation as it was. Otherwise, and with the browser's own translator, which
 * keeps no alignment, it is read off a second translation without the word.
 *
 * Two more readings guard against the translation model's slips. A word whose mark comes back empty (it turned into no
 * word of its own, so does a grammar job) is checked against the translation without it: "¿ya conocías a Quirrell?"
 * came back "you <b></b>already knew Quirrell", and "already" is what ya added. And the word's clause is translated
 * alone too, a second reading of the word that comes first when it says something (sense-fit.ts).
 *
 * Sentences are translated only where this device can without a download or a question, so nothing here asks the
 * reader anything or sends the text anywhere.
 */
import { useEffect } from 'preact/hooks';
import { classInSentence } from './class-in-sentence';
import { normalizeWord, tokenize, wordKey } from '../text/tokenizer';
import { knownTranslation, knownWordTranslation, targetLanguage, translate, translateWord, translationSupport, type WordTranslation } from '../translate/translator';
import type { Definition, DictionaryEntry } from '../types';
import { lookupWord } from '../dictionary/lookup';
import { sameDefinition } from '../dictionary/wiktionary';
import { expressionInSentence, loadExpressions, type ExpressionAt } from '../phrases/expressions';
import { fittingSense, ownWords, type SentenceTranslations } from '../dictionary/sense-fit';
import { primaryLanguage } from '../text/word-key';
import { classAfterPronoun, entryWithPronominal, pronominalFor } from './pronominal-senses';
import { MOST_WORDS, sentenceWithout, wordsAdded } from '../dictionary/word-by-translation';
import { expressionForSentence, expressionUntranslated } from './expression-meaning';

/** A word's sentence, cut at the word: the text before it, the word as printed, and the text after it. */
export interface WordInSentence {
  sentence: string;
  before: string;
  word: string;
  after: string;
  /** The word's class in this sentence, where the language's analyser gives one (Token.wordClass). */
  wordClass?: string;
}

/** The sentence cut at the first word whose key `matches`; null when no word of it does. */
export function splitAtWord(sentence: string, lang: string, matches: (key: string) => boolean): WordInSentence | null {
  const tokens = tokenize(sentence, lang);
  const at = tokens.findIndex((token) => token.isWord && matches(wordKey(token, lang)));
  if (at < 0) return null;
  const text = (from: number, to?: number) =>
    tokens
      .slice(from, to)
      .map((token) => token.text)
      .join('');
  const { text: word } = tokens[at]!;
  const before = text(0, at);
  const after = text(at + 1);
  const wordClass = tokens[at]!.wordClass ?? classInSentence(before, lang, word, after);
  return { sentence, before, word, after, ...(wordClass && { wordClass }) };
}

/** Punctuation that ends a clause, in the scripts of the app's languages. */
const CLAUSE_END = /[,;:.!?¿¡…"“”„«»‹›()[\]{}—–、。，；：！？「」『』（）《》〈〉،؛؟।]/u;

/** Fewer words than this make no clause worth translating alone: "et tint ferme" says too little to read a word by. */
const CLAUSE_WORDS = 4;

/**
 * The word with only its clause around it (the text between the punctuation marks before and after it), when that is
 * not the whole sentence and has enough words to read the word by; null otherwise.
 */
export function clauseAround(around: WordInSentence, lang: string): { before: string; after: string } | null {
  const before = around.before.split(CLAUSE_END).pop()!.trimStart();
  const after = around.after.split(CLAUSE_END)[0]!.trimEnd();
  if (before === around.before && after === around.after) return null;
  const words = tokenize(`${before}${around.word}${after}`, lang).filter((token) => token.isWord).length;
  return words >= CLAUSE_WORDS ? { before, after } : null;
}

/**
 * The sentence's translation and the word's part of it, once this device has made them; null until then, or where it
 * cannot translate without a download or a question. Re-renders when they arrive.
 */
export function useSentenceTranslations(around: WordInSentence | null, from: string): SentenceTranslations | null {
  const to = targetLanguage(from);
  const key = around ? `${around.before}\u0000${around.word}\u0000${around.after}` : null;
  useEffect(() => {
    if (around) void translateAround(around, from).catch(() => {});
  }, [key, from, to]);
  return knownSentenceTranslations(around, from);
}

/**
 * Translate the sentence and find the word's part of it, where this device can without a download or a question; the
 * results stay on the page for knownSentenceTranslations. Null where it cannot.
 */
export async function translateAround(around: WordInSentence, from: string): Promise<SentenceTranslations | null> {
  const to = targetLanguage(from);
  if ((await translationSupport(from, to)) !== 'ready') return null;
  const clause = clauseAround(around, from);
  const [whole, word] = await Promise.all([
    translate(around.sentence, from, to),
    translateWord(around.before, around.word, around.after, from, to),
    clause && translateWord(clause.before, around.word, clause.after, from, to),
  ]);
  if (!trusted(word, whole) || word!.words.length === 0) await translate(sentenceWithout(around.before, around.after), from, to);
  return knownSentenceTranslations(around, from);
}

/**
 * The entry with the sense that fits the word in `sentence` first (entryFittingSentence), once the sentence is
 * translated where this device can; the entry itself where it cannot, or when the word is not in the sentence.
 */
export async function entryForSentence(entry: DictionaryEntry, sentence: string | null, lang: string, matches: (key: string) => boolean): Promise<DictionaryEntry> {
  const around = sentence ? splitAtWord(sentence, lang, matches) : null;
  if (!around) return entry;
  // Inside a fixed expression the word means the expression's meaning ("a través del vidrio": a través de, across).
  // Found before the translation is waited for: a card waits only so long for that (Practice's FIT_WAIT_MS), and the
  // expression was lost whenever the translation came later (Ane, 11 Dec: "lette etter" asked "after").
  await loadExpressions(lang);
  const expression = expressionInSentence(sentence!, around.word, lang, matches);
  // An idiom that may be meant word by word ("bajó la cabeza": lowered her head) comes after the word's own meanings where the translation says so.
  const read = expression && (await within(EXPRESSION_WAIT_MS, expressionForSentence(expression, sentence, lang), expressionUntranslated(expression, lang)));
  if (read) return withExpressionFirst(entry, read);
  const [translations, pronominal] = await Promise.all([
    translateAround(around, lang).catch(() => null),
    printedEntry(around, lang, entry).then((printed) => pronominalFor(around, lang, printed)),
  ]);
  return entryFittingSentence(entryWithPronominal(entry, pronominal, translations), translations, classAfterPronoun(around, lang, entry));
}

/**
 * How long a card waits for its sentence's translation to say what a machine-defined expression means there, before
 * it takes the expression's own definition: less than Practice waits for the whole fit (FIT_WAIT_MS), so that the
 * expression is never lost to that wait.
 */
const EXPRESSION_WAIT_MS = 900;

/** The promise's value, or `otherwise` once `ms` have passed. */
function within<T>(ms: number, promise: Promise<T>, otherwise: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => (timer = setTimeout(() => resolve(otherwise), ms)));
  return Promise.race([promise.catch(() => otherwise), late]).finally(() => clearTimeout(timer));
}

/** The entry with the expression's meaning first among the word's own, named with the expression: "a través de: across". */
export function withExpressionFirst(entry: DictionaryEntry, expression: ExpressionAt): DictionaryEntry {
  const sense = { partOfSpeech: '', text: `${expression.text}: ${expression.definition}`, expression: expression.text };
  // One that may be meant word by word comes after the word's own meanings (expression-meaning.ts).
  return { ...entry, definitions: expression.uncertain ? [...entry.definitions, sense] : [sense, ...entry.definitions] };
}

/**
 * The entry of the word as the sentence prints it. Practice asks a word by its dictionary form (deslizar), whose entry
 * cannot say which person the printed form is (deslizaba: I or he), so the pronoun before it ("la serpiente se
 * deslizaba", slithered) went unseen and Practice asked "to slip (to give discreetly)" (Ane, 10 Dec). The printed
 * form's entry is mostly stored already, since the reader looked it up when marking it. The given entry when the
 * printed form is that word, or its lookup fails.
 */
async function printedEntry(around: WordInSentence, lang: string, entry: DictionaryEntry): Promise<DictionaryEntry> {
  const printed = normalizeWord(around.word, lang);
  if (!printed || printed === entry.word.toLowerCase()) return entry;
  const result = await lookupWord(lang, printed, { background: true }).catch(() => null);
  return result?.ok ? result.entry : entry;
}

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();

/** Whether the engine's alignment can be read: marking the word left the translation as it was. */
function trusted(word: { sentence: string } | null | undefined, whole: string): boolean {
  return !!word && same(word.sentence, whole);
}

/** The languages that say with a noun what English says with a verb (SentenceTranslations.nounsForActs). */
const NOUNS_FOR_ACTS = new Set(['ar']);

/** The sentence's translation and the word's part of it, as far as this page has them, translating nothing; reads translationsVersion. */
export function knownSentenceTranslations(around: WordInSentence | null, from: string): SentenceTranslations | null {
  if (!around) return null;
  const to = targetLanguage(from);
  const whole = knownTranslation(around.sentence, from, to);
  if (whole === null) return null;
  const clause = clauseAround(around, from);
  const read = translationsFrom({
    whole,
    to,
    word: knownWordTranslation(around.before, around.word, around.after, from, to),
    without: knownTranslation(sentenceWithout(around.before, around.after), from, to),
    inClause: clause ? knownWordTranslation(clause.before, around.word, clause.after, from, to) : undefined,
  });
  return NOUNS_FOR_ACTS.has(primaryLanguage(from)) ? { ...read, nounsForActs: true } : read;
}

/** What this page has translated for a word's sentence (null or undefined: not, or not yet). */
export interface TranslatedParts {
  whole: string;
  to: string;
  /** The sentence with the word marked, and the words the mark wrapped. */
  word: WordTranslation | null | undefined;
  /** The sentence without the word. */
  without: string | null;
  /** The word's clause alone, the word marked. */
  inClause?: WordTranslation | null;
}

/**
 * The word's own words, read off its sentence's translations: the engine's mark when it can be trusted, else what the
 * word adds to the translation without it. An empty mark may be the engine's slip rather than a grammar word, so what
 * the word adds tells there too ("you <b></b>already knew" for ya: "already"). Pure.
 */
export function translationsFrom({ whole, to, word, without, inClause }: TranslatedParts): SentenceTranslations {
  const added = without === null ? null : wordsAdded(whole, without);
  const addedWords = added && added.words.length <= MOST_WORDS ? added.words : null;
  const second = inClause ? { clause: inClause.words } : {};
  const read = { whole, own: addedWords, to, ...(addedWords && addedWords.length > 1 ? { places: added!.places } : {}), ...second };
  if (!trusted(word, whole)) return read;
  if (word!.words.length > 0 || !addedWords || addedWords.length === 0) return { whole, own: word!.words, to, ...second };
  return { ...read, emptyMark: true };
}

/** The word read off its sentence's translation, for a word the dictionary has no entry for; null when it cannot be. */
export function wordFromSentence(translations: SentenceTranslations | null): string | null {
  return ownWords(translations);
}

/**
 * The entry with the sense that fits the word in its sentence moved first (fittingSense: of its analysed class, read
 * off its sentence's translation); the entry itself when none fits. The word's own
 * senses and its dictionary form's are weighed together: "era" in "la letra era elegante" is "was", so ser's "to be"
 * comes first, before the noun "era, age"; the other senses of ser stay under ser.
 */
export function entryFittingSentence(entry: DictionaryEntry, translations: SentenceTranslations | null, wordClass?: string | null): DictionaryEntry {
  if (!translations && !wordClass) return entry;
  const own = entry.definitions.filter((d) => !d.formOf);
  const lemma = (entry.lemmaDefinitions ?? []).filter((d) => !d.formOf);
  const senses = [...own, ...lemma];
  if (senses.length < 2) return entry;
  const fitted = fittingSense(senses, translations, wordClass);
  if (fitted <= 0 || (own.length === 0 && fitted === 0)) return entry;
  return withSenseFirst(entry, senses[fitted]!);
}

/** The entry with `first`, one of its own senses or of its dictionary form's, moved to the front of the senses it is shown with. */
function withSenseFirst(entry: DictionaryEntry, first: Definition): DictionaryEntry {
  const firstOf = (list: Definition[]) => [first, ...list.filter((d) => d !== first)];
  if (entry.definitions.includes(first)) return { ...entry, definitions: firstOf(entry.definitions) };
  if (!entry.definitions.some((d) => !d.formOf)) return { ...entry, lemmaDefinitions: firstOf(entry.lemmaDefinitions ?? []) };
  return { ...entry, definitions: [first, ...entry.definitions], lemmaDefinitions: (entry.lemmaDefinitions ?? []).filter((d) => d !== first) };
}

/**
 * The entry with the sense the reader picked (sense-picks.ts) first, as every screen shows it: Practice asks it, as
 * the word panel's Here does. The entry itself when no pick is kept or the pick is none of its senses.
 */
export function entryWithPick(entry: DictionaryEntry, picked: string | null): DictionaryEntry {
  // A sense picked for the word alone says nothing about it inside an expression: "om" picked as "about" is still
  // "be om: to ask for" in "det du ba meg om" (Ane, 11 Dec).
  if (picked === null || entry.definitions[0]?.expression !== undefined) return entry;
  const senses = [...entry.definitions.filter((d) => !d.formOf), ...(entry.lemmaDefinitions ?? []).filter((d) => !d.formOf)];
  const first = senses.find((d) => d.text === picked) ?? senses.find((d) => sameDefinition(d.text, picked));
  return first && first !== senses[0] ? withSenseFirst(entry, first) : entry;
}
