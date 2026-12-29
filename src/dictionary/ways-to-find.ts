/**
 * The ways to find a word in the dictionary, in the order they are tried. The word's own page comes first; what
 * follows is for a word without one (casas, Russlands, أُحِبُّ), except two ways that put a likelier reading in the
 * place of a page that has only rare forms of a verb. The order is the point of the list: each way's comment says why
 * it comes before the next. What no way finds may still be two words written as one (compound-parts.ts).
 */
import { joinedWordsOf, otherSpellings, tableBeforeEndings } from '../languages/words';
import { capitalisesNouns, shortVowelsLeftOut } from '../languages/writing';
import type { LookupResult } from '../types';
import { arabicLemmaByOneMark, arabicLemmaByVowels, type PrintedLemma } from './arabic-lemma';
import { sectionsForPrint } from './arabic-vowels';
import type { Casing } from './casing';
import { nameForms } from './compounds';
import { arabicAfterFuture, arabicWithMy, englishOwner, fallbackForms, fallbackLimit } from './fallback-forms';
import { firstSettled, type FormLookup, formLookup, joinedReading, onlyVerbForms, type PageReads, vowelledFormLookup } from './form-lookup';
import { hindiSpellings } from './hindi-spelling';
import { type EarlyAnswers, startLemmaEarly, tableFormLookup } from './lemma-definitions';
import type { Limit } from '../limiter';
import { hasNameCases } from './name-cases';
import { joinedLookup, ownDictionaryWord, ownGlosses, searchLookup } from './other-ways';
import { usualWordWithoutVowels } from './usual-lemma';
import { fetchWiktionary } from './wiktionary-lookup';
import { glossEntry, hasWordGlosses } from './word-glosses';
import { wellKnownName } from './well-known-names';
import { straightApostrophes } from '../text/apostrophes';
import { isBookName, isMostlyName } from '../text/book-names';
import { tableForm } from '../forms/registry';
import { printedNames } from './printed-names';

/** A form asked for before the word itself: a German word printed with a capital inside a sentence, Haar for haar. */
export interface FirstForm {
  first: string;
  source: Casing;
}

/** What is known about the word when it is looked up. */
export interface WordAsked {
  language: string;
  word: string;
  first: FirstForm | null;
  /** The word as printed with its vowels (Arabic), or null. */
  vowelled: string | null;
  /** A vowelled print right after أَنْ, لَمْ, سَوْفَ…: a verb is in the present (see presentAfter). */
  present: boolean;
  /** The word as a name, when it is printed with a capital (see nameForms). */
  names: readonly string[];
  /** The word as given only, without its other forms. */
  exact: boolean;
  /** The address of the reader's own dictionary, or null for Wiktionary. */
  template: string | null;
}

/** What one look-up of the word works with. */
export interface Search {
  limit: Limit;
  signal: AbortSignal | undefined;
  /** The dictionary form's page, asked for while the word's own is (startLemmaEarly). */
  early: EarlyAnswers;
}

interface Attempt extends WordAsked, Search {
  /** The forms whose pages are the word's own. */
  firstForms: readonly string[];
  /** The word's other forms, likeliest first; `tried` are those that are asked for. */
  otherForms: readonly string[];
  tried: readonly string[];
  pageReads: PageReads;
}

interface Way {
  /** Whether this way is tried, after what the ways before it found. */
  when(attempt: Attempt, soFar: LookupResult): boolean;
  /** What it finds, or null to leave what was found so far. */
  find(attempt: Attempt): Promise<LookupResult | null>;
  /** Not in a dictionary the reader set up: it needs Wiktionary, or HiLight's own definitions. */
  notInOwnDictionary?: true;
}

/** Whether the dictionary answered that it has no such word: not when it could not be asked, or the look-up was left. */
export const isMissing = (result: LookupResult, signal: AbortSignal | undefined): boolean => !result.ok && result.reason === 'not-found' && !signal?.aborted;

