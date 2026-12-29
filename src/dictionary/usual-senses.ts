/**
 * Which of a word's senses is its usual one, where the dictionary lists another first (round 10 of the root-cause
 * check, 15 Dec 2026). Wiktionary lists a word's senses by their history, so the oldest or rarest often comes first:
 * German aufhören "to listen up" before "to stop", Danish tøj "fabric" before "clothes", Arabic تحقيق "fulfillment"
 * before "investigation".
 *
 * Each language's file (usual-senses/<lang>.txt) comes from English Wiktionary's translation tables
 * (tools/build-usual-senses.py): it names a sense only where the first sense is listed under no English word that
 * translates the word, and a later one under two or more ("stop", "quit" and "cease" all list aufhören). That sense
 * then comes first, before the dictionary's others; the sentence's translation still chooses among all of them
 * (sense-fit.ts). Kept with the app, so offline too; each file is loaded once, when its language's first word is
 * looked up.
 *
 * File lines: `word<TAB>English words of the usual sense`; `#` starts a comment. Where the dictionary has no short line
 * for the usual sense, HiLight's own words for it: `word<TAB>Word class<TAB>definition`. German Bild was "digital
 * photograph" at best ("mental image/picture" at worst), and Gesetz "a bill by the parliamentary legislator according
 * to the procedures…" (24 Dec 2026). These are the word's ordinary senses, so the sentence's translation chooses among
 * them and the dictionary's alike, unlike HiLight's definitions of grammar words (grammar-senses.ts).
 */
import { missingFromTable } from '../languages/words';
import { shortVowelsLeftOut } from '../languages/writing';
import type { Definition, DictionaryEntry } from '../types';
import { wordLists } from '../text/word-lists';
import { isVerbFrom } from '../forms/indonesian-words';
import { arabicBareSpellings, arabicClassBySpelling, classFirst, isMadeFrom, isOfClass, ofKindsIn, type ArabicClass } from './arabic-word-class';

/** What a file says of a word: the English words that point at one of the dictionary's senses, or senses in HiLight's own words. */
export interface UsualSense {
  readonly said: readonly string[];
  readonly written: readonly Definition[];
}

/** A file's words, each to its usual sense. */
export function parseUsualSenses(text: string): ReadonlyMap<string, UsualSense> {
  const found = new Map<string, UsualSense>();
  for (const line of text.split('\n')) {
    if (line.startsWith('#')) continue;
    const [word, second, definition] = line.split('\t').map((part) => part.trim());
    if (!word || !second) continue;
    const known = found.get(word) ?? { said: [], written: [] };
    if (definition) found.set(word, { ...known, written: [...known.written, { partOfSpeech: second, text: definition }] });
    else found.set(word, { ...known, said: englishWords(second) });
  }
  return found;
}

/**
 * Each language's usual senses. English is from WordNet's counts and Wiktionary's labels
 * (tools/build-english-usual-senses.py, 18 Dec 2026). Chinese reads its single characters first (the meaning each
 * character's family shares: 河 "river", not Wiktionary's first "Yellow River"), then its words: a word's own line wins.
 */
const files = wordLists(import.meta.glob('./usual-senses/*.txt', { query: '?raw', import: 'default' }), parseUsualSenses, { zh: ['zh-characters', 'zh'] });

/** Reads the language's file once. */
export const loadUsualSenses = files.load;

/** Whether the language's file is read, or it has none: until then an entry made with it lacks its senses. */
export const usualSensesSettled = files.settled;

/** For tests: the language's senses from a text, as if its file were read. */
export const useUsualSenses = (language: string, text: string): void => files.set(language, parseUsualSenses(text));

/**
 * The entry with the usual sense of the word, and of its dictionary form, first among the dictionary's senses (after
 * HiLight's own short definitions of a grammar word); the entry itself where the file names none, or the sense is
 * not there. Never stored: the cache keeps the dictionary's answer, so a better file reaches every word.
 */
