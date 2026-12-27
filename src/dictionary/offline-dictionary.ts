/**
 * A language's dictionary on the device, for looking words up with no connection (Ane, 17 Dec 2026: "would it be
 * possible for readers to download some chapters in advance to have the full experience offline as well?"). The
 * same entries as English Wiktionary, the app's dictionary online, built by tools/build-dictionary.py into
 * public/dictionaries/<language>/: an index.json and the dictionary cut into small gzipped parts, each named by its
 * contents. The reader downloads it on the Data page of Settings; it is kept in a cache of its own
 * ('hilight-dictionaries') and used only when Wiktionary cannot answer (see wiktionary-lookup.ts), so a reader who
 * never downloads one looks words up as before.
 *
 * A download stores every part before the index: a dictionary whose index is stored is whole. A lookup reads the one
 * part that holds the word (the parts are sorted, and the index names each part's first word), so it never holds the
 * whole dictionary in memory.
 */
import { DownloadError, downloadFailed, type DownloadFailure } from '../downloads/download-failure';
import type { ExpectedFile } from '../downloads/fetch-checked';
import { browserAccess, fileStoresIn, type FileAccess } from '../downloads/file-store';
import { isNoRoom } from '../downloads/no-room';
import { gunzipText, siteFolder } from '../downloads/site-lists';
import { pageNameOf, primaryLanguage } from '../text/word-key';
import type { Section } from './wiktionary';
import { nameOnWiktionary } from './wiktionary';
import { deviceSaysOffline } from './network';

export const DICTIONARY_CACHE = 'hilight-dictionaries';

export interface DictionaryPart {
  /** The first word in the part, as JavaScript orders strings. */
  first: string;
  file: string;
  bytes: number;
}

export interface DictionaryIndex {
  format: number;
  language: string;
  entries: number;
  /** The bytes of the parts and the simple definitions together: the download's size. */
  bytes: number;
  parts: DictionaryPart[];
  /** English: the parts of the definitions in simple words (simple-english.ts), downloaded with the dictionary. */
  simple?: DictionaryPart[];
}

export interface DictionaryStorage extends FileAccess {
  gunzip(bytes: Uint8Array): Promise<string>;
  /** The folder of the dictionaries, ending in "/". */
  base: string;
}

/** How many parts are downloaded at once. */
const DOWNLOADS_AT_ONCE = 4;
/** How many parts read lately are kept in memory: a page's words fall in a few parts. */
const PARTS_KEPT = 4;

export function defaultDictionaryStorage(): DictionaryStorage {
  return {
    ...browserAccess(DICTIONARY_CACHE),
    gunzip: gunzipText,
    base: siteFolder('dictionaries'),
  };
}

let storage: DictionaryStorage | null = null;
const currentStorage = () => (storage ??= defaultDictionaryStorage());

/** Use another storage, for tests; null goes back to the browser's. */
export function useDictionaryStorage(next: DictionaryStorage | null): void {
  storage = next;
  indexes.clear();
  parts.clear();
}

function dictionaryLanguage(language: string): string | null {
  const code = primaryLanguage(language);
  return nameOnWiktionary(code) ? code : null;
}

const indexUrl = (store: DictionaryStorage, language: string) => `${store.base}${language}/index.json`;
const partUrl = (store: DictionaryStorage, language: string, part: DictionaryPart) => `${store.base}${language}/${part.file}`;

/**
 * The formats of tools/build-dictionary.py this app reads. 1: a line is the word, its part of speech and its definitions;
 * 2 (Arabic): the headword as the page prints it comes third, before the definitions. An app that reads only 1 takes a
 * format-2 index for none, so it never shows a headword as a definition.
 */
const FORMATS: readonly number[] = [1, 2];

function isIndex(value: unknown): value is DictionaryIndex {
  if (typeof value !== 'object' || value === null) return false;
  const index = value as Partial<DictionaryIndex>;
  return FORMATS.includes(index.format as number) && typeof index.bytes === 'number' && Array.isArray(index.parts) && index.parts.every((part) => typeof part?.first === 'string' && typeof part.file === 'string');
}

/** Every file a dictionary is downloaded as. */
const filesOf = <Part>(index: { parts: readonly Part[]; simple?: readonly Part[] }): Part[] => [...index.parts, ...(index.simple ?? [])];