const missing = ({ signal }: Attempt, soFar: LookupResult) => isMissing(soFar, signal);
const hasOnlyVerbForms = (soFar: LookupResult) => soFar.ok && onlyVerbForms(soFar.entry);
const nothingToTakeOff = ({ vowelled, otherForms }: Attempt) => vowelled !== null && otherForms.length === 0;

/** The first of these forms that has a page. */
const firstOf = (forms: readonly string[], { language, template, limit, signal }: Attempt): Promise<LookupResult> =>
  firstSettled(forms.map((form) => formLookup(language, form, template, limit)), signal);

/**
 * The word's own page: under the form it is printed in, or the usual word of one printed without its vowels. The likeliest
 * form is asked for alone, as it most often has a page, then the names it may be together, and the ordinary word last: a
 * word looked up ahead of the reader is to cost few requests at once.
 */
async function ownPage(attempt: Attempt): Promise<LookupResult> {
  const { language, word, vowelled, present, exact, template, limit, signal, firstForms, pageReads } = attempt;
  const usual = exact || vowelled || template ? null : await usualWordWithoutVowels(language, word);
  const pageOf = (form: string) => formLookup(language, form, template, limit, vowelled, false, { present }, pageReads);
  const [likeliest = word, ...others] = usual ? [usual, ...firstForms] : firstForms;
  const steps = [[pageOf(likeliest)], [...namesWellKnown(attempt), ...others.slice(0, -1).map(pageOf), ...namesInEnglish(attempt)], others.slice(-1).map(pageOf)];
  let result: LookupResult = { ok: false, reason: 'not-found' };
  for (const step of steps) {
    if (isMissing(result, signal)) result = await firstSettled(step, signal);
  }
  return result;
}

/** A capital letter of the Latin alphabet, as the names of the English part have. */
const LATIN_CAPITAL = /^(?=\p{Lu})\p{Script=Latin}/u;

/** The name in HiLight's own list, which costs no request: before the names it may be a case form of (Polish Emily is no Emil). */
function namesWellKnown({ language, template, first }: Attempt): FormLookup[] {
  const name = first && !template ? wellKnownName(language, first.first) : null;
  return first && name ? [async () => ({ ok: true, entry: { word: first.first, phonetic: '', definitions: [name] } })] : [];
}

/**
 * A name of the open book that its language's part of the dictionary does not have is most often in the English part:
 * Norwegian Boston was "to live + a tone", Italian Dan "damage" and French Ken a rude verb (29 Dec 2026). A word that is
 * no name there keeps its own entry.
 */
function namesInEnglish({ language, template, limit, first, firstForms }: Attempt): FormLookup[] {
  if (template || !first || wellKnownName(language, first.first) || !isBookName(language, first.first)) return [];
  return firstForms.filter((form) => LATIN_CAPITAL.test(form)).map((name) => async (signal) => {
    const found = await formLookup('en', name, null, limit)(signal);
    const definitions = found.ok ? found.entry.definitions.filter((sense) => sense.partOfSpeech === 'Proper noun') : [];
    return found.ok && definitions.length > 0 ? { ok: true, entry: { ...found.entry, definitions } } : { ok: false, reason: 'not-found' };
  });
}

/**
 * Printed without the nukta Wiktionary spells it with, or misspelt: रकम is रक़म, मदत is मदद (hindi-nukta.ts). Or in
 * another spelling: मन्दिर is मंदिर, लगाई is लगायी (hindi-spelling.ts). That spelling may be a form without a page of its own
 * (कब्जे is क़ब्ज़े, of क़ब्ज़ा). After the table of forms, which knows कारें as "cars" where a spelling can only be guessed at.
 */
