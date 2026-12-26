/**
 * The form tables in use, per language (primary subtag), and the lookups the
 * rest of the app makes in them: a word's dictionary forms as the table gives
 * them, with one rule for words the table lacks, the Norwegian genitive -s
 * ("verdens" is "verden" + s when "verden" is in the table).
 */
import { shortSpelling, withFinalYa, withHamza } from './arabic-hamza';
import { OLDER_SPELLING_LANGUAGES, modernSpelling, olderFirst } from './older-spellings';
import type { KeptAnswers } from './kept-answers';
import { tableKey, type FormTable } from './table';
import { verbUnderPronouns } from './enclitics';
import { indonesianWord } from './indonesian-words';
import { verbOfParticiple } from './participles';
import { turkishNoun } from './turkish-nouns';
import { turkishVerb } from './turkish-verbs';
import { verbWithoutReflexive } from './ukrainian-verbs';
import { grammarLists } from '../text/grammar-lists';
import { primaryLanguage } from '../text/word-key';

const tables = new Map<string, FormTable>();
/** Languages whose table is in use, or will not come in this session (none, turned off, or its load ended without one). */
const settled = new Set<string>();
/** What a language's table said the last time it was in use (kept-answers.ts), until it is settled again. */
const kept = new Map<string, KeptAnswers>();
const listeners = new Set<(language: string) => void>();

function tell(language: string): void {
  for (const listener of [...listeners]) listener(language);
}

/** The table in use for a language, or null. */
export function formTable(language: string): FormTable | null {
  return tables.get(primaryLanguage(language)) ?? null;
}

/** Which of the language's tables is in use (for text/splitting-key.ts), by its size: a rebuilt table comes without a new version of the app. */
export function formTableKey(language: string): string {
  const table = formTable(language);
  return table ? JSON.stringify(table.size) : '';
}

/** The table's own answers, or none, take the place of those kept. */
function settle(key: string): void {
  settled.add(key);
  kept.delete(key);
  tell(key);
}

/** Use this table for a language from now on (null: none); listeners hear of it. */
export function setFormTable(language: string, table: FormTable | null): void {
  const key = primaryLanguage(language);
  if ((tables.get(key) ?? null) === table) return;
  if (table) tables.set(key, table);
  else tables.delete(key);
  settle(key);
}

/**
 * Whether the language's table is settled for this session: in use, or known not to come. Until then a word's
 * dictionary form is a guess from lookups alone, which the table may overrule ("los" is a dictionary form of its
 * own in the Spanish table, though a lookup gave "el"), so levels are not moved on it (see vocabulary.ts).
 */
export function formTableSettled(language: string): boolean {
  return settled.has(primaryLanguage(language));
}

/** The language's table will not come in this session (there is none, it is off, or it could not be loaded); listeners hear of it. */
export function settleFormTable(language: string): void {
  const key = primaryLanguage(language);
  if (!settled.has(key)) settle(key);
}

/**
 * Answer from these for the language until its table is settled. They are the table's own answers, but for a few words:
 * the language's dictionary forms stay unsettled, so that no level is moved on them.
 */
export function useKeptAnswers(language: string, answers: KeptAnswers): void {
  if (!formTableSettled(language)) kept.set(primaryLanguage(language), answers);
}

/** What the language's table says about a word (lookUpForms), or said the last time, while it is on its way; null when neither knows the word. */
export function tableAnswer(language: string, word: string): TableAnswer | null {
  const table = formTable(language);
  return table ? lookUpForms(table, language, word) : (kept.get(primaryLanguage(language))?.get(word) ?? null);
}

/** Whether words of a language may be in an older spelling the tables can read (Norwegian before 1907-1938). */
export function hasOlderSpellings(language: string): boolean {
  return OLDER_SPELLINGS.has(primaryLanguage(language));
}

/** Languages whose book shown is in an older spelling (older-spellings.ts inOlderSpelling): the reforms' changes are tried. */
const olderBooks = new Set<string>();