/**
 * Which build of a dictionary an index is: a hash (32-bit FNV-1a, in hex) of its parts' names, which are named by
 * their contents. tools/language-files.mjs writes each dictionary's build on the site into language-files.json the same
 * way, so the app tells a dictionary stored before a rebuild without asking the site.
 */
export function dictionaryBuild(index: { parts: readonly Pick<DictionaryPart, 'file'>[]; simple?: readonly Pick<DictionaryPart, 'file'>[] }): string {
  let hash = 0x811c9dc5;
  for (const char of filesOf(index).map((part) => part.file).join(',')) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** The stored dictionaries' indexes by language: a promise, so that lookups at once read the cache once. */
const indexes = new Map<string, Promise<DictionaryIndex | null>>();

/** The index of the language's stored dictionary, or null when none is stored. */
export function storedDictionary(language: string): Promise<DictionaryIndex | null> {
  const code = dictionaryLanguage(language);
  if (!code) return Promise.resolve(null);
  let index = indexes.get(code);
  if (!index) {
    const store = currentStorage();
    index = (async () => {
      const cache = await store.open();
      const hit = await cache?.match(indexUrl(store, code)).catch(() => undefined);
      const data: unknown = hit ? await hit.json().catch(() => null) : null;
      return isIndex(data) ? data : null;
    })();
    indexes.set(code, index);
  }
  return index;
}

/** The index of the language's dictionary on the site, to offer its download: null when it cannot be fetched. */
export async function availableDictionary(language: string): Promise<DictionaryIndex | null> {
  const code = dictionaryLanguage(language);
  if (!code) return null;
  const store = currentStorage();
  try {
    const response = await store.fetch(indexUrl(store, code), { cache: 'no-cache' });
    const data: unknown = response.ok ? await response.json() : null;
    return isIndex(data) ? data : null;
  } catch {
    return null;
  }
}

export type DownloadResult = 'done' | 'cancelled' | DownloadFailure;

/** What came of a download that ended with this error. */
function failureOf(error: unknown, signal?: AbortSignal): Exclude<DownloadResult, 'done'> {
  if (signal?.aborted) return 'cancelled';
  if (isNoRoom(error)) return 'no-room';
  return error instanceof DownloadError ? error.reason : 'not-kept';
}

/** The store of the dictionaries' files: the browser's, or a test's own. */
const storeIn = fileStoresIn(DICTIONARY_CACHE, downloadFailed('dictionaries'));

const expected = (store: DictionaryStorage, language: string, part: DictionaryPart): ExpectedFile => ({ url: partUrl(store, language, part), size: part.bytes, gzipped: true });

/**
 * Download the language's dictionary and keep it, the parts first and the index last. `progress` hears how many of
 * its bytes are on the device. A dictionary stored before, of another build, is replaced: its parts that the new one
 * does not name are removed once the new index is stored. When the connection is lost, the parts that arrived stay,
 * and the next download fetches only the others.
 */
export async function downloadDictionary(
  language: string,
  { progress, signal }: { progress?: (stored: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<DownloadResult> {
  const code = dictionaryLanguage(language);
  if (!code) return 'mismatch';
  const store = currentStorage();
  const cache = await store.open();
  if (!cache) return 'not-kept';
  const index = await availableDictionary(code);
  if (!index) return deviceSaysOffline() ? 'offline' : 'unreachable';
  progress?.(0, index.bytes);
  try {
    const files = filesOf(index).map((part) => expected(store, code, part));
    await storeIn(store).download(files, (_, bytes) => progress?.(bytes!.received, bytes!.total), signal, DOWNLOADS_AT_ONCE);
    signal?.throwIfAborted();
    await cache.put(indexUrl(store, code), new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json' } }));
  } catch (error) {
    const failure = failureOf(error, signal);
    // Not wanted, or in the way on a full device: the parts go. A dictionary stored before stays whole.
    if (failure === 'cancelled' || failure === 'no-room') await removeUnnamedParts(store, code, await storedDictionary(code));
    return failure;
  }
  indexes.set(code, Promise.resolve(index));
  forgetParts(code);
  await removeUnnamedParts(store, code, index);
  return 'done';
}

/** The bytes of the language's dictionary on this device that are no whole one: the parts of a download that was cut off. */
export async function leftoverDictionaryBytes(language: string): Promise<number> {
  const code = dictionaryLanguage(language);
  if (!code || (await storedDictionary(code))) return 0;
  const store = currentStorage();
  const cache = await store.open();
  let bytes = 0;
  for (const url of await storedParts(store, code)) bytes += Number((await cache?.match(url))?.headers.get('Content-Length')) || 0;
  return bytes;
}

/** The addresses of the language's parts on this device. */
async function storedParts(store: DictionaryStorage, language: string): Promise<string[]> {
  const folder = `${store.base}${language}/`;
  const stored = (await (await store.open())?.keys().catch(() => [])) ?? [];
  return stored.map((request) => request.url).filter((url) => url.startsWith(folder) && !url.endsWith('/index.json'));
}

/** Remove the language's parts that `index` does not name (all of them when it is null). */
async function removeUnnamedParts(store: DictionaryStorage, language: string, index: DictionaryIndex | null): Promise<void> {
  const keep = new Set((index ? filesOf(index) : []).map((part) => partUrl(store, language, part)));
  await storeIn(store).remove((await storedParts(store, language)).filter((url) => !keep.has(url)));
}

/** Remove the language's dictionary from the device. */
export async function removeDictionary(language: string): Promise<void> {
  const code = dictionaryLanguage(language);
  if (!code) return;
  const store = currentStorage();
  indexes.set(code, Promise.resolve(null));
  forgetParts(code);
  await (await store.open())?.delete(indexUrl(store, code)).catch(() => false);
  await removeUnnamedParts(store, code, null);
}

/** Parts read lately, by URL: each word to its lines. Most recently read last. */
const parts = new Map<string, Promise<Map<string, string[]> | null>>();

function forgetParts(language: string): void {
  const folder = `${currentStorage().base}${language}/`;
  for (const url of [...parts.keys()]) if (url.startsWith(folder)) parts.delete(url);
}

/** The part that would hold `word`: the last whose first word is not after it. */
export const partFor = (index: DictionaryIndex, word: string): DictionaryPart | null => partHolding(index.parts, word);

/** Of parts in the order of their first words, the one that would hold `word`. */
export function partHolding(parts: readonly DictionaryPart[], word: string): DictionaryPart | null {
  let low = 0;
  let high = parts.length - 1;
  let found: DictionaryPart | null = null;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const part = parts[middle]!;
    if (part.first <= word) {
      found = part;
      low = middle + 1;
    } else high = middle - 1;
  }
  return found;
}

/** A part's text as a map of each word to its lines (a word's lines are always in one part). */
export function parsePart(text: string): Map<string, string[]> {
  const words = new Map<string, string[]>();
  for (const line of text.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab <= 0) continue;
    const word = line.slice(0, tab);
    const lines = words.get(word);
    if (lines) lines.push(line);
    else words.set(word, [line]);
  }
  return words;
}

function readPart(store: DictionaryStorage, language: string, part: DictionaryPart): Promise<Map<string, string[]> | null> {
  const url = partUrl(store, language, part);
  let read = parts.get(url);
  if (read) {
    parts.delete(url);
  } else {
    read = (async () => {
      const cache = await store.open();
      const hit = await cache?.match(url).catch(() => undefined);
      return hit ? parsePart(await store.gunzip(new Uint8Array(await hit.arrayBuffer()))) : null;
    })().catch(() => null);
  }
  parts.set(url, read);
  while (parts.size > PARTS_KEPT) parts.delete(parts.keys().next().value!);
  return read;
}

/** How long a lookup waits for its simple definitions before it is answered without them. */
const SIMPLE_PART_WAIT_MS = 1500;

/**
 * The text of a part of the English definitions in simple words (simple-english.ts): the copy on this device, else
 * the site's, of which a copy is then kept for offline use. Null when neither can be read.
 */
export async function readSimplePart(part: DictionaryPart): Promise<string | null> {
  const store = currentStorage();
  const url = partUrl(store, 'en', part);
  try {
    const cache = await store.open();
    const kept = await cache?.match(url).catch(() => undefined);
    const response = kept ?? (await store.fetch(url, { signal: AbortSignal.timeout(SIMPLE_PART_WAIT_MS) }));
    if (!response.ok) return null;
    if (!kept) cache?.put(url, response.clone()).catch(() => {});
    return await store.gunzip(new Uint8Array(await response.arrayBuffer()));
  } catch {
    return null;
  }
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** "[with con ‘with’]": how a sense takes its object, which Wiktionary marks as a label, not part of the definition. */
const OBJECT_NOTE = /\s*\[with [^\]]*\]/gu;

/** Text with its "[with …]" notes marked as Wiktionary marks them (wiktionary.ts takes them out as labels). */
function withObjectNotes(text: string): string {
  let html = '';
  let from = 0;
  for (const note of text.matchAll(OBJECT_NOTE)) {
    html += `${escape(text.slice(from, note.index))} <span class="object-usage-tag">${escape(note[0].trim())}</span>`;
    from = note.index + note[0].length;
  }
  return html + escape(text.slice(from));
}

const asPattern = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A dictionary form followed by the grammar marks Wiktionary prints after its link ("دُسْتُورِيّ m", "Hundert n", "öl c",
 * "vaso m or f", "знати impf"), as the export gives some: the link is to the word alone. Without the marks of a verb's
 * aspect, 6,700 Ukrainian and 400 Russian forms (знаю, пішов) said which form they are and nothing about what they mean
 * (24 Dec 2026). Only a word of one piece, and never in English, where "soft c" is a word.
 */
const GRAMMAR_MARK = '(?:pf|impf|m|f|n|c|pl|pers|inan|anim)';
const MARKS_AFTER = new RegExp(`^(\\S+) ${GRAMMAR_MARK}(?: (?:or )?(?:${GRAMMAR_MARK}|sg|du))*$`, 'u');

/**
 * A line that only names another spelling or form of the word, which the export does not mark as one: "Traditional tone
 * placement spelling of uỷ ban.", "post-1990 spelling of naître", "(informal) nuqtaless form of आख़री (āxrī)". On
 * Wiktionary's page the word it names is a link, and the reader sees that word's meaning. The words before "form"
 * have no article and no preposition, so that "a form of punishment" and "in the form of a tower" stay definitions. In
 * the 20 downloaded dictionaries about 18,000 lines are such (24 Dec 2026): Vietnamese hóa, khóa and tòa, Portuguese
 * crômio and Hindi आखरी showed the name of a spelling and no meaning.
 */
const NAMES_A_SPELLING =
  /^(\([^()]*\) )?((?:(?!(?:an?|the|in|as|any|some|one|by|with|to|for|forms?)\b)[^\s(),;:.–]+ ){1,6}(?:spelling|form)(?: \([^()]*\))? of )((?!(?:address|the|an?|certain|common)(?!\p{L}))[^\s(),;:／/+[“”"][^(),;:／/+[“”"]*?)((?: ?[／/][^\s(]+)?(?:;? (?:which|under|used|may still|still used|when|before|after)\b.*| \([^()]*(?:\([^()]*\)[^()]*)*\))?\.?)$/iu;

/**
 * A line that only says which form of a word this is, which the export does not mark either: "third-person singular
 * synthetic future indicative of ма́ти impf (máty)", "vocative/locative singular of serwis", "active of rilis". In the
 * downloaded dictionaries about 2,300 words have one (24 Dec 2026): Polish 830, Indonesian 610, Ukrainian 460, Finnish
 * 360, Swedish 40, French 30. Turkish writes "third-person singular single-possession possessive nominative of mahkeme"
 * and "second/third-person singular single-possession possessive ablative of saat".
 * Turkish başla is "second-person singular present simple imperative positive degree of başlamak", Indonesian carikan
 * "ditransitive/transitive of cari" (26 Dec 2026). Portuguese chegaram is "third-person plural preterite/pluperfect indicative of chegar" (26 Dec 2026).
 * Russian летняя is "feminine (singular) nominative of ле́тний" (26 Dec 2026).
 * Dutch uitkomt is "second/third-person singular dependent-clause present indicative of uitkomen", as every verb in two
 * parts is after "dat" or "die" (27 Dec 2026).
 * Written in grammar words alone, so that "degree of purity" and "first of all" stay definitions.
 */
const GRAMMAR_WORD =
  '(?:(?:first|second|third)(?:/(?:first|second|third))*(?:-person|(?= singular| plural))|(?:single|multiple)-possession|possessive|possessed(?! of)|\\(singular\\)|aorist|single|simple|singular|plural|dual|nominative|genitive|dative|dat|accusative|acc|instrumental|locative|loc|vocative|ablative|masculine|feminine|neuter|virile|animate|inanimate|personal|synthetic|present|past|future|imperfect|preterite|pluperfect|indicative|imperative?|subjunctive|conditional|infinitive|perfective|imperfective|passive|active|participle|definite|indefinite|old|transitive|ditransitive|(?:dependent|main)-clause|\\(gij\\)|(?:positive|negative) degree|ability participle)';
const NAMES_A_FORM = new RegExp(`^((?:\\([^()]*\\) )?(?:${GRAMMAR_WORD}[ /])+of )([^\\s(),;:/“”"]+)((?: ${GRAMMAR_MARK})*(?: \\(.*\\))?\\.?)$`, 'u');

/**
 * A verb with its pronouns written onto it, in Italian: "compound of the infinitive vedere with lo" (vederlo), "compound of
 * di', the second-person singular imperative form of dire, with mi" (dimmi, "tell me"). The verb is the word it is a
 * form of. The Italian dictionary has 33,000 such lines (26 Dec 2026).
 */
const VERB_WITH_PRONOUNS = /^compound of (?:the infinitive |[^,]+, the [^,]+ of )([^\s,()]+)(?=,? with )/u;

/**
 * The dictionary form in what the export marks as one, where that is more than a word: Finnish "third active infinitive
 * of ottaa" (ottamatta "without taking") and "markkinat /markkina", two spellings of one word (markkinoilla "on the
 * market"). 2,000 Finnish forms said which form they are and nothing about what they mean (25 Dec 2026). Chinese prints
 * its two scripts so, which has a page name of its own (pageNameOf).
 */
const THROUGH_A_FORM = new RegExp(`^(?:the )?(?:(?:first|second|third|fourth|fifth|long) )*(?:${GRAMMAR_WORD}[ /])+of (\\S+)$`, 'u');
const TWO_SPELLINGS = /^([^/]+) \/\S/u;
/**
 * What the export takes for a part of the word in an old German spelling: "Fluss which was deprecated in the spelling
 * reform" for Fluß. 950 words of older books (Kuß, Schloß, muß) said so and gave no meaning (27 Dec 2026).
 */
const DEPRECATED_SINCE = / which was deprecated in .*$/u;
function dictionaryFormIn(given: string, language: string): string {
  const named = given.replace(DEPRECATED_SINCE, '');
  const word = THROUGH_A_FORM.exec(named)?.[1] ?? named;
  return (primaryLanguage(language) !== 'zh' && TWO_SPELLINGS.exec(word)?.[1]) || word;
}

/**
 * A Norwegian form that is no longer correct: "form removed with the spelling reform of 2005; superseded by mycel".
 * The dictionary has 300 (27 Dec 2026), and the word it names has the meaning.
 */
const REPLACED_BY = /^(?:\([^()]*\) )?form removed .*; superseded by ([^\s(),;:]+)\.?$/u;

/** Languages whose nouns may have a gender for each sense, printed after it: Swedish värme "heat, warmth (high temperature) c". */
const SENSE_GENDER_IN = new Set(['sv', 'da', 'nl']);
const SENSE_GENDER = /(?<=[\p{Ll})]) [cn]$/u;

/** The line with the word it names marked, as the export marks the others (`@word@text`), or the line itself. */
function withNamedWord(definition: string): { label: string; definition: string } {
  // Marked by the export already: marked twice, "@är@pronunciation spelling of är" was shown with its marks.
  if (definition.startsWith('@')) return { label: '', definition };
  const form = NAMES_A_FORM.exec(definition)?.[2] ?? VERB_WITH_PRONOUNS.exec(definition)?.[1];
  if (form) return { label: '', definition: `@${form}@${definition}` };
  const newer = REPLACED_BY.exec(definition)?.[1];
  if (newer) return { label: '', definition: `@${newer}@former spelling of ${newer}` };
  const [, label = '', lead, word, rest] = NAMES_A_SPELLING.exec(definition) ?? [];
  if (!lead || !word || word.includes('@')) return { label: '', definition };
  return { label: label.trim(), definition: `@${word}@${lead}${word}${rest}` };
}

const labelHtml = (label: string) => `<span class="usage-label-sense">${escape(label)}</span> `;

/**
 * One definition of the dictionary's format as the HTML Wiktionary's definition endpoint gives (see wiktionary.ts).
 * `language`: the language's code, for the name of the page a form-of line links to: the export prints the dictionary
 * form with its marks (Russian stress, Arabic vowels), and Wiktionary's link has them only in its text, not in its
 * title. With the marks in the title, the dictionary form was looked up as утиха́ть, which the dictionary has under
 * утихать, so almost every Russian and Arabic form had no meaning offline (17 Dec 2026).
 */
export function definitionHtml(definition: string, languageName: string, language = ''): string {
  const named = withNamedWord(definition);
  const formOf = /^@([^@]+)@(.*)$/su.exec(named.definition);
  if (formOf) {
    const [, marking, text] = formOf as unknown as [string, string, string];
    const given = dictionaryFormIn(marking, language);
    const marked = primaryLanguage(language) === 'en' ? null : MARKS_AFTER.exec(given);
    const lemma = marked ? marked[1]! : given;
    const page = pageNameOf(lemma, language);
    const link = `<span class="form-of-definition-link"><i class="mention"><a rel="mw:WikiLink" href="/wiki/${encodeURIComponent(page)}#${encodeURIComponent(languageName)}" title="${escape(page)}">${escape(lemma)}</a></i></span>`;
    // The word it is a form of, where the line names it ("plural of terreno", "superseded spelling of rio, deprecated
    // in 2010"); a line that does not name it gets the link after it, so that the form still leads to its word.
    const place = new RegExp(`(?<![\\p{L}\\p{M}])${asPattern(lemma)}(?![\\p{L}\\p{M}])`, 'u').exec(text);
    const said = place ? `${escape(text.slice(0, place.index))}${link}${escape(text.slice(place.index + lemma.length))}` : `${escape(text)} ${link}`;
    return `${named.label && labelHtml(named.label)}<span class="form-of-definition use-with-mention">${said}</span>`;
  }
  const meaning = SENSE_GENDER_IN.has(primaryLanguage(language)) ? definition.replace(SENSE_GENDER, '') : definition;
  const labelled = /^\(([^()]+)\)\s+(.+)$/su.exec(meaning);
  if (labelled) return `${labelHtml(`(${labelled[1]!})`)}${withObjectNotes(labelled[2]!)}`;
  return withObjectNotes(meaning);
}

/**
 * A word's lines as the sections the definition endpoint gives, one per part of speech, in the dictionary's order. In
 * format 2 each line names its headword, which its section keeps (Section.headword), one section per part of speech
 * and headword as on the page: an Arabic word printed with its vowels then takes only the lines about it (كُتُب "books",
 * not كَتَبَ "to write"), as online (arabic-vowels.ts).
 */
export function sectionsFromLines(lines: string[], languageName: string, language = '', format = 1): Section[] {
  const sections: Section[] = [];
  for (const line of lines) {
    const [word = '', partOfSpeech = '', ...rest] = line.split('\t');
    const headword = format >= 2 ? rest.shift() || word : undefined;
    const html = rest.filter((d) => d !== '').map((d) => definitionHtml(d, languageName, language));
    if (html.length === 0) continue;
    const same = sections.find((section) => section.partOfSpeech === partOfSpeech && section.headword === headword);
    if (same) same.definitions.push(...html.filter((d) => !same.definitions.includes(d)));
    else sections.push({ partOfSpeech, definitions: html, ...(headword !== undefined && { headword }) });
  }
  return sections;
}

/**
 * The word's sections from the language's stored dictionary: null when no dictionary is stored (or it cannot be
 * read), an empty list when the dictionary has no entry for the word.
 */
export async function offlineSections(language: string, word: string): Promise<Section[] | null> {
  const code = dictionaryLanguage(language);
  if (!code) return null;
  const index = await storedDictionary(code);
  if (!index) return null;
  const part = partFor(index, word);
  if (!part) return [];
  const words = await readPart(currentStorage(), code, part);
  if (!words) return null;
  return sectionsFromLines(words.get(word) ?? [], nameOnWiktionary(code) ?? '', code, index.format);
}