const otherHindiSpelling: Way = {
  when: (attempt, soFar) => missing(attempt, soFar) && otherSpellings(attempt.language) === 'without nukta',
  async find(attempt) {
    const { language, word, signal } = attempt;
    let result: LookupResult | null = null;
    for (const spelled of await hindiSpellings(word)) {
      const forms = new Set([spelled, tableForm(language, spelled) ?? spelled]);
      if (!result || isMissing(result, signal)) result = await firstOf([...forms], attempt);
    }
    return result;
  },
};

/**
 * أُمِّي is also "go (to a woman)", a form of أَمَّ, written the same: a noun with ـي "my" is read first, when it has an
 * entry.
 */
const nounWithMy: Way = {
  when: ({ vowelled }, soFar) => vowelled !== null && hasOnlyVerbForms(soFar),
  async find({ language, vowelled, present, template, limit, signal, tried }) {
    const mine = tried.filter((form) => arabicWithMy(vowelled!, form));
    if (mine.length === 0) return null;
    const noun = await firstSettled(mine.map((form) => vowelledFormLookup(language, form, template, limit, vowelled!, present)), signal);
    return noun.ok ? noun : null;
  },
};

/** The tanween an Arabic noun or adjective may end in, and no verb. */
const TANWEEN = /[\u064B-\u064D]/u;

/**
 * A verb's form that the tables have with all its vowels is that form before it is a shorter word with an ending:
 * ذَهَبُوا is "they went", not ذَهَب "gold" with something after it (Arabic starter book, 27 Dec 2026). Not a word that
 * may be a noun with ـي "my" (أُمِّي "my mother") or that ends in a tanween; one that starts as a present does
 * (تَجْرِي "she runs") is the verb.
 */
const arabicVerbWithItsVowels: Way = {
  notInOwnDictionary: true,
  when: (attempt, soFar) => missing(attempt, soFar) && attempt.vowelled !== null && attempt.tried.length > 0 && !TANWEEN.test(attempt.vowelled),
  async find(attempt) {
    const { language, word, vowelled, present, tried } = attempt;
    if (!/^[يت]/u.test(word) && tried.some((form) => arabicWithMy(vowelled!, form))) return null;
    const found = await arabicLemmaByVowels(language, [word], vowelled!, present);
    return found?.verb ? entryOfPrintedLemma(attempt, found) : null;
  },
};

/**
 * Each shorter form keeps the print's vowels, so that its page's other words are left out (وَجَدَّتِي is جَدَّة
 * "grandmother", not جِدَّة "newness"; see printOfForm). When none has an entry so, they are read whole (shorterForms).
 */
const shorterFormsWithTheirVowels: Way = {
  when: (attempt, soFar) => missing(attempt, soFar) && attempt.vowelled !== null && attempt.tried.length > 0,
  find: ({ language, vowelled, present, template, limit, signal, tried }) =>
    firstSettled(tried.map((form) => vowelledFormLookup(language, form, template, limit, vowelled!, present)), signal),
};

/** The word as a form of the dictionary word that its vowels told. */
function entryOfPrintedLemma({ language, word, limit, signal, early }: Attempt, { lemma, headword }: PrintedLemma): Promise<LookupResult> {
  // Only the lines of the word's own headword: مَكَّنَ "to enable", not مَكُنَ "to be strong" on the same page.
  const answer = fetchWiktionary(language, lemma, { signal, limit, headwords: headword !== null }).then((page) => {
    const own = page.kind === 'found' && headword ? sectionsForPrint(page.sections, headword, { strictEnd: true }) : [];
    return own.length > 0 && page.kind === 'found' ? { ...page, sections: own } : page;
  });
  // Kept with the early answers, so that the dictionary form's definitions added at the end are its own lines too.
  early.set(lemma, answer);
  return tableFormLookup(language, word, limit, signal, new Map([[lemma, answer]]));
}

/**
 * No page line has the print's vowels (the downloaded dictionary knows أقرأ only as أَقْرَأَ "to make someone read"): the
 * tables of forms say whose form the print is, vowels and all (أَقْرَأُ is "I read", of قَرَأَ), so that every form of one
 * verb in a book goes to the same dictionary word (Ane, 18 Dec 2026).
 */
