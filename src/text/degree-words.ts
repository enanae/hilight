/**
 * The class of a word read off the word before it, for languages whose words no analyser classes (Token.wordClass).
 *
 * The words that say it are counted in real text for every language (src/text/grammar-lists.ts, built by
 * tools/build-grammar-words.ts), not typed per language: before 11 Dec 2026 these rules held in Spanish and a few
 * other languages only.
 *
 * - After a word that only ever comes before an adjective or an adverb ("muy", "very", "veldig"), the word is an
 *   adjective or adverb: "Harry había sido siempre flaco y muy bajo" is "short", not the preposition "under" (Ane's
 *   word panel, 10 Dec 2026).
 * - After an article ("una", "en", "ein"), or an article and a short adjective that stands before nouns ("una gran"),
 *   it is a noun: "una gran cantidad de retratos" is "amount", not the slang adverb "a hell of a lot" (10 Dec 2026).
 *   An article that is also a pronoun before a verb ("la vi", I saw her) makes it a noun only when it cannot be a verb.
 * - After an infinitive marker or a modal verb ("å", "vil", "can", "puede"), perhaps with a short adverb between, it
 *   is a verb: "Han vil også drikke" is the verb drikke, not the noun "a drink" (11 Dec 2026).
 */
import { everyForm, loadedParadigms } from '../forms/paradigms';
import { grammarLists } from './grammar-lists';
import { isNounAfterHave, isParticipleAfterHelpingVerb, isStateAfterToBe } from './helping-verbs';
import { modernForm } from '../forms/registry';
import { primaryLanguage } from './word-key';

/** The class the analysers name an adjective-or-adverb slot by; see SECTIONS_OF_CLASS in sense-fit.ts. */
export const AFTER_DEGREE_WORD = 'adjective or adverb';
/** A participle that says how something is: its adjective, or its verb where the dictionary has none. */
export const ADJECTIVE_BEFORE_VERB = 'adjective before verb';

/** Whether the word right before (the sentence's text before the word) is an article that may also be a pronoun. */
export function afterArticleOrPronoun(before: string, lang: string): boolean {
  if (!/\p{L}\s+$/u.test(before)) return false;
  const last = before.toLowerCase().match(/\p{L}+/gu)?.at(-1);
  return last !== undefined && grammarLists(lang).has('articles-or-pronouns', last);
}

/** The class the analysers name a noun by; see SECTIONS_OF_CLASS in sense-fit.ts. */
export const AFTER_ARTICLE = 'noun';

/**
 * The class after a preposition or "the" in the languages of numberMayStand: Spanish dos in "con dos minaretes" was
 * "dung", a child's word, and cuatro in "con cuatro años" a guitar (26 Dec 2026).
 */
export const NOUN_OR_NUMBER = 'noun or number';

/** The class the analysers name a verb by; see SECTIONS_OF_CLASS in sense-fit.ts. */
export const BEFORE_INFINITIVE = 'verb';

/** The class of a word before a noun, after an article: its adjective or number, or its noun where it has neither ("the press conference"). */
export const BEFORE_NOUN = 'adjective, else number, else noun';
/** The class of a word that is anything but a verb. */
export const NOT_A_VERB = 'noun, adjective or adverb';
/** An Arabic word that describes the noun before it (class-in-sentence.ts), where the dictionary has it as an adjective. */
export const ADJECTIVE_OF_ITS_NOUN = 'adjective, else noun';

/**
 * The languages that put an adjective between an article and its noun and write the noun with no capital. Of the words
 * that can be a noun and an adjective or a number, after an article or a noun-after word and before an ordinary word,
 * the share that are not nouns (Universal Dependencies, dev and test, 23 Dec 2026): English 450 of 479, Danish 45 of 47,
 * Norwegian 228 of 240, Swedish 38 of 42, Dutch 54 of 68. German nouns are told by their capital.
 * Russian 395 of 464, Polish 400 of 501 (UD, 24 Dec 2026: красном in "в красном песке" was "a member of the Red
 * Guard"); not Finnish or Turkish, where the count does not say so.
 */
const ADJECTIVE_BEFORE_NOUN: ReadonlySet<string> = new Set(['en', 'da', 'nb', 'nn', 'sv', 'nl', 'ru', 'uk', 'pl']);

/**
 * The languages that put most adjectives after the noun, and only some before it ("un fuerte deseo", but "un deseo
 * fuerte"). There a word counted before nouns (the before-noun list) is read as the adjective, where an ordinary word
 * follows, and any other word as the noun. Such words are not nouns in Spanish 323 of 329, French 139 of 139, Italian
 * 191 of 191 and Portuguese 78 of 79 (Universal Dependencies, dev and test, 26 Dec 2026). "Sentía un fuerte deseo"
 * showed fuerte as "fort, stronghold".
 */
