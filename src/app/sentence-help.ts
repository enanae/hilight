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
import { descriptionOf } from '../languages/all';
import { useEffect } from 'preact/hooks';
import { classInSentence } from './class-in-sentence';
import { normalizeWord, tokenize, wordKey } from '../text/tokenizer';
import { knownTranslation, knownWordTranslation, targetLanguage, translate, translateWord, translationSupport, type WordTranslation } from '../translate/translator';
import type { DictionaryEntry } from '../types';
import { lookupWord } from '../dictionary/lookup';
import { loadWordTypes } from '../dictionary/word-types';
import { expressionInSentence, loadExpressions, type ExpressionAt } from '../phrases/expressions';
import { ownWords, type SentenceTranslations } from '../dictionary/sense-fit';
import { entryWithPronominal, pronominalFor } from './pronominal-senses';
import { hasLevelOf } from '../forms/word-pairs';
import { standsFor } from '../vocab/stands-for';
import { senseClass, shownSense } from '../practice/word-class';
import { entryShowing, isDefinitionKnown } from './shown-definition';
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
 * The saved word's entry with the definition shown for it in `sentence` first (shown-definition.ts), once the sentence
 * is translated where this device can; with `translated` false, without waiting for that.
 */
export async function entryForSentence(entry: DictionaryEntry, word: string, sentence: string | null, lang: string, { translated = true } = {}): Promise<DictionaryEntry> {
  const types = await loadWordTypes(lang).catch(() => null);
  const matches = (key: string) => standsFor(key, word, lang);
  const around = sentence ? splitAtWord(sentence, lang, matches) : null;
  const shown = { language: lang, word, around };
  if (!around) return entryShowing(entry, shown, types);
  // Inside a fixed expression the word means the expression's meaning ("a través del vidrio": a través de, across).
  // Found before the translation is waited for: a card waits only so long for that (FIT_WAIT_MS in entry-for-card.ts), and the
  // expression was lost whenever the translation came later (Ane, 11 Dec: "lette etter" asked "after").
  await loadExpressions(lang);
  const expression = expressionInSentence(sentence!, around.word, lang, matches);
  // An idiom that may be meant word by word ("bajó la cabeza": lowered her head) comes after the word's own meanings where the translation says so.
  const read = expression && (await within(EXPRESSION_WAIT_MS, expressionForSentence(expression, sentence, lang), expressionUntranslated(expression, lang)));
  if (read) return withExpressionFirst(read.uncertain ? entryShowing(entry, shown, types) : entry, read);
  const known = isDefinitionKnown(entry, shown);
  const [translations, printed] = await Promise.all([known || !translated ? null : translateAround(around, lang).catch(() => null), printedEntry(around, lang, entry)]);
  const here = entryShowing(printed, { language: lang, word: printed.word, around, translations }, types);
  const form = normalizeWord(around.word, lang);
  const partner = partnerEntry(entry, here, form, lang);
  if (partner) return partner;
  const pronominal = await pronominalFor(around, lang, printed);
  const fitted = entryShowing(entryWithPronominal(entry, pronominal, translations), { ...shown, translations }, types);
  // A language pack finds a printed form's dictionary form from the sentence; the form alone can be another word (Korean 다가가 "multivalent").
  if (known || pronominal || printed === entry || descriptionOf(lang)?.words?.needsLanguagePack === 'yes') return fitted;
  return withPrintedSense(fitted, here, form);
}

/**
 * The entry a card asks where the sentence prints another word that only shares the level of the saved one
 * (forms/word-pairs.ts): Spanish "abuela" has the level of abuelo, and is "grandmother". Practice asked abuelo,
 * "grandfather", over a sentence with "abuela" (simulated readers, 28 Dec 2026). So is "mejor" asked as "better" and not
 * as bueno, "good", and "mich" as "me" and not as ich, "I". Null where the sentence prints the saved word or a form of
 * it, or a word with the same definition ("vieja": viejo, "old"). A participle is a form of its verb, whose definition it is asked by.
 */
export function partnerEntry(saved: DictionaryEntry, printed: DictionaryEntry, form: string, language: string): DictionaryEntry | null {
  const here = shownSense(printed);
  if (!here || senseClass(shownSense(saved) ?? undefined) === 'verb') return null;
  const isOfForm = printed.definitions.includes(here);
  const partner = isOfForm ? form : (here.of ?? printed.lemma);
  if (!partner || !hasLevelOf(language, partner, saved.word) || saved.definitions.some((sense) => sense.text === here.text)) return null;
  const senses = isOfForm ? printed.definitions : printed.lemmaDefinitions!.filter((sense) => sense.of === here.of);
  const definitions = senses.filter((sense) => !sense.formOf).map((sense) => ({ ...sense, printed: partner }));
  return { word: partner, phonetic: isOfForm ? printed.phonetic : '', definitions };
}

/** The word that a card's entry is of: the partner of the saved word that its sentence prints (partnerEntry), else the saved word. */
export function wordOfEntry(entry: DictionaryEntry, saved: string): string {
  return shownSense(entry)?.printed === entry.word ? entry.word : saved;
}

/**
 * The entry with the own sense of the printed `form` (`printed`: its entry) first, as the word panel shows it, where the dictionary form's says
 * something else: Italian "apposta" is "on purpose" and not "to affix" (apporre), Portuguese "mágica" is "magic" and
 * not "a magician". That is where it is another kind of word, or HiLight has a definition for that very spelling; a
 * form of a verb keeps its verb's definition where HiLight has written that too ("to be" for era, not "was"). The
 * sense says which form it is of, and the card names the word by it.
 */
export function withPrintedSense(entry: DictionaryEntry, printed: DictionaryEntry, form: string): DictionaryEntry {
  const here = shownSense(printed);
  const asked = shownSense(entry);
  if (!here || !asked) return entry;
  const isSaidHere = here.ownSense && !(senseClass(here) === 'verb' && asked.ownSense);
  if (!isSaidHere && senseClass(here) === senseClass(asked)) return entry;
  // A definition of the form itself is named by it; one of its dictionary form is the entry's own.
  const first = printed.definitions.includes(here) ? { ...here, printed: form } : here;
  return { ...entry, definitions: [first, ...entry.definitions.filter((sense) => sense.text !== here.text)] };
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
  return descriptionOf(from)?.definitions?.nounsForActs === 'yes' ? { ...read, nounsForActs: true } : read;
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

/**
 * The word read off its sentence's translation, for a word the dictionary has no entry for; null when it cannot be.
 * A word the translation keeps as it is `printed` is a name, and the words beside it are not its definition: Vocabulary
 * gave Hagrid in "Hagrid se retrasa" the definition "Hagrid late" (Ane, 30 Dec 2026).
 */
export function wordFromSentence(translations: SentenceTranslations | null, printed: string | undefined): string | null {
  const words = ownWords(translations);
  return words?.split(' ').find((word) => word.toLowerCase() === printed?.toLowerCase()) ?? words;
}