const arabicTableOfForms: Way = {
  notInOwnDictionary: true,
  when: (attempt, soFar) => missing(attempt, soFar) && attempt.vowelled !== null,
  async find(attempt) {
    const { language, word, vowelled, present, tried } = attempt;
    const found = await arabicLemmaByVowels(language, [word, ...tried], vowelled!, present || tried.some((form) => arabicAfterFuture(vowelled!, form)));
    if (!found) return null;
    return entryOfPrintedLemma(attempt, found);
  },
};

/** A dictionary word Wiktionary lacks is not a form of a shorter one: "prestere" is to achieve, not prest "priest". */
const ownWordBeforeShorterForms: Way = {
  notInOwnDictionary: true,
  when: (attempt, soFar) => missing(attempt, soFar) && attempt.tried.length > 0,
  find: ({ language, word }) => ownDictionaryWord(language, word),
};

const shorterForms: Way = {
  when: (attempt, soFar) => missing(attempt, soFar) && attempt.tried.length > 0,
  find: (attempt) => firstOf(attempt.tried, attempt),
};

/**
 * An unvowelled word whose page, or whose first shorter form's page, is only a rare form of a verb is far more often a
 * common word with something written onto it: لحسن الحظ is "fortunately" (ل + حسن), not لَحِسْنَ "they licked"; الحظ is
 * "the luck"; لحياة is "for a life", not لحيا, a form of لحى "to strip bark" (hand check of modern Arabic pages, 18 Dec
 * 2026). See arabicJoinedReading.
 */
const arabicWordWithSomethingJoined: Way = {
  when: ({ language, vowelled, tried }, soFar) => shortVowelsLeftOut(language) && vowelled === null && tried.length > 0 && hasOnlyVerbForms(soFar),
  async find({ language, word, template, limit, signal, tried }) {
    const joined = await firstSettled(tried.map((form) => joinedReading(language, word, form, template, limit)), signal);
    return joined.ok ? joined : null;
  },
};

/** Every line of the word's own page, whatever its vowels. */
const readWholePage = ({ language, word, vowelled, template, limit, signal, pageReads }: Attempt) =>
  firstSettled([formLookup(language, word, template, limit, vowelled, true, {}, pageReads)], signal);

/**
 * No line of the page has the printed vowels, and the word has nothing joined to it to take off, so the page is still
 * its own page: Wiktionary just does not list the printed form (أُحِبُّ "I love" is on أحب only as أَحَبَّ "he loved"). A
 * word with something joined (بِطَرِيقِ, لَهُمْ) goes on to its other forms instead.
 */
const wholePage: Way = {
  when: (attempt, soFar) => missing(attempt, soFar) && nothingToTakeOff(attempt) && !attempt.present,
  find: readWholePage,
};

/** After أَنْ or لَمْ the page's own verb (a past) is wrong, not just unlisted: its table of forms is asked before this. */
const wholePageOfAPresent: Way = {
  when: (attempt, soFar) => missing(attempt, soFar) && nothingToTakeOff(attempt) && attempt.present,
  find: readWholePage,
};

/** The app's own definitions of words Wiktionary lacks (nødt, dit, tvert): kept with the app, so offline too. */
const ownDefinitions: Way = {
  notInOwnDictionary: true,
  when: ({ language, signal }, soFar) => !soFar.ok && !signal?.aborted && hasWordGlosses(language),
  find: ({ language, word }) => ownGlosses(language, word),
};

const verbWithPronouns: Way = {
  notInOwnDictionary: true,
  when: missing,
  find: ({ language, word, limit, signal }) => joinedLookup(language, word, limit, signal),
};

const tableOfForms: Way = {
  notInOwnDictionary: true,
  when: missing,
  find: ({ language, word, limit, signal, early }) => tableFormLookup(language, word, limit, signal, early),
};

