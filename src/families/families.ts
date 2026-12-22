/**
 * Word families for the family tree in a word's entry (stories V5 and V6),
 * from the files tools/build-families.mjs builds out of Wiktionary
 * (public/families/<language>.json.gz). Two kinds:
 *
 * - roots (Spanish, Norwegian): the words built from one dictionary word ("hacer":
 *   deshacer, rehacer, quehacer…), with the stem they share when the build
 *   was sure of it, and how each is built ("des-" + "hacer");
 * - syllables (Korean): the Sino-Korean words that share a syllable written
 *   with one Hanja character (학 學: 학교, 대학, 학생…); a native Korean word,
 *   which has no Hanja, has a family of the words built from it, as a root
 *   (구름: 먹구름, 비구름…);
 * - letters (Arabic, stories WF4-WF5): the words of one root, the three or
 *   four letters a family of words is built on (ك ت ب: كِتَاب book, كَاتِب
 *   writer, مَكْتَبَة library…), each word with its vowels written in;
 * - characters (Chinese, Japanese, story WF6): the words written with one
 *   character (学: 学校, 大学, 学生…), each with its reading, built by
 *   tools/build-character-families.mjs.
 *
 * A file is fetched the first time an entry in its language opens, and kept
 * for the session (and by the browser's cache). A language without a file, or
 * a word the file says nothing about, has no family: nothing is made up.
 */
import { makeWayForPresses } from '../reader-pause';
import { gunzipText } from '../forms/download';
import { chineseScript } from '../text/chinese-script';
import { syllablesText } from '../text/chinese-reading-style';
import { primaryLanguage } from '../text/word-key';

/** What the file says about one word: its short meaning, its etymology's first step, its parts, its Hanja. */
export interface WordFacts {
  g?: string;
  e?: string;
  p?: string[];
  h?: string;
  /** An Arabic word written with its vowels (كِتَاب), where they differ from its key. */
  v?: string;
  /** A Chinese or Japanese word's reading: pinyin (xuéxiào) or kana (がっこう). */
  r?: string;
  /** The reading of each of its characters in this word (学校: がっ, こう), empty for kana. */
  c?: string[];
  /** A Chinese spelling's script where the two scripts write the word differently: Traditional or Simplified. */
  x?: 't' | 's';
}

export interface RootsData {
  format: 1;
  kind: 'roots';
  words: Record<string, WordFacts>;
  /** A root and the words built from it, most common first. */
  families: Record<string, string[]>;
  /** A word built from a root: that root. */
  roots: Record<string, string>;
  /** The part of a root its family shares, where the build was sure of it. */
  stems: Record<string, string>;
  /** Prefixes and suffixes, with a short meaning: "re-": "again". */
  affixes: Record<string, string>;
}

export interface SyllablesData {
  format: 1;
  kind: 'syllables';
  words: Record<string, WordFacts>;
  /** A syllable with its Hanja ("학學") and the words that have it, most common first. */
  syllables: Record<string, string[]>;
  /** A Hanja character's reading and meaning: "學": ["학", "to learn, to study"]. */
  hanja: Record<string, [string, string]>;
  /**
   * Native words, which have no Hanja: each root ("구름") with the words built from it (먹구름, 비구름), and a word
   * built from a root, that root. Absent from files built before 8 Dec 2026.
   */
  native?: { families: Record<string, string[]>; roots: Record<string, string> };
}

export interface LettersData {
  format: 1;
  kind: 'letters';
  /** A word by its key, without vowel marks (كتاب), with its short meaning and its spelling with vowels (كِتَاب). */
  words: Record<string, WordFacts>;
  /** A root ("ك ت ب") and its words, most common first. */
  families: Record<string, string[]>;
  /** A word, or a form of one (كتب, plural of كتاب), and its root. */
  roots: Record<string, string>;
  /** Each root's plainest word, for "as in كَتَبَ to write": its verb spelt with the root's letters alone where it has one. */
  basics: Record<string, string>;
}

export interface CharactersData {
  format: 1;
  kind: 'characters';
  language: string;
  /** A word with its short meaning and readings, and for Chinese its script. */
  words: Record<string, WordFacts>;
  /** A character and the words written with it, most used first. */
  characters: Record<string, string[]>;
  /** A character's meaning, only where it fits the words of its family (a wrong one is worse than none). */
  meanings: Record<string, string>;
}