export function withUsualSenses(language: string, word: string, entry: DictionaryEntry): DictionaryEntry {
  const senses = files.now(language);
  if (!senses) return entry;
  const usual = (key: string | undefined) => (key === undefined ? undefined : (senses.get(key) ?? senses.get(key.toLocaleLowerCase(language))));
  // Arabic spells several words alike, so there the spelling says which one is meant: by its own line in the file, which
  // comes before its dictionary word's (القدم is "foot", قدم "to present"), and by its shape (arabic-word-class.ts).
  const arabic = shortVowelsLeftOut(language);
  const printed = arabic ? (usual(word) ?? writtenForPage(word, entry, usual)) : undefined;
  // HiLight's own words for exactly this spelling already are of the right kind.
  const kindKnown = !arabic || (printed?.written.length ?? 0) > 0;
  // Indonesian makes a verb from any word with me- or di-: menumpuk is "to stack", though tumpuk is first "pile" (26 Dec 2026).
  const isIndonesianVerb = (dictionaryForm: string) => missingFromTable(language) === 'words with -nya, di- or said twice' && isVerbFrom(word, dictionaryForm);
  const kindBy = (dictionaryForm: string): ArabicClass | null => {
    if (isIndonesianVerb(dictionaryForm)) return 'verb';
    return kindKnown ? null : arabicClassBySpelling(word, dictionaryForm);
  };
  const inPlace = (known: UsualSense | undefined, given: Definition[]) => known && { ...known, written: ofKindsIn(given, known.written, language) };
  const definitions = usualFirst(entry.definitions, inPlace(printed ?? usual(entry.word) ?? usual(word), entry.definitions), kindBy(entry.word));
  const lemma = entry.lemma !== undefined && entry.lemma !== entry.word ? entry.lemma : undefined;
  const ofLemma = entry.lemmaDefinitions && usualFirst(entry.lemmaDefinitions, lemma === undefined ? undefined : inPlace(printed ?? usual(lemma), entry.lemmaDefinitions), lemma && !entry.definitions.some(isMadeFrom) ? kindBy(lemma) : null, lemma);
  const lemmaDefinitions = ofLemma && !arabic ? eachWordsUsualFirst(ofLemma, lemma, usual, entry.definitions) : ofLemma;
  if (definitions === entry.definitions && lemmaDefinitions === entry.lemmaDefinitions) return entry;
  return { ...entry, definitions, ...(lemmaDefinitions && { lemmaDefinitions }) };
}

/**
 * The senses of the entry's dictionary forms, each form's own usual one first. The page of a spelling that is a word of
 * its own too names no single dictionary form: Hindi मिल is "mill" and the stem of मिलना, whose usual "to be found, to
 * get" never came first there (25 Dec 2026). A sense of another class than the form's stays where it is: Norwegian fløy
 * is a form of the verb fly "to fly", not of the noun fly "plane". `done`: the dictionary form whose senses are in order
 * already; `page`: the spelling's own lines, which say what it is a form of.
 */
function eachWordsUsualFirst(
  definitions: Definition[],
  done: string | undefined,
  usual: (key: string) => UsualSense | undefined,
  page: Definition[],
): Definition[] {
  const forms = [...new Set(definitions.map((d) => d.of))].filter((of): of is string => of !== undefined && of !== done);
  return forms.reduce((ordered, form) => {
    const known = usual(form);
    if (!known) return ordered;
    const own = ordered.filter((d) => d.of === form);
    const sorted = usualFirst(own, known, null, form);
    const classes = page.filter((d) => d.formOf && d.lemma === form).map((d) => d.partOfSpeech);
    if (sorted === own || (classes.length > 0 && !classes.includes(sorted[0]!.partOfSpeech))) return ordered;
    const at = ordered.findIndex((d) => d.of === form);
    const others = ordered.filter((d) => d.of !== form);
    return [...others.slice(0, at), ...sorted, ...others.slice(at)];
  }, definitions);
}

/** Whether the dictionary has senses under this very spelling, without the article: فعلا is "indeed", not فعل "act". */
const hasOwnSenses = (entry: DictionaryEntry, word: string): boolean =>
  entry.word === arabicBareSpellings(word)[0] && !/^ال/u.test(entry.word) && entry.definitions.some((d) => !d.formOf);

/**
 * HiLight's own words for an Arabic word printed with marks, the article or a written tanween: الإدانة and إدانةً are
 * إدانة "condemnation", though the table of forms has them under the verb دان "to owe" (24 Dec 2026). With the article
 * only the senses that are no verb's count.
 */
function writtenWithoutArticle(word: string, usual: (key: string) => UsualSense | undefined): UsualSense | undefined {
  for (const spelling of arabicBareSpellings(word)) {
    const written = (usual(spelling)?.written ?? []).filter((sense) => isOfClass(sense, 'noun'));
    if (written.length > 0) return { said: [], written };
  }
  return undefined;
}

/**
 * HiLight's own words for an Arabic word with no line for its very spelling: those of the same word without its article
 * or feminine or plural ending, else those of the page the word was found on: بمتابعة "by following" is on the page of
 * متابعة, "following", though that page names the verb تابع, whose own line is "belonging to" (27 Dec 2026).
 */