/**
 * The table knows a word's forms, and an ending that is guessed may be part of the word: Danish skiftet "changed" is
 * skifte "to change", no form of skift "a change of clothes". It is only asked first where that was counted to be better.
 */
const tableBeforeGuessedEndings: Way = {
  notInOwnDictionary: true,
  when: (attempt, soFar) => missing(attempt, soFar) && tableBeforeEndings(attempt.language),
  async find(attempt) {
    const own = hasWordGlosses(attempt.language) ? await ownDefinitions.find(attempt) : null;
    return own?.ok ? own : tableOfForms.find(attempt);
  },
};

/** The names the word may be, and their forms without a case ending. */
async function findName(attempt: Attempt): Promise<LookupResult | null> {
  const { language, names, firstForms, tried } = attempt;
  const forms = names.flatMap((name) => nameForms(language, name)).filter((form) => !firstForms.includes(form) && !tried.includes(form));
  return forms.length > 0 ? firstOf(forms, attempt) : null;
}

/** Where the language has a rule for each case, a name comes before the search, which the downloaded dictionary cannot answer (Лондоном). */
const nameWithCases: Way = {
  when: (attempt, soFar) => missing(attempt, soFar) && hasNameCases(attempt.language),
  find: findName,
};

/**
 * News prints one vowel, to tell the passive (يُستخدم "is used", نُشرت "was published"): the page has no line with it, and
 * one mark is too little for the table of forms. Read as if printed without it, the word has its definition: 237 of the
 * 1,500 commonest words with a mark had none (27 Dec 2026). A mark that tells it from the usual word is heeded.
 */
const withoutItsVowels: Way = {
  notInOwnDictionary: true,
  when: (attempt, soFar) => missing(attempt, soFar) && attempt.vowelled !== null,
  async find(attempt) {
    const { language, word, first, names, exact, template, limit, signal, vowelled, tried } = attempt;
    const told = await arabicLemmaByOneMark(language, [word, ...tried], vowelled!);
    const entry = told && (await entryOfPrintedLemma(attempt, told));
    if (entry?.ok) return entry;
    return findEntry({ language, word, first, names, exact, template, vowelled: null, present: false }, { limit, signal, early: startLemmaEarly(language, word, limit, signal) });
  },
};

const wiktionarySearch: Way = {
  notInOwnDictionary: true,
  when: missing,
  find: ({ language, word, limit, signal }) => searchLookup(language, word, limit, signal),
};

/** Where it has none, after the search. A name is a name before it is two words: Russlands is Russland's, not rus "intoxication" + land (Ane, 17 Dec 2026). */
const nameElsewhere: Way = {
  when: (attempt, soFar) => missing(attempt, soFar) && !hasNameCases(attempt.language),
  find: findName,
};

/** The ways to find a word that its own page did not settle, in the order they are tried. */
const WAYS: readonly Way[] = [
  nounWithMy,
  arabicVerbWithItsVowels,
  shorterFormsWithTheirVowels,
  arabicTableOfForms,
  ownWordBeforeShorterForms,
  tableBeforeGuessedEndings,
  shorterForms,
  arabicWordWithSomethingJoined,
  wholePage,
  ownDefinitions,
  verbWithPronouns,
  tableOfForms,
  otherHindiSpelling,
  nameWithCases,
  withoutItsVowels,
  wiktionarySearch,
  wholePageOfAPresent,
  nameElsewhere,
];

/**
 * The forms to ask for, each with typographic apostrophes made straight first when it has any: Wiktionary has
 * Dutch zebra's, 's and French aujourd'hui under a straight apostrophe, and no page for zebra’s as books print it.
 */
function withStraightApostrophes(forms: readonly string[]): string[] {
  return [...new Set(forms.flatMap((form) => [straightApostrophes(form), form]))];
}