export type FamilyData = RootsData | SyllablesData | LettersData | CharactersData;

/** The languages that have a family file. */
export const FAMILY_LANGUAGES: readonly string[] = ['ar', 'es', 'ko', 'nb', 'da', 'de', 'en', 'fi', 'fr', 'hi', 'it', 'ja', 'nl', 'pl', 'pt', 'ru', 'sv', 'tr', 'zh'];

/** A word of a family, with what the file says about it. */
export interface Relative extends WordFacts {
  word: string;
}

/** A word's family, ready to draw: the word in the middle, its relatives around it. */
export interface Family {
  kind: 'roots' | 'syllables' | 'letters' | 'characters';
  /** The word the tree is drawn around. */
  centre: Relative;
  /** Every other word of the family, in the file's order (most common first). */
  relatives: Relative[];
  /**
   * The part the family shares, shown in bold where a word has it: a stem ("hac"), a syllable ("학"), or an Arabic
   * root's letters ("ك ت ب", in bold wherever they stand in the word); null when unsure.
   */
  shared: string | null;
  /** What the shared part is: the root word and its etymology, or the Hanja with its reading and meaning. */
  about: { root?: string; etymology?: string; hanja?: string; meaning?: string };
  /** The family's key: a root word, a syllable with its Hanja ("학學"), an Arabic root ("ك ت ب"), or a character ("学"). */
  key: string;
}

/** The fetched files, by language: a promise, so that two entries opening at once fetch once. */
const loaded = new Map<string, Promise<FamilyData | null>>();

/** The folder of the family files, ending in "/". */
function base(): string {
  const root = typeof import.meta.env?.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/';
  return new URL(`${root}families/`, typeof location === 'undefined' ? 'http://localhost/' : location.href).href;
}

/** Whether the language has a family file. */
export function hasFamilies(language: string): boolean {
  return FAMILY_LANGUAGES.includes(primaryLanguage(language));
}

/** The language's family file, or null when it has none or it cannot be fetched (offline before it was ever fetched). */
export function loadFamilies(language: string, fetchFile: (url: string) => Promise<Response> = (url) => fetch(url)): Promise<FamilyData | null> {
  if (!hasFamilies(language)) return Promise.resolve(null);
  const code = primaryLanguage(language);
  let data = loaded.get(code);
  if (!data) {
    data = fetchFile(`${base()}${code}.json.gz`)
      .then(async (response) => {
        if (!response.ok) return null;
        const text = await gunzipText(new Uint8Array(await response.arrayBuffer()));
        // Read when the browser is idle: a place opening (Vocabulary, the word page) comes in first.
        await whenIdle();
        return parseFamiliesInSlices(text);
      })
      .catch(() => null);
    // A failed fetch is tried again by the next entry.
    void data.then((result) => result === null && loaded.delete(code));
    loaded.set(code, data);
  }
  return data;
}

/**
 * A family file's data. Its tables are read as maps with no inherited keys: a plain object would answer the Spanish
 * word "constructor" (or "toString", "valueOf") with JavaScript's own function, and the Family tab broke on it.
 * Only the tables are looked up by a word: the file itself, its tables, and the tables inside those (Korean's native
 * words) and their entries. Parsed without a reviver, which called a function for every value: 270 ms for the
 * Spanish file on a laptop, against 80 ms now, while Vocabulary was coming in (laptop feel check, 9 Dec).
 */
export function parseFamilies(text: string): FamilyData {
  const data = JSON.parse(text) as unknown;
  withoutInheritedKeys(data, 2);
  return data as FamilyData;
}

/**
 * parseFamilies, with the browser let in between the parse and the tables, and every few thousand entries of them: in
 * one go, the Spanish file held the page for 110 ms on a laptop (440 ms at the speed budget's 4x slower), and the word
 * panel's Next word, while the file came in, went over its budget (16 Dec 2026).
 */