const SOME_ADJECTIVES_BEFORE_NOUN: ReadonlySet<string> = new Set(['es', 'fr', 'it', 'pt']);

/** French "un certain temps" is "some time": before a noun, the word is a determiner, not the adjective "sure". */
const FRENCH_CERTAIN: ReadonlySet<string> = new Set(['certain', 'certaine']);

/** Whether a word between an article and an ordinary word is the adjective of that word. */
function describesNextWord(word: string | undefined, lang: string): boolean {
  if (mostlyNoun(word, lang)) return false;
  const language = primaryLanguage(lang);
  if (ADJECTIVE_BEFORE_NOUN.has(language)) return true;
  return SOME_ADJECTIVES_BEFORE_NOUN.has(language) && word !== undefined && grammarLists(lang).has('before-noun', word.toLowerCase());
}

/** "A" and "some": the word after one is the noun, not a number (French "un cent", a cent). */
const INDEFINITE: ReadonlySet<string> = new Set(['un', 'una', 'uno', 'une', 'unos', 'unas', 'um', 'uma', 'uns', 'umas', 'des']);

/**
 * Whether a number may stand after `last`, a preposition or an article. Only in the languages where a number before its
 * noun is not already read as one (BEFORE_NOUN): Swedish "om sex" is about sex, and "om sex dagar" in six days.
 * Italian "i venti" is the winds, "il venti maggio" and "con venti gatti" the number.
 */
function numberMayStand(last: string, word: string | undefined, lang: string): boolean {
  if (ADJECTIVE_BEFORE_NOUN.has(primaryLanguage(lang)) || INDEFINITE.has(last)) return false;
  return !(primaryLanguage(lang) === 'it' && last === 'i' && word === 'venti');
}

/** Norwegian "et tre", "et stort tre" (Nynorsk "eit tre"): a tree. "Under et tre sitter en rev" was "three" (26 Dec 2026). */
const NORWEGIAN_A_TREE = /(?<!\p{L})ei?t\s+(?:\p{L}+t\s+|lite\s+)?$/iu;
const isNorwegianTree = (before: string, word: string | undefined, lang: string): boolean =>
  word === 'tre' && ['nb', 'nn', 'no'].includes(primaryLanguage(lang)) && NORWEGIAN_A_TREE.test(before);

/**
 * The class after an article or another word a noun follows. In a language of ADJECTIVE_BEFORE_NOUN, where the next word is an ordinary word too, the
 * word before it is its adjective: "an annual contest" showed "a plant that only lives for one year". Of 347 such words
 * that can be both, 332 are adjectives (UD English EWT and GUM, dev and test, 23 Dec 2026). A word that is nearly always a
 * noun stays one: "the money belonging to them" showed money as "cool; excellent".
 */
