/**
 * The lookups the app makes in the form tables in use (tables-in-use.ts): a word's dictionary forms as the table gives
 * them, with one rule for words the table lacks, the Norwegian genitive -s
 * ("verdens" is "verden" + s when "verden" is in the table).
 */
import { shortSpelling, withFinalYa, withHamza } from './arabic-hamza';
import { hasOlderSpellings, modernSpelling, olderFirst } from './older-spellings';
import { tableKey, type FormTable } from './table';
import { formTable, putTableInUse, tellFormTable, type TableAnswer } from './tables-in-use';
import { verbUnderPronouns } from './enclitics';
import { indonesianWord } from './indonesian-words';
import { verbOfParticiple } from './participles';
import { turkishWord } from './turkish-words';
import { verbWithoutReflexive } from './ukrainian-verbs';
import { grammarLists } from '../text/grammar-lists';
import { primaryLanguage } from '../text/word-key';
import { descriptionOf } from '../languages/all';
import { joinedWordsOf } from '../languages/words';
import { capitalisesNouns } from '../languages/writing';

export { formTable, formTableKey, formTableSettled, onFormTable, settleFormTable, tableAnswer, useKeptAnswers, type TableAnswer } from './tables-in-use';

/** Use this table for a language from now on (null: none); listeners hear of it. */
export function setFormTable(language: string, table: FormTable | null): void {
  putTableInUse(language, table, lookUpForms);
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
  tellFormTable(key);
}

/**
 * A word of a book in an older spelling as it is spelled today ("sig": seg, "efter": etter, "gik": gikk), for rules
 * that compare words with lists written in today's spelling (expressions, grammar words); the word itself in a book
 * in today's spelling, or when no modern spelling is known.
 */
export function modernForm(language: string, word: string): string {
  const key = primaryLanguage(language);
  if (!olderBooks.has(key)) return word;
  const table = formTable(key);
  const known = (spelling: string) => olderFirst(key)[word] === spelling || (table?.candidates(spelling) ?? null) !== null;
  return modernSpelling(word, known, true, key) ?? word;
}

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

/**
 * The candidates with nouns first for a word printed with a capital, in a language that writes its nouns with one: it
 * is a noun unless it starts a sentence, which is rarer (Haare: Haar, not haaren). Most callers pass the word's key,
 * in lower case, which says nothing about the print: there the table's order stays (tools/build-forms.py puts a
 * spelling's own word first, so "schule" is Schule and "weinen" is weinen, not Wein).
 */
function byCapital(candidates: string[], language: string, printed: string): string[] {
  if (!capitalisesNouns(language) || printed === printed.toLocaleLowerCase(language)) return candidates;
  const noun = (form: string) => form !== form.toLocaleLowerCase(language);
  return [...candidates.filter(noun), ...candidates.filter((form) => !noun(form))];
}

/** English words whose 's is "is", "has" or "us", beside those after a pronoun: "that's", "let's". */
const SHORTENED_WITH_S = new Set(['that', 'who', 'what', 'there', 'here', 'where', 'when', 'how', 'why', 'let']);