export async function parseFamiliesInSlices(text: string, pieceChars = PIECE_CHARS): Promise<FamilyData> {
  // Table by table: the whole Spanish file in one JSON.parse was the longest task left (80 ms on a laptop), its words
  // table alone is less than half of it. A large table is read a piece at a time too: the Spanish words table in one
  // parse held the page 0.4 s on a phone 4x slower, as Vocabulary first opened (red-team walk, 22 Dec 2026).
  const data: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const [key, raw] of await topLevelValues(text)) {
    data[key] = raw.length > pieceChars && raw.trimStart().startsWith('{') ? await parseObjectInPieces(raw, pieceChars) : (JSON.parse(raw) as unknown);
    await breathe();
  }
  let done = 0;
  const pending: [unknown, number][] = [[data, 2]];
  while (pending.length > 0) {
    const [value, depth] = pending.pop()!;
    if (value === null || typeof value !== 'object' || Array.isArray(value)) continue;
    Object.setPrototypeOf(value, null);
    if (depth > 0) for (const key in value) pending.push([(value as Record<string, unknown>)[key], depth - 1]);
    if (++done % SLICE_ENTRIES === 0) await breathe();
  }
  return data as unknown as FamilyData;
}

/** The most characters of a table read in one JSON.parse (about 10 ms on a laptop). */
const PIECE_CHARS = 200_000;

/**
 * A JSON object's text read a few entries at a time, each piece about `pieceChars` long, with breaths between: the
 * same entries, in the same order, as one JSON.parse. The object has no inherited keys, so a key "__proto__" is an
 * entry like any other.
 */
async function parseObjectInPieces(raw: string, pieceChars: number): Promise<Record<string, unknown>> {
  const object = Object.create(null) as Record<string, unknown>;
  let piece: string[] = [];
  let length = 0;
  const readPiece = async (): Promise<void> => {
    Object.assign(object, JSON.parse(`{${piece.join(',')}}`) as Record<string, unknown>);
    piece = [];
    length = 0;
    await breathe();
  };
  for (const [key, value] of await topLevelValues(raw)) {
    const entry = `${JSON.stringify(key)}:${value}`;
    piece.push(entry);
    length += entry.length;
    if (length >= pieceChars) await readPiece();
  }
  if (piece.length > 0) await readPiece();
  return object;
}

/** How many characters are scanned between two breaths (topLevelValues). */
const SLICE_CHARS = 400_000;

/**
 * The keys of a JSON object and the text of each one's value, in order, found by walking the text once (with breaths
 * between slices of it) and keeping track of nesting and strings. The file is HiLight's own, written by JSON.stringify.
 */
async function topLevelValues(text: string): Promise<[string, string][]> {
  const values: [string, string][] = [];
  let depth = 0;
  let inString = false;
  let key: string | null = null;
  let keyStart = -1;
  let valueStart = -1;
  for (let at = 0; at < text.length; at++) {
    if (at % SLICE_CHARS === 0 && at > 0) await breathe();
    const code = text.charCodeAt(at);
    if (inString) {
      if (code === 92) at++; // a backslash: the next character is part of the string
      else if (code === 34) {
        inString = false;
        if (depth === 1 && valueStart === -1) key = JSON.parse(text.slice(keyStart, at + 1)) as string;
      }
      continue;
    }
    if (code === 34) {
      inString = true;
      if (depth === 1 && valueStart === -1) keyStart = at;
    } else if (code === 58 && depth === 1 && valueStart === -1) valueStart = at + 1; // :
    else if (code === 123 || code === 91) depth++; // { [
    else if (code === 125 || code === 93 || (code === 44 && depth === 1)) {
      // } ] or a comma between the object's entries
      if (code !== 44) depth--;
      if (depth <= 1 && valueStart !== -1 && (code === 44 || depth === 0)) {
        values.push([key!, text.slice(valueStart, at)]);
        valueStart = -1;
        key = null;
      }
    }
  }
  return values;
}

/** How many entries are freed of inherited keys between two breaths (about 15 ms of work on a laptop). */
const SLICE_ENTRIES = 5000;