function classBeforeNoun(last: string, after: string, lang: string, word?: string): string {
  const noun = numberMayStand(last, word, lang) ? NOUN_OR_NUMBER : AFTER_ARTICLE;
  if (!describesNextWord(word, lang)) return noun;
  const next = /^\s+(\p{Ll}+)(?![\p{L}'’])/u.exec(after)?.[1];
  const lists = grammarLists(lang);
  if (next === undefined || lists.has('grammar', next) || lists.has('mostly-verb', next)) return noun;
  return primaryLanguage(lang) === 'fr' && word !== undefined && FRENCH_CERTAIN.has(word.toLowerCase()) ? 'determiner' : BEFORE_NOUN;
}

/** Whether the word is nearly always a noun in counted text, whatever stands beside it. */
function mostlyNoun(word: string | undefined, lang: string): boolean {
  return word !== undefined && grammarLists(lang).has('mostly-noun', word);
}

/** Whether the words before (the last two) put an infinitive next: a modal verb or å, perhaps with a short adverb after. */
function beforeInfinitive(last: string, second: string | undefined, lang: string): boolean {
  const lists = grammarLists(lang);
  if (lists.has('infinitive-before', last)) return true;
  return second !== undefined && lists.has('infinitive-before', second) && lists.has('between', last);
}

/**
 * Whether the last word before is a subject pronoun that starts its clause ("Hun lytter", "og jeg vet"): the word
 * after one is its verb (the Norwegian walk, 11 Dec: "Hun lytter" read lytter as "a listener"). Not after another word
 * of the clause ("sa han glad"), where the pronoun follows its verb.
 */
function afterSubjectAtClauseStart(before: string, last: string, lang: string): boolean {
  const lists = grammarLists(lang);
  if (!lists.has('subject', last)) return false;
  const earlier = before.replace(/\p{L}+\s+$/u, '').trimEnd();
  if (earlier === '' || /[^\p{L}\p{M}\p{N}'’-]$/u.test(earlier)) return true;
  const previous = earlier.toLowerCase().match(/\p{L}+$/u)?.[0];
  return previous !== undefined && lists.has('conjunctions', modernForm(lang, previous));
}

/**
 * Spanish and Portuguese "to be" for how something is just now: "está [ocupado]" is "busy", where the verb "to occupy" was
 * shown (26 Dec 2026). The adjective where the dictionary has one, else the verb ("está [haciendo]"), and never a noun ("está
 * [hecho]", not "fact"); the sentence's translation chooses among both.
 */
const FORMS_OF_ESTAR = /^(?:estoy|estás?|estamos|están|estab(?:a|as|an)|estábamos|estuv(?:o|e|ieron|imos)|estar|est(?:é|én)|estou|estão|estav(?:a|am|as)|estávamos|estev(?:e|am)|estiveram|esteja|estejam)$/u;
/** "Está [arriba]", upstairs, not the verb "to dock"; "está [cerca]", near, not "fence"; "está [demasiado] quente", too hot. */
const ADVERB_AFTER_ESTAR = new Set('arriba abajo cerca lejos fuera dentro acima abaixo perto longe fora demasiado medio meio'.split(' '));
/** "Está [considerado] como un clásico", regarded, not the adjective "considerate". */
const CONSIDERED = /^considerad[oa]s?$/u;
const isAfterEstar = (last: string, lang: string): boolean => ['es', 'pt'].includes(primaryLanguage(lang)) && FORMS_OF_ESTAR.test(last);

/**
 * The word's class from the word before it (the sentence's text before the word), when that says it; else undefined.
 * `grammarWord`: the word is one of the language's grammar words, which an article does not make a noun ("una de las":
 * de, whose dictionary lists the letter D as a noun). `word`, when given, is the word itself: after an article, one the
 * tables of forms give only as an adjective is not made a noun ("en ny bil": ny stays "new"). English "to" is mostly
 * the infinitive's: of 749 words after it that can be a verb and something else, 696 are verbs (UD English EWT and GUM,
 * dev and test, 23 Dec 2026; "used to present" showed "a gift"). A word that is nearly always a noun is left out ("to school").
 */
export function classFromWordBefore(before: string, lang: string, grammarWord = false, word?: string, after = ''): string | undefined {
  // In a book in an older spelling, words as spelled today ("efter": etter), as the lists are.
  const words = (before.toLowerCase().match(/\p{L}+/gu) ?? []).slice(-2).map((w) => modernForm(lang, w));
  if (!/\p{L}\s+$/u.test(before)) return undefined;
  const last = words[words.length - 1];
  const second = words.length === 2 ? words[0] : undefined;
  const lists = grammarLists(lang);
  if (isNorwegianTree(before, word, lang)) return AFTER_ARTICLE;
  if (last && lists.has('degree', last)) return AFTER_DEGREE_WORD;
  if (!grammarWord && last && beforeInfinitive(last, second, lang)) return BEFORE_INFINITIVE;
  if (!grammarWord && last === 'to' && primaryLanguage(lang) === 'en' && !mostlyNoun(word, lang)) return BEFORE_INFINITIVE;
  if (!grammarWord && last && afterSubjectAtClauseStart(before, last, lang)) return BEFORE_INFINITIVE;
  if (!last || grammarWord) return undefined;
  if (isNounAfterHave(last, lang, word)) return AFTER_ARTICLE;
  if (isParticipleAfterHelpingVerb(last, second, lang, word)) return BEFORE_INFINITIVE;
  if (isStateAfterToBe(last, lang, word, after)) return ADJECTIVE_BEFORE_VERB;
  // Not after an article either: "the longest hair", "a little dog" (mostly-adjective, counted where no tables are).
  if (word !== undefined && (isAdjectiveForm(word, lang) || lists.has('mostly-adjective', word))) return undefined;
  if (lists.has('articles', last)) return classBeforeNoun(last, after, lang, word);
  // Words after which a noun or a verb is nearly always the one, as counted in real text ("i frykt", "har landet").
  if (lists.has('noun-after', last)) return classBeforeNoun(last, after, lang, word);
  if (isAfterEstar(last, lang) && !CONSIDERED.test(word ?? '')) return word !== undefined && ADVERB_AFTER_ESTAR.has(word) ? 'adverb' : ADJECTIVE_BEFORE_VERB;
  if (lists.has('verb-after', last)) return BEFORE_INFINITIVE;
  return second && lists.has('articles', second) && (lists.has('before-noun', last) || isAdjectiveForm(last, lang)) ? AFTER_ARTICLE : undefined;
}

/**
 * The languages where a word that may be "the" or "her, them" is the article unless a word that can only stand before a
 * verb comes first: in French a verb has its subject or "ne" before the pronoun, and "sans le savoir" is "without knowing".
 */
const ARTICLE_UNLESS_AFTER: Readonly<Record<string, ReadonlySet<string>>> = {
  fr: new Set(['qui', 'ne', 'n', 'on', 'sans', 'me', 'te', 'se', 'nous', 'vous', 'je', 'tu', 'il', 'elle', 'ils', 'elles']),
  it: new Set(['che', 'non', 'me', 'te', 'se', 'ce', 've']),
};
/** The languages where it is surely the article only after a preposition ("de la llama"; "La llama" may be "he calls her"). */
const ARTICLE_AFTER_PREPOSITION: ReadonlySet<string> = new Set(['es', 'pt']);

/** A word that may be an article or a pronoun, right before the word: with its space, or with its apostrophe ("l'aide"). */
const MAY_BE_ARTICLE = /(?<!\p{L})(?:(\p{L}+)[^\p{L}]+)?(\p{L}+(?:['’]|(?=\s+$)))\s*$/u;

/** Italian "gli" is also "to him, to them" ("gli piace"): the article only before a plural in -i ("gli studi"). */
const ITALIAN_AFTER_GLI = /i$/u;

/**
 * The class of the word after an article that may also be a pronoun, where the word before that tells it is the
 * article: "La porte est fermée" showed "to carry" and "les élèves" "to raise". Of the words after one that can be a
 * noun and a verb, those read so are nouns in French 2,225 of 2,258, Italian 174 of 180, Spanish 433 of 442 (no verb)
 * and Portuguese 82 of 85 (Universal Dependencies, 26 Dec 2026). With an ordinary word after it, it may be that word's
 * adjective ("los viejos barcos", "la Première Guerre"), so all that is sure is that it is no verb. `isGrammarWord`: the
 * language's (phrases/grammar-words.ts).
 */
export function classAfterArticleOrPronoun(before: string, lang: string, word: string, after: string, isGrammarWord: (word: string) => boolean): string | undefined {
  const [, earlier, printed] = MAY_BE_ARTICLE.exec(before.toLowerCase()) ?? [];
  const lists = grammarLists(lang);
  const last = printed?.replace('’', "'");
  if (last === undefined || !lists.has('articles-or-pronouns', last)) return undefined;
  if (/^-/u.test(after) || (last === 'gli' && !ITALIAN_AFTER_GLI.test(word))) return undefined;
  const language = primaryLanguage(lang);
  const isArticle = ARTICLE_UNLESS_AFTER[language]
    ? earlier === undefined || !ARTICLE_UNLESS_AFTER[language].has(earlier)
    : ARTICLE_AFTER_PREPOSITION.has(language) && earlier !== undefined && lists.has('prepositions', earlier);
  if (!isArticle) return undefined;
  const next = /^\s+(\p{L}+)/u.exec(after)?.[1]?.toLowerCase();
  return next === undefined || isGrammarWord(next) || lists.has('prepositions', next) ? NOUN_OR_NUMBER : NOT_A_VERB;
}

/**
 * Whether the language's tables of forms (once the word panel has fetched them) give the word as a form of an
 * adjective only: "en gammel mann", whose "gammel" the counted text has too seldom after an article.
 */
function isAdjectiveForm(word: string, lang: string): boolean {
  const tables = loadedParadigms(lang);
  if (!tables) return false;
  const kinds = [...new Set([word, ...tables.lemmasOf(word)])].flatMap((lemma) => tables.of(lemma).filter((table) => everyForm(table).has(word) || table.word === word).map((table) => table.kind));
  return kinds.length > 0 && kinds.every((kind) => kind === 'adj');
}

/** The class each mostly-<class> list names a word by, in the names of SECTIONS_OF_CLASS in sense-fit.ts. */
const MOSTLY: readonly [list: 'mostly-noun' | 'mostly-verb' | 'mostly-adjective', wordClass: string][] = [
  ['mostly-noun', 'noun'],
  ['mostly-verb', 'verb'],
  ['mostly-adjective', 'adjective'],
];

/**
 * The class the word is used as nearly always, in counted text (the mostly-<class> lists of tools/build-grammar-words.ts:
 * English dress a noun, playing a verb); undefined when it is used as several, or the language has no such lists.
 */
export function usualClass(word: string, lang: string): string | undefined {
  const lists = grammarLists(lang);
  return MOSTLY.find(([list]) => lists.has(list, word))?.[1];
}