/**
 * Whether the book shown in a language is in an older spelling: its words the table lacks are then tried in the
 * reforms' changes, not only the listed older words (older-spellings.ts olderFirst). Listeners hear of a change, as of a new table.
 */
export function setOlderSpelling(language: string, older: boolean): void {
  const key = primaryLanguage(language);
  if (olderBooks.has(key) === older) return;
  if (older) olderBooks.add(key);
  else olderBooks.delete(key);
  tell(key);
}

/**
 * A word of a book in an older spelling as it is spelled today ("sig": seg, "efter": etter, "gik": gikk), for rules
 * that compare words with lists written in today's spelling (expressions, grammar words); the word itself in a book
 * in today's spelling, or when no modern spelling is known.
 */
export function modernForm(language: string, word: string): string {
  const key = primaryLanguage(language);
  if (!olderBooks.has(key)) return word;
  const table = tables.get(key);
  const known = (spelling: string) => olderFirst(key)[word] === spelling || (table?.candidates(spelling) ?? null) !== null;
  return modernSpelling(word, known, true, key) ?? word;
}

/** Hear when a language's table is added or removed. */
export function onFormTable(listener: (language: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Languages whose genitive is the word + s (Norwegian Bokmål). */
const GENITIVE_S = new Set(['nb']);

export interface TableAnswer {
  /** The word the answer is about: the word, or for a genitive its stem ("verden" for "verdens"). */
  self: string;
  /** The dictionary forms the table gives for it, in the table's order (may include `self`). */
  candidates: string[];
  /**
   * Found as a genitive (`self` is the stem), or as an older spelling (`self` is the modern spelling: "gaa" is "gå"), or
   * as Arabic written without its hamza (`self` is the spelling with it: "الى" is "إلى").
   * Either way `self` is the word the answer is about, not the printed spelling.
   */
  genitive?: true;
  /** Found as a verb with pronouns joined to it ("devolviéndosela"): the candidates are the verb's. */
  pronouns?: true;
  /** The first candidate is the word the spelling usually is, counted in real text (usual.ts), not only the table's order. */
  counted?: true;
}

/** Languages whose older spellings are read in their modern spelling (older-spellings.ts). */
const OLDER_SPELLINGS = OLDER_SPELLING_LANGUAGES;

/** Whether a dictionary form is a single letter: the name of a letter of the alphabet ("e"). */
const isLetter = (form: string) => [...form].length === 1;

/**
 * The candidates with the names of letters after the other words. A letter's plural is seldom what a text means by a
 * form that is also another word's form: Spanish "es" is the plural of the letter "e" in the table, listed first,
 * though the text almost always means "is" (ser). A one-letter word that is the spelling itself stays where the table
 * puts it: it is a word of its own, not a letter's form. Norwegian "å" ("for å drikke", to drink) is first in its
 * tables; moved last, it was taken for a form of the rare verb åe, and the reader's saved "å" was moved there (Ane,
 * 11 Dec 2026). Likewise "i" (in), Spanish "y", "a", "o".
 */
function lettersLast(candidates: string[], self: string): string[] {
  const letter = (form: string) => isLetter(form) && form !== self;
  if (!candidates.some(letter) || candidates.every(letter)) return candidates;
  return [...candidates.filter((form) => !letter(form)), ...candidates.filter(letter)];
}

/** The grammar lists whose words are words of their own, never a form of another word. */
const OWN_WORDS = ['pronouns', 'prepositions', 'joined'] as const;

/**
 * A personal pronoun, a preposition or a preposition joined with an article is a word of its own, never another
 * person's, number's or case's form, nor a form of a noun or verb spelt the same: "ellos" is not él, "je" not nous,
 * "lhe" not você (the comparison of 14 Dec found French il saved under ils for 76 words); "nei" (in + i) is not neo,
 * "pelo" (por + o) not pelar, "para" not parar. Its own spelling comes first, in every language whose grammar lists
 * name it, whatever its table says. Possessives are on none of these lists: they agree with their noun like
 * adjectives, so "sua" stays a form of suo.
 */
function grammarWordItself(candidates: string[], language: string, key: string): string[] {
  if (candidates[0] === key) return candidates;
  const lists = grammarLists(language);
  if (!OWN_WORDS.some((list) => lists.has(list, key))) return candidates;
  return [key, ...candidates.filter((form) => form !== key)];
}

/** Languages that write every noun with a capital: their tables keep it in a noun's dictionary form (Wärme). */
const CAPITAL_NOUNS = new Set(['de']);

/**
 * The candidates with nouns first for a word printed with a capital, in a language that writes its nouns with one: it
 * is a noun unless it starts a sentence, which is rarer (Haare: Haar, not haaren). Most callers pass the word's key,
 * in lower case, which says nothing about the print: there the table's order stays (tools/build-forms.py puts a
 * spelling's own word first, so "schule" is Schule and "weinen" is weinen, not Wein).
 */
function byCapital(candidates: string[], language: string, printed: string): string[] {
  if (!CAPITAL_NOUNS.has(primaryLanguage(language)) || printed === printed.toLocaleLowerCase(language)) return candidates;
  const noun = (form: string) => form !== form.toLocaleLowerCase(language);
  return [...candidates.filter(noun), ...candidates.filter((form) => !noun(form))];
}

/** The dictionary forms of a word the table has, the word itself where it is one. */
function formsOf(table: FormTable, word: string): string[] {
  const forms = table.candidates(word) ?? [];
  return forms.length > 0 ? forms : [word];
}

/**
 * What the language's table says about a word: its dictionary forms, or for
 * a genitive -s of a word in the table, that word's, or for a verb with
 * pronouns joined to it, or a participle with an ending, the verb's (enclitics.ts, participles.ts). Null when there is no
 * table or the table does not have the word. `piece` is a part of a longer word (a compound's first part or head):
 * an older spelling is a way a whole word was printed, never a piece of one, so a piece is not read as one. Read as
 * one, every few letters were some modern word (utvikle was utv = ut + ikle, nettverk net = nett + tverka).
 */
export function lookUpForms(table: FormTable, language: string, word: string, piece = false): TableAnswer | null {
  const key = tableKey(language, word);
  if (!key) return null;
  const older = !piece && OLDER_SPELLINGS.has(primaryLanguage(language)) ? modernSpelling(key, (spelling) => table.candidates(spelling) !== null, olderBooks.has(primaryLanguage(language)), primaryLanguage(language)) : null;
  if (older !== null) {
    const modern = table.candidates(older) ?? [];
    return { self: older, candidates: modern.length > 0 ? lettersLast(modern, older) : [older], genitive: true };
  }
  // A common word news text writes without hamza is that word, whatever rarer word the table has for the spelling.
  const short = !piece && primaryLanguage(language) === 'ar' ? shortSpelling(key) : undefined;
  if (short !== undefined) {
    const spelled = table.candidates(short) ?? [];
    return { self: short, candidates: spelled.length > 0 ? spelled : [short], genitive: true };
  }
  const found = table.candidates(key);
  const ya = found === null && !piece && primaryLanguage(language) === 'ar' ? withFinalYa(key) : null;
  const spelledWithYa = ya !== null ? table.candidates(ya) : null;
  if (ya !== null && spelledWithYa !== null) return { self: ya, candidates: spelledWithYa.length > 0 ? spelledWithYa : [ya], genitive: true };
  if (found !== null) {
    const candidates = grammarWordItself(byCapital(lettersLast(found, key), language, word), language, key);
    const counted = candidates[0] !== undefined && candidates[0] === table.usualWord?.(key);
    return { self: key, candidates, ...(counted && { counted: true as const }) };
  }
  const hamza = !piece && primaryLanguage(language) === 'ar' ? withHamza(key, (spelling) => table.candidates(spelling)) : null;
  if (hamza !== null) {
    const spelled = table.candidates(hamza) ?? [];
    return { self: hamza, candidates: spelled.length > 0 ? spelled : [hamza], genitive: true };
  }
  if (GENITIVE_S.has(primaryLanguage(language)) && key.length > 3 && key.endsWith('s')) {
    const stem = key.slice(0, -1);
    const stemFound = table.candidates(stem);
    if (stemFound !== null) return { self: stem, candidates: stemFound, genitive: true };
  }
  const verbs = verbUnderPronouns(language, key, (form) => table.candidates(form));
  if (verbs) return { self: key, candidates: verbs, pronouns: true };
  // An Indonesian word with "his", "my" or a particle written onto it, a verb with di-, a word said twice ("bukunya" is buku).
  if (primaryLanguage(language) === 'id') {
    const found = piece ? null : indonesianWord(key, (word) => table.candidates(word) !== null);
    return found ? { self: key, candidates: formsOf(table, found) } : null;
  }
  // A participle with an ending the table does not list ("построенные" is построить).
  const participle = verbOfParticiple(language, key, (form) => table.candidates(form));
  if (participle) return { self: key, candidates: participle };
  // A Ukrainian verb with -ся that has no page of its own ("планується" is планувати).
  if (primaryLanguage(language) === 'uk') {
    const verbs = verbWithoutReflexive(key, (form) => table.candidates(form));
    return verbs ? { self: key, candidates: verbs } : null;
  }
  // A Turkish verb with more endings than the table lists ("edilmiştir" is etmek).
  if (primaryLanguage(language) !== 'tr') return null;
  const ownWord = (word: string) => table.candidates(word)?.length === 0;
  // A word the table holds both as its own and as another's form counts ("deve" camel, also dev + to; getirmek
  // "to bring", which Wiktionary also lists as gelmek's causative, so that getirip is getirmek).
  const dictionaryWord = (word: string) => table.candidates(word)?.some((form) => form === word) ?? false;
  const isWord = (word: string) => ownWord(word) || dictionaryWord(word);
  // A Turkish noun, adjective or postposition with endings the table does not list ("karşısına" is karşı).
  const noun = () => (piece ? null : turkishNoun(key, isWord));
  const dictionaryForm = turkishVerb(key, isWord, 'to the end') ?? noun() ?? turkishVerb(key, isWord);
  return dictionaryForm ? { self: key, candidates: [dictionaryForm] } : null;
}

/**
 * Noun endings of the languages that write compounds as one word, for a compound's head: the head is almost always a
 * noun, so a dictionary form the head is a noun form of comes before the table's first (selger is the noun, not a form
 * of selge "sell"; lyset is lys "light", not a form of lyse).
 */
const NOUN_ENDINGS: Readonly<Record<string, readonly string[]>> = {
  nb: ['', 'en', 'et', 'a', 'er', 'r', 'ene', 'ne', 'e', 'n'],
  da: ['', 'en', 'et', 'n', 'er', 'r', 'ene', 'ne', 'e'],
  sv: ['', 'en', 'et', 'n', 't', 'ar', 'or', 'er', 'r', 'arna', 'orna', 'erna', 'na', 'a'],
};

/** The dictionary form of a compound's head (its last part): as tableForm, but a noun the head is a form of first. */
export function tableHeadForm(language: string, head: string): string | null {
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, head, true);
  if (!answer) return null;
  const endings = NOUN_ENDINGS[primaryLanguage(language)] ?? [];
  // A head that is a dictionary form itself (selger, which is also a form of selge) is one of its own candidates.
  const own = !answer.candidates.includes(answer.self) && table.family(answer.self) > 0 ? [answer.self] : [];
  const noun = [...answer.candidates, ...own].find((form) => endings.some((ending) => form + ending === answer.self));
  return noun ?? answer.candidates[0] ?? answer.self;
}

/**
 * The dictionary form to look up for a word the table knows (directly or as a genitive): the table's first, else the
 * word; null when the table lacks it. `piece`: the word is part of a longer word (see lookUpForms).
 */
export function tableForm(language: string, word: string, piece = false): string | null {
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, word, piece);
  if (!answer) return null;
  return answer.candidates[0] ?? answer.self;
}