/** Let the browser draw and answer the reader before going on. */
/** A turn for the page between two pieces, after the frames that answer a press of the reader's (reader-pause.ts). */
const breathe = async (): Promise<void> => {
  await makeWayForPresses();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

/** Take away `value`'s inherited keys if it is an object (not an array), and those of the objects in it, `depth` levels down. */
function withoutInheritedKeys(value: unknown, depth: number): void {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return;
  Object.setPrototypeOf(value, null);
  if (depth === 0) return;
  for (const key in value) withoutInheritedKeys((value as Record<string, unknown>)[key], depth - 1);
}

/** Once the browser is idle, or a second has passed. */
function whenIdle(): Promise<void> {
  return new Promise((resolve) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => resolve(), { timeout: 1000 }) : resolve()));
}

/** Forget the fetched files (tests). */
export function forgetFamilies(): void {
  loaded.clear();
}

/**
 * The word's family, or null when it has none. For Korean, `syllable` picks
 * which of the word's syllables the family shares ("생生"); the first one with
 * a family when absent.
 */
export function familyOf(data: FamilyData, word: string, syllable?: string): Family | null {
  if (data.kind === 'letters') return lettersFamily(data, word);
  if (data.kind === 'characters') return characterFamily(data, word, syllable);
  if (data.kind === 'roots') return syllable && isAffix(syllable) ? affixFamily(data, word, syllable) : rootFamily(data, word);
  return syllableFamily(data, word, syllable);
}

/** Whether a part is a prefix ("u-") or an ending ("-løs"), as the file writes them. */
export const isAffix = (part: string): boolean => /^-[^-]|[^-]-$/u.test(part);

/** Per file: each prefix and ending, with the words the file builds with it, in the file's order. */
const affixIndex = new WeakMap<RootsData, Map<string, string[]>>();

function wordsWithAffix(data: RootsData, affix: string): string[] {
  let index = affixIndex.get(data);
  if (!index) {
    index = new Map();
    for (const [word, facts] of Object.entries(data.words)) {
      for (const part of facts.p ?? []) {
        if (!isAffix(part)) continue;
        const words = index.get(part);
        if (words) words.push(word);
        else index.set(part, [word]);
      }
    }
    affixIndex.set(data, index);
  }
  return index.get(affix) ?? [];
}

/**
 * The words built with a prefix or an ending (Norwegian -løs: håpløs, lydløs, arbeidsløs), a family of its own: the
 * Family tab offered "-løs, without" greyed out under lydløst, though the file has 57 words made with it (Ane, 11 Dec
 * 2026). Null when no other word has it.
 */
function affixFamily(data: RootsData, asked: string, affix: string): Family | null {
  const word = spellingIn(data, asked);
  const members = wordsWithAffix(data, affix).filter((w) => w !== word);
  if (members.length === 0) return null;
  return {
    kind: 'roots',
    key: affix,
    centre: relative(data, word),
    relatives: members.map((w) => relative(data, w)),
    shared: affix.replace(/^-|-$/gu, ''),
    about: { root: affix },
  };
}

/**
 * A Chinese or Japanese word's family (WF6): the words written with one of its characters, `character` or else the
 * first of its characters that has a family. A Chinese family shows the words in the script the reader saves words
 * in (学校, or 學校 as written in Taiwan).
 */
function characterFamily(data: CharactersData, word: string, character?: string): Family | null {
  for (const key of character ? [character] : charactersOf(data, word)) {
    const members = characterRelatives(data, key, word);
    if (members.length === 0) continue;
    return {
      kind: 'characters',
      key,
      centre: relative(data, word),
      relatives: members.map((w) => relative(data, w)),
      shared: key,
      about: { hanja: key, meaning: data.meanings[key] },
    };
  }
  return null;
}

/** The words written with `character`, other than `word`, in the reader's script. */
function characterRelatives(data: CharactersData, character: string, word: string): string[] {
  const hidden = chineseScript() === 'traditional' ? 's' : 't';
  return (data.characters[character] ?? []).filter((other) => other !== word && data.words[other]?.x !== hidden);
}

/** The characters of a Chinese or Japanese word (学校: 学, 校), each once, in order; kana left out. */
export function hanCharacters(word: string): string[] {
  return [...new Set([...word].filter((char) => /\p{Script=Han}/u.test(char)))];
}

/** A character of a word as the file knows it: its reading in that word, its meaning where one fits its family. */
export interface CharacterFacts {
  character: string;
  reading?: string;
  meaning?: string;
  /** Whether the file has the character: its meaning, when absent, was left out on purpose (it did not fit). */
  known: boolean;
}