function writtenForPage(word: string, entry: DictionaryEntry, usual: (key: string) => UsualSense | undefined): UsualSense | undefined {
  const found = hasOwnSenses(entry, word) ? undefined : (writtenWithoutArticle(word, usual) ?? (hasNoPage(entry) ? writtenWithoutEnding(word, usual) : undefined));
  if (found || entry.lemma === undefined || entry.lemma === entry.word || entry.word === word) return found;
  const ofPage = usual(entry.word);
  return ofPage && ofPage.written.length > 0 ? ofPage : undefined;
}

/** Whether the dictionary has no page for the word, and only the table of forms or the word's own shape says which word it is a form of. */
const hasNoPage = (entry: DictionaryEntry): boolean => entry.definitions.every((d) => d.formOf && d.text === `form of ${d.lemma}`);

/** The article and the small words written onto an Arabic word: وللمدونين is و "and", ل "for", the article and مدونين. */
const ARABIC_BEFORE = /^[وف]?(?:[بك]?ال|لل|[بكل])?/u;
/** The feminine and plural endings of an Arabic noun or adjective. */
const ARABIC_ENDING = /(?:ة|ات|ون|ين)$/u;

/**
 * HiLight's own words for the noun or adjective that an Arabic word with no page is the feminine or a plural of: المهمشة
 * is مهمش "marginalised", though the table of forms has it under the verb همش, whose first sense is "to bite", and
 * للمدونين "for the bloggers" is مدون, not دون "low" (27 Dec 2026).
 */
function writtenWithoutEnding(word: string, usual: (key: string) => UsualSense | undefined): UsualSense | undefined {
  const [bare = word] = arabicBareSpellings(word);
  const stem = bare.replace(ARABIC_BEFORE, '').replace(ARABIC_ENDING, '');
  if (stem.length < 3 || stem === bare) return undefined;
  for (const spelling of [stem, `${stem}ة`]) {
    const written = (usual(spelling)?.written ?? []).filter((sense) => isOfClass(sense, 'noun'));
    if (written.length > 0) return { said: [], written };
  }
  return undefined;
}

/**
 * The definitions with the usual sense before the dictionary's other senses, those of the kind of word `kind` before
 * the rest (arabic-word-class.ts); the same list when there is nothing to move or add.
 */
function usualFirst(given: Definition[], usual: UsualSense | undefined, kind: ArabicClass | null, lemma?: string): Definition[] {
  const definitions = classFirst(given, kind);
  if (!usual) return rareLater(definitions);
  const moved = usual.said.length > 0 ? saidFirst(definitions, usual.said, kind) : definitions;
  if (usual.written.length === 0) return moved;
  // The kind of word again, over HiLight's own words too: ذكرت is "to mention", not ذكر "male" (24 Dec 2026).
  return classFirst(writtenFirst(moved, writtenOf(usual.written, moved, lemma), lemma !== undefined), kind);
}

/**
 * Labels of a sense that is old or rare ("(archaic) month", "obsolete, rare"). Not "uncommon", which often stands on a
 * word's only plain sense (Vietnamese lam "blue"), nor "obsolete on its own" or "dated outside Canada", which say that
 * the sense lives on somewhere (24 Dec 2026).
 */
const OLD_LABEL = /^(?:now )?(?:rare|obsolete|archaic|dated)(?: or (?:rare|obsolete|archaic|dated|literary|poetic|dialectal?|historical|vulgar))?$/iu;
/** Labels of a sense never put first for a reader in place of another. */
const COARSE_LABEL = /^(?:vulgar|offensive|derogatory|slang|ethnic slur)$/iu;
/** A line that only points to another word, or says that people are called so, says less than an old sense does (Thai อนุทิน "diary", also a given name). */
const SAYS_LESS = /\b(?:given name|surname)\b|\b(?:spelling|form|synonym|ellipsis|clipping|abbreviation) of\b/u;

const isLabelled = (definition: Definition, label: RegExp): boolean => (definition.labels ?? []).some((said) => said.split(',').some((part) => label.test(part.trim())));
const isOldSense = (definition: Definition): boolean => isLabelled(definition, OLD_LABEL);
const isPlainSense = (definition: Definition): boolean => !definition.formOf && !isOldSense(definition) && !isLabelled(definition, COARSE_LABEL) && !SAYS_LESS.test(definition.text);

/**
 * The definitions without a sense the language hardly uses now in first place: Italian luna was "a month" (archaic)
 * before "moon", Spanish acerca "adjacent", Japanese 羽 "the portion of a feather where the quill attaches to the skin"
 * (24 Dec 2026). The dictionary's senses so marked before its first other one go right after it, within the same dictionary word.
 */