/**
 * The names a word printed with a capital may be a form of. The table of forms tells the dictionary form of names that
 * are words too, Finnish Tomille of Tom, though it has it for tom, a drum: only where the book prints the word more often
 * so, as Polish Nowym is mostly "new", not the surname Nowy. None in German, where a capital does not show a name:
 * Nachts would be "night" and not "at night".
 */
function namesInOtherCases(language: string, word: string, printed: string): string[] {
  if (capitalisesNouns(language)) return [];
  const inTable = isMostlyName(language, printed) ? tableForm(language, word) : null;
  return [...nameForms(language, printed), ...(inTable === null ? [] : printedNames(language, inTable, printed))];
}

/**
 * The forms whose pages are the word's own. A word printed as a name is one in another case before it is an ordinary
 * word: Russian Франции is Франция "France", not франций "francium" (29 Dec 2026).
 */
function ownForms({ language, word, first, names }: WordAsked): string[] {
  if (!first || first.first === word) return withStraightApostrophes([word]);
  const others: Partial<Record<Casing, readonly string[]>> = { printed: names, capital: namesInOtherCases(language, word, first.first) };
  return withStraightApostrophes([first.first, ...(others[first.source] ?? []), word]);
}

/** The word's other forms: the word without an ending, or without what is written onto it. */
function shorterFormsOf({ language, word, first, vowelled }: WordAsked): string[] {
  const owner = first?.source === 'capital' ? englishOwner(language, first.first) : null;
  // A name with more than one capital keeps them in its other forms too: Finnish Valko-Venäjän is Valko-Venäjä.
  const printedForms = first?.source === 'printed' ? [...nameForms(language, first.first), ...fallbackForms(language, first.first)] : [];
  // A vowelled print is given whole: its marks say more than its letters (عَلَيَّ, see fallback-forms.ts).
  return [...(owner ? [owner] : []), ...printedForms, ...fallbackForms(language, vowelled ?? word)];
}

/**
 * The app's own definition of a word spelled just so, before any request: its files hold words Wiktionary has no page
 * for (136 of their 45,500 had one on 27 Dec 2026), and asking first cost five round trips one after another (Ane, 27
 * Dec 2026, of Жила-була on the first line of the Ukrainian starter book: "very slow load"). Not for a print that may
 * be another word: a name, a capital that tells, a vowelled print, a form asked for on its own, or a Korean word that
 * may have a particle at its end (사고가 is "accident" with its particle, not "thinker").
 */
async function ownDefinitionAtOnce(asked: WordAsked, otherForms: readonly string[]): Promise<LookupResult | null> {
  const { language, word, first, vowelled, names, exact, template } = asked;
  if (exact || template || first || vowelled || !hasWordGlosses(language)) return null;
  const mayBeAName = names.length > 0 && !word.includes('-');
  const mayHaveAParticle = joinedWordsOf(language)?.dividedAt === 'syllables' && otherForms.length > 0;
  if (mayBeAName || mayHaveAParticle) return null;
  const entry = await glossEntry(language, word);
  return entry ? { ok: true, entry } : null;
}

/** The word's entry, by the first way that finds it, without its dictionary form's definitions and not kept. */
export async function findEntry(asked: WordAsked, search: Search): Promise<LookupResult> {
  const firstForms = ownForms(asked);
  const otherForms = asked.exact ? [] : shorterFormsOf(asked).filter((form) => !firstForms.includes(form));
  const known = await ownDefinitionAtOnce(asked, otherForms);
  if (known) return known;
  const attempt: Attempt = { ...asked, ...search, firstForms, otherForms, tried: otherForms.slice(0, fallbackLimit(asked.language)), pageReads: new Map() };
  let result = await ownPage(attempt);
  if (asked.exact) return result;
  for (const way of WAYS) {
    if (way.notInOwnDictionary && asked.template) continue;
    if (way.when(attempt, result)) result = (await way.find(attempt)) ?? result;
  }
  return result;
}