/**
 * A reading from a Chinese or Japanese family file as the reader sees readings: Chinese pinyin in Zhuyin for a reader
 * who chose Zhuyin (Settings), Japanese kana as they are. `syllables` are one character's reading each.
 */
export function shownReading(data: CharactersData, syllables: readonly string[]): string {
  return data.language === 'zh' ? syllablesText(syllables) : syllables.join('');
}

/** A word's whole reading as the reader sees readings, or undefined where the file has none. */
export function wordReading(data: CharactersData, word: string): string | undefined {
  const facts = data.words[word];
  if (facts?.c && data.language === 'zh') return shownReading(data, facts.c);
  return facts?.r;
}

/** Each Han character of a Chinese or Japanese word, in order, with what the family file says about it. */
export function characterFacts(data: CharactersData, word: string): CharacterFacts[] {
  const readings = (data.words[word]?.c ?? []).map((syllable) => (syllable ? shownReading(data, [syllable]) : ''));
  return [...word].flatMap((character, i) =>
    /\p{Script=Han}/u.test(character)
      ? [{ character, reading: readings[i] || undefined, meaning: data.meanings[character], known: data.characters[character] !== undefined }]
      : [],
  );
}

/** The characters of a word that have a family beyond the word itself. */
function charactersOf(data: CharactersData, word: string): string[] {
  return hanCharacters(word).filter((char) => characterRelatives(data, char, word).length > 0);
}

/**
 * An Arabic word's family: the words of its root. The root is the one the word's Wiktionary page names, as the low
 * word panel shows it ("· ك ت ب"), where the reader's device has it (`pageRoot`); else the file's. `forms` are the
 * word's other forms to try, most likely first (الكتاب: كتاب), as the dictionary tries them.
 */
export function lettersFamily(data: LettersData, word: string, pageRoot: string | null = null, forms: readonly string[] = []): Family | null {
  const tried = [word, ...forms];
  const root = pageRoot && data.families[pageRoot] ? pageRoot : tried.map((form) => data.roots[form]).find((found) => found && data.families[found]);
  if (!root) return null;
  // The centre is the word as the reader has it; its dictionary form, where the root has it, gives the meaning and vowels.
  const lemma = tried.find((form) => data.words[form] && data.families[root]!.includes(form));
  const members = data.families[root]!.filter((w) => w !== word && w !== lemma);
  if (members.length === 0) return null;
  return {
    kind: 'letters',
    key: root,
    // A form (الكتاب) keeps its own spelling; it takes its dictionary form's meaning, not its vowels.
    centre: lemma === word ? relative(data, word) : { word, g: lemma ? data.words[lemma]?.g : undefined },
    relatives: members.map((w) => relative(data, w)),
    shared: root,
    about: { root: data.basics[root] },
  };
}

function relative(data: FamilyData, word: string): Relative {
  return { word, ...data.words[word] };
}

/**
 * How the file writes the word: as asked, else with a capital first letter. The app keys words in lower case, but
 * Wiktionary writes German nouns with their capital (Haus), and those are the keys of the German file (WF1).
 */
function spellingIn(data: RootsData, word: string): string {
  if (data.words[word] || data.families[word] || data.roots[word]) return word;
  const capital = word.charAt(0).toUpperCase() + word.slice(1);
  return data.words[capital] || data.families[capital] || data.roots[capital] ? capital : word;
}

function rootFamily(data: RootsData, asked: string): Family | null {
  const word = spellingIn(data, asked);
  const root = data.families[word] ? word : data.roots[word];
  if (!root) return null;
  const members = [root, ...(data.families[root] ?? [])].filter((w) => w !== word);
  if (members.length === 0) return null;
  return {
    kind: 'roots',
    key: root,
    centre: relative(data, word),
    relatives: members.map((w) => relative(data, w)),
    shared: data.stems[root] ?? null,
    about: { root, etymology: data.words[root]?.e },
  };
}