function rareLater(definitions: Definition[]): Definition[] {
  const first = definitions.findIndex((d) => !d.ownSense && !d.formOf);
  if (first < 0 || !isOldSense(definitions[first]!)) return definitions;
  const usual = definitions.findIndex((d, at) => at > first && isPlainSense(d) && d.of === definitions[first]!.of);
  if (usual < 0) return definitions;
  return [...definitions.slice(0, first), definitions[usual]!, ...definitions.slice(first, usual), ...definitions.slice(usual + 1)];
}

/**
 * HiLight's own words for a sense, naming the dictionary form they belong to where the dictionary's senses name theirs
 * (the word is a form of more than one). Without it the word panel put them after that form's other senses: Russian
 * "языке" was "prisoner for interrogation, canary, informer", not "language" (24 Dec 2026).
 */
function writtenOf(written: readonly Definition[], definitions: readonly Definition[], lemma: string | undefined): readonly Definition[] {
  const named = lemma !== undefined && definitions.some((d) => d.of === lemma);
  return named ? written.map((sense) => ({ ...sense, of: lemma })) : written;
}

/**
 * The definitions with HiLight's own words for the usual sense before the dictionary's first sense; the same list when
 * they stand there already. Among the senses of a word's dictionary form they also come before a line that makes that
 * form a form of a third word: Turkish şarkıyı is a form of şarkı "song", which is also "accusative singular of şark"
 * (25 Dec 2026). One that is already among HiLight's own short definitions stays in its place there: Danish bo, "to
 * live" in both lists, lost it and was "nest" (29 Dec 2026).
 */
function writtenFirst(definitions: Definition[], written: readonly Definition[], ofDictionaryForm: boolean): Definition[] {
  const isIn = (list: readonly Definition[], d: Definition) => list.some((sense) => sense.text === d.text && sense.partOfSpeech === d.partOfSpeech);
  const own = definitions.filter((d) => d.ownSense);
  const added = written.filter((d) => !isIn(own, d));
  const others = definitions.filter((d) => !isIn(added, d));
  const firstSense = others.findIndex((d) => !d.ownSense && (ofDictionaryForm || !d.formOf));
  const at = firstSense < 0 ? others.length : firstSense;
  const ordered = [...others.slice(0, at), ...added, ...others.slice(at)];
  const same = ordered.length === definitions.length && ordered.every((d, k) => d.text === definitions[k]!.text);
  return same ? definitions : ordered;
}

/** The definitions with the first one that says all of `said` moved before the dictionary's other senses. */
function saidFirst(definitions: Definition[], said: readonly string[], kind: ArabicClass | null): Definition[] {
  const own = definitions.filter((d) => d.ownSense);
  const rest = definitions.filter((d) => !d.ownSense);
  const all = rest.filter((d) => !d.formOf);
  const meanings = all.some((d) => isOfClass(d, kind)) ? all.filter((d) => isOfClass(d, kind)) : all;
  // A definition that starts with the words comes before one that only holds them: 河 "river" is "river, especially a
  // smaller river", not "Yellow River, Huang He", the first sense, which says "river" too (Ane, 17 Dec 2026).
  const usual = meanings.find((d) => startsWith(d.text, said)) ?? meanings.find((d) => says(d.text, said));
  if (!usual || usual === meanings[0]) return definitions;
  // In the place of the dictionary's first sense, so that a line naming the word a form of another stays where it was.
  const others = rest.filter((d) => d !== usual);
  const at = others.indexOf(meanings[0]!);
  return [...own, ...others.slice(0, at), usual, ...others.slice(at)];
}

/** Whether a definition holds every one of the words, its bracketed notes left out. */
function says(text: string, said: readonly string[]): boolean {
  const words = new Set(englishWords(text.replace(/\([^)]*\)/g, ' ')));
  return said.every((word) => words.has(word));
}

/** Whether a definition's head, up to its first comma, semicolon or bracket, is the words and nothing more. */
function startsWith(text: string, said: readonly string[]): boolean {
  const head = englishWords(text.split(/[,;(]/u)[0] ?? '').filter((word) => !ARTICLES.has(word));
  const words = said.filter((word) => !ARTICLES.has(word));
  return head.length === words.length && head.every((word, at) => word === words[at]);
}

/** Words a definition's head may start with that name no sense: "to stop", "a river". */
const ARTICLES = new Set(['to', 'a', 'an', 'the']);

function englishWords(text: string): string[] {
  return text.toLowerCase().match(/[a-z][a-z'-]*/g) ?? [];
}