/** The word a genitive -s was written onto ("bestemors": bestemor; "mother's": mother), or null where the word has none. */
function withoutGenitiveS(key: string, genitiveS: unknown, language: string): string | null {
  if (genitiveS === 'not in the table') return key.length > 3 && key.endsWith('s') ? key.slice(0, -1) : null;
  if (genitiveS !== 'after an apostrophe') return null;
  const stem = /^(.+)['’]s$/u.exec(key)?.[1];
  // "it's" and "who's" are two words, not a pronoun's genitive.
  return stem === undefined || SHORTENED_WITH_S.has(stem) || grammarLists(language).has('pronouns', stem) ? null : stem;
}

/** The dictionary forms of a word the table has, the word itself where it is one. */
function formsOf(table: FormTable, word: string): string[] {
  const forms = table.candidates(word) ?? [];
  return forms.length > 0 ? forms : [word];
}

/** Whether the language's table lists the spelling, as a dictionary form or a form of one. */
export const isListed = (language: string, spelling: string): boolean => formTable(language)?.candidates(spelling) != null;

/** Whether the language's table gives `verb` as a dictionary form of `form`, or they are the same word. */
export function isFormOf(language: string, form: string, verb: string): boolean {
  if (form === verb) return true;
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, form);
  return answer?.candidates.includes(verb) === true || answer?.self === verb;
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
  const older = !piece && hasOlderSpellings(language) ? modernSpelling(key, (spelling) => table.candidates(spelling) !== null, olderBooks.has(primaryLanguage(language)), primaryLanguage(language)) : null;
  if (older !== null) {
    const modern = table.candidates(older) ?? [];
    return { self: older, candidates: modern.length > 0 ? lettersLast(modern, older) : [older], genitive: true };
  }
  // A common word news text writes without hamza is that word, whatever rarer word the table has for the spelling.
  const { otherSpellings, missingFromTable, genitiveS } = descriptionOf(language)?.dictionaryForm ?? {};
  const mayLackHamza = !piece && otherSpellings === 'without hamza';
  const short = mayLackHamza ? shortSpelling(key) : undefined;
  if (short !== undefined) {
    const spelled = table.candidates(short) ?? [];
    return { self: short, candidates: spelled.length > 0 ? spelled : [short], genitive: true };
  }
  const found = table.candidates(key);
  const ya = found === null && mayLackHamza ? withFinalYa(key) : null;
  const spelledWithYa = ya !== null ? table.candidates(ya) : null;
  if (ya !== null && spelledWithYa !== null) return { self: ya, candidates: spelledWithYa.length > 0 ? spelledWithYa : [ya], genitive: true };
  if (found !== null) {
    // "мне" has the level of я by the list of words that share one (word-pairs.ts): neither a letter nor a word of its own there.
    const paired = table.isPaired?.(key) === true;
    const candidates = paired ? byCapital(found, language, word) : grammarWordItself(byCapital(lettersLast(found, key), language, word), language, key);
    const counted = candidates[0] !== undefined && candidates[0] === table.usualWord?.(key);
    return { self: key, candidates, ...(counted && { counted: true as const }), ...(paired && { paired: true as const }) };
  }
  const hamza = mayLackHamza ? withHamza(key, (spelling) => table.candidates(spelling), { asIn2_5: table.asIn2_5 }) : null;
  if (hamza !== null) {
    const spelled = table.candidates(hamza) ?? [];
    return { self: hamza, candidates: spelled.length > 0 ? spelled : [hamza], genitive: true };
  }
  const stem = withoutGenitiveS(key, genitiveS, language);
  const stemFound = stem === null ? null : table.candidates(stem);
  if (stem !== null && stemFound !== null) return { self: stem, candidates: stemFound, genitive: true };
  const verbs = verbUnderPronouns(language, key, (form) => table.candidates(form));
  if (verbs) return { self: key, candidates: verbs, pronouns: true };
  // An Indonesian word with "his", "my" or a particle written onto it, a verb with di-, a word said twice ("bukunya" is buku).
  if (missingFromTable === 'words with -nya, di- or said twice') {
    const found = piece ? null : indonesianWord(key, (word) => table.candidates(word) !== null);
    return found ? { self: key, candidates: formsOf(table, found) } : null;
  }
  // A participle with an ending the table does not list ("построенные" is построить).
  const participle = table.asIn2_5 ? null : verbOfParticiple(language, key, (form) => table.candidates(form));
  if (participle) return { self: key, candidates: participle };
  // A Ukrainian verb with -ся that has no page of its own ("планується" is планувати).
  if (missingFromTable === 'verbs with -ся') {
    const verbs = verbWithoutReflexive(key, (form) => table.candidates(form));
    return verbs ? { self: key, candidates: verbs } : null;
  }
  // A Turkish word with more endings than the table lists ("edilmiştir" is etmek, "karşısına" karşı).
  if (missingFromTable !== 'words with several endings') return null;
  const dictionaryForm = turkishWord(table, key, piece);
  return dictionaryForm ? { self: key, candidates: [dictionaryForm] } : null;
}

/** The dictionary form of a compound's head (its last part): as tableForm, but a noun the head is a form of first. */
export function tableHeadForm(language: string, head: string): string | null {
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, head, true);
  if (!answer) return null;
  const endings = joinedWordsOf(language)?.nounEndings ?? [];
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