function syllableFamily(data: SyllablesData, word: string, syllable?: string): Family | null {
  if (!syllable && !data.words[word]?.h) {
    const native = nativeFamily(data, word);
    if (native) return native;
  }
  const keys = syllable ? [syllable] : syllablesOf(data, word);
  for (const key of keys) {
    const members = (data.syllables[key] ?? []).filter((w) => w !== word);
    if (members.length === 0) continue;
    const [sound = '', char = ''] = [...key];
    const [, meaning] = data.hanja[char] ?? [];
    return {
      kind: 'syllables',
      key,
      centre: relative(data, word),
      relatives: members.map((w) => relative(data, w)),
      shared: sound,
      about: { hanja: char, meaning },
    };
  }
  return null;
}

/** A native Korean word's family: the words built from it, or from the word it is built from (먹구름: 구름). */
function nativeFamily(data: SyllablesData, word: string): Family | null {
  const native = data.native;
  if (!native) return null;
  const root = native.families[word] ? word : native.roots[word];
  if (!root) return null;
  const members = [root, ...(native.families[root] ?? [])].filter((w) => w !== word);
  if (members.length === 0) return null;
  return {
    kind: 'roots',
    key: root,
    centre: relative(data, word),
    relatives: members.map((w) => relative(data, w)),
    shared: root,
    about: { root },
  };
}

/** The syllable keys of a Korean word ("학교" written 學校: "학學", "교校"), of those with a family; a Chinese or Japanese word's characters. */
export function syllablesOf(data: FamilyData, word: string): string[] {
  if (data.kind === 'characters') return charactersOf(data, word);
  if (data.kind !== 'syllables') return [];
  const hanja = koreanHanja(data, word);
  if (!hanja) return [];
  const sounds = [...word];
  return [...hanja].map((char, i) => `${sounds[i] ?? ''}${char}`).filter((key) => HAN_CHARACTER.test([...key][1] ?? '') && data.syllables[key] !== undefined);
}

const HAN_CHARACTER = /^\p{Script=Han}$/u;

/** Verb and adjective endings that turn a Sino-Korean noun into a verb: 정직 → 정직하다, 시작 → 시작되다. */
const VERB_ENDINGS = ['하다', '되다', '시키다', '스럽다'];

/**
 * A Korean word as written with Hanja, syllable by syllable, the Hangul left where a syllable has none: 기초 "基礎",
 * 정직하다 "正直하다". The file's own spelling, else one made from a Sino-Korean noun it is built on:
 * - with 적 (的) "-ic, -al": 기초적 "basic" is 基礎的, 과학적 "scientific" 科學的. The Learners' Dictionary writes about
 *   1,300 such words so, and books make many more (Ane, 14 Dec 2026: 기초적 had no family);
 * - with a verb ending: 정직하다 is 正直하다.
 */
export function koreanHanja(data: SyllablesData, word: string): string | undefined {
  const own = data.words[word]?.h;
  if (own) return own;
  if (word.endsWith('적') && data.syllables['적的']) {
    const stem = data.words[word.slice(0, -1)]?.h;
    if (stem && /^\p{Script=Han}+$/u.test(stem)) return `${stem}的`;
  }
  for (const ending of VERB_ENDINGS) {
    if (!word.endsWith(ending)) continue;
    const stem = data.words[word.slice(0, -ending.length)]?.h;
    if (stem) return `${stem}${ending}`;
  }
  return undefined;
}

/**
 * A Korean syllable key's reading, character and meaning: "학學" → { sound: "학", hanja: "學", meaning: "to learn, to
 * study" }. A Chinese or Japanese key is the character itself, as its sound and its character.
 */
export function syllableFacts(data: FamilyData, key: string): { sound: string; hanja: string; meaning: string | undefined } {
  if (data.kind === 'characters') return { sound: key, hanja: key, meaning: data.meanings[key] };
  const [sound = '', hanja = ''] = [...key];
  return { sound, hanja, meaning: data.kind === 'syllables' ? data.hanja[hanja]?.[1] : undefined };
}

/**
 * The word cut where the shared part is, to set that part in bold: [before,
 * shared, after], or null when the word does not hold it.
 */
export function splitShared(word: string, shared: string | null): [string, string, string] | null {
  if (!shared) return null;
  const at = word.indexOf(shared);
  return at < 0 ? null : [word.slice(0, at), shared, word.slice(at + shared.length)];
}
