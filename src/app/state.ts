/**
 * What the interface shows, as signals. Components read these; the
 * operations that change several of them at once are in actions.ts.
 */
import { formatCount } from './format';
import { computed, effect, signal, untracked } from '@preact/signals';
import type { TextLengthStore } from '../reader/text-lengths';
import { languageOfScript } from '../text/script';
import { languageOfWords } from '../text/language-of-words';
import type { Encounter } from './encounters';
import type { JapaneseWordData } from '../text/analysers/index';
import { RETRY_SAVING_MS, onSavingRecovered, onStorageProblem, readStored, storageFull, unsavedThings, writeStored, type SavedThing, type StorageProblem } from '../storage';
import { LEVELS_KEY, MARK_UNKNOWN_KEY, levelRank, migrateUnderlineSwitch, parseLevels, unknownIsMarked, type LevelConfig } from '../levels/config';
import type { Book, DictionaryEntry, Level, LookupResult } from '../types';
import type { SavedPhrase } from '../phrases/db';
import { setLevelOrder, vocabulary } from '../vocab/vocabulary';
import { requestSettingsPlace, type SettingsPlace } from './settings-book';
import { textSheetOpen } from './light-surfaces';
import { undoneMessage } from './message-words';
import { primaryLanguage } from '../text/word-key';
import { afterFrame } from '../browser-turns';

export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ko', name: 'Korean' },
  { code: 'ja', name: 'Japanese' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ar', name: 'Arabic' },
  { code: 'ru', name: 'Russian' },
  { code: 'hi', name: 'Hindi' },
  { code: 'th', name: 'Thai' },
  { code: 'vi', name: 'Vietnamese' },
  { code: 'tr', name: 'Turkish' },
  { code: 'pl', name: 'Polish' },
  { code: 'nl', name: 'Dutch' },
  { code: 'sv', name: 'Swedish' },
  { code: 'nb', name: 'Norwegian' },
  { code: 'da', name: 'Danish' },
  { code: 'fi', name: 'Finnish' },
] as const;

/** A short neutral sentence per language for the font preview in Settings. */
const SAMPLE_SENTENCES: Record<string, string> = {
  en: 'The quick brown fox jumps over the lazy dog.',
  es: 'El veloz zorro marrón salta sobre el perro perezoso.',
  fr: 'Le renard brun rapide saute par-dessus le chien paresseux.',
  de: 'Der schnelle braune Fuchs springt über den faulen Hund.',
  it: 'La rapida volpe marrone salta sopra il cane pigro.',
  pt: 'A rápida raposa marrom salta sobre o cão preguiçoso.',
  ko: '빠른 갈색 여우가 게으른 개를 뛰어넘습니다.',
  ja: '素早い茶色の狐がのろまな犬を飛び越える。',
  zh: '敏捷的棕色狐狸跳过了懒惰的狗。',
  ar: 'الثعلب البني السريع يقفز فوق الكلب الكسول.',
  ru: 'Быстрая коричневая лиса перепрыгивает через ленивую собаку.',
  hi: 'तेज़ भूरी लोमड़ी आलसी कुत्ते के ऊपर से कूदती है।',
  th: 'สุนัขจิ้งจอกสีน้ำตาลกระโดดข้ามสุนัขขี้เกียจ',
  vi: 'Con cáo nâu nhanh nhẹn nhảy qua con chó lười.',
  tr: 'Hızlı kahverengi tilki tembel köpeğin üzerinden atlar.',
  pl: 'Szybki brązowy lis przeskakuje nad leniwym psem.',
  nl: 'De snelle bruine vos springt over de luie hond.',
  sv: 'Den snabba bruna räven hoppar över den lata hunden.',
  nb: 'Den raske brune reven hopper over den late hunden.',
  da: 'Den hurtige brune ræv springer over den dovne hund.',
  fi: 'Nopea ruskea kettu hyppää laiskan koiran yli.',
};

/** The font preview's sentence in a language (English when the language has none), with the text direction to set. */
export function fontSample(code: string): { text: string; lang: string; dir: 'ltr' | 'rtl' } {
  const text = SAMPLE_SENTENCES[code];
  if (text === undefined) return { text: SAMPLE_SENTENCES.en!, lang: 'en', dir: 'ltr' };
  return { text, lang: code, dir: code === 'ar' ? 'rtl' : 'ltr' };
}

/** Two words of the font preview's sentence (fox, dog) per language: the start page shows them as a new word and a word being learned (R16 T1). */
const SAMPLE_WORDS: Record<string, readonly [string, string]> = {
  en: ['fox', 'dog'],
  es: ['zorro', 'perro'],
  fr: ['renard', 'chien'],
  de: ['Fuchs', 'Hund'],
  it: ['volpe', 'cane'],
  pt: ['raposa', 'cão'],
  ko: ['여우', '개'],
  ja: ['狐', '犬'],
  zh: ['狐狸', '狗'],
  ar: ['الثعلب', 'الكلب'],
  ru: ['лиса', 'собака'],
  hi: ['लोमड़ी', 'कुत्ता'],
  th: ['สุนัขจิ้งจอก', 'สุนัข'],
  vi: ['cáo', 'chó'],
  tr: ['tilki', 'köpek'],
  pl: ['lis', 'pies'],
  nl: ['vos', 'hond'],
  sv: ['räv', 'hund'],
  nb: ['rev', 'hund'],
  da: ['ræv', 'hund'],
  fi: ['kettu', 'koira'],
};

/** A new word and a word being learned in the language (English words when the language has none), with its tag and direction. */
export function sampleWords(code: string): { words: readonly [string, string]; lang: string; dir: 'ltr' | 'rtl' } {
  const words = SAMPLE_WORDS[code];
  if (words === undefined) return { words: SAMPLE_WORDS.en!, lang: 'en', dir: 'ltr' };
  return { words, lang: code, dir: code === 'ar' ? 'rtl' : 'ltr' };
}

/** How fox and dog are written inside the font preview's sentence where it uses another form of the word. */
const SAMPLE_FORMS_IN_SENTENCE: Record<string, readonly [string, string]> = {
  ru: ['лиса', 'собаку'],
  hi: ['लोमड़ी', 'कुत्ते'],
  tr: ['tilki', 'köpeğin'],
  pl: ['lis', 'psem'],
  sv: ['räven', 'hunden'],
  nb: ['reven', 'hunden'],
  fi: ['kettu', 'koiran'],
};

/** The font preview's sentence cut around its fox and its dog, for the start page's small drawn page (story GS1). */
export interface SamplePage {
  before: string;
  fox: string;
  between: string;
  dog: string;
  after: string;
  lang: string;
  dir: 'ltr' | 'rtl';
}

/** The sentence of fontSample cut at its two sample words, the fox first; null when either is not found in it. */
export function samplePage(code: string): SamplePage | null {
  const { text, lang, dir } = fontSample(code);
  const [fox, dog] = SAMPLE_FORMS_IN_SENTENCE[lang] ?? sampleWords(lang).words;
  const foxAt = text.indexOf(fox);
  const dogAt = foxAt < 0 ? -1 : text.indexOf(dog, foxAt + fox.length);
  if (foxAt < 0 || dogAt < 0) return null;
  return {
    before: text.slice(0, foxAt),
    fox,
    between: text.slice(foxAt + fox.length, dogAt),
    dog,
    after: text.slice(dogAt + dog.length),
    lang,
    dir,
  };
}

/** Codes books use for a language that LANGUAGES lists under another code. */
const LANGUAGE_ALIASES: Record<string, string> = { no: 'nb', nn: 'nb' };

/** The LANGUAGES code for a book's language subtag, or null when the list has no entry for it. */
export function appLanguage(code: string | null): string | null {
  const mapped = code === null ? null : (LANGUAGE_ALIASES[code] ?? code);
  return LANGUAGES.some((l) => l.code === mapped) ? mapped : null;
}

/**
 * A first guess at the language a new reader is learning, from the browser's
 * languages (navigator.languages): the first one listed after the reader's own
 * (the first), as a browser lists the languages its user reads. With no other
 * listed, the reader's own is the one they read already, not the one they learn:
 * the guess is then English, the language learned most, or Spanish for a reader
 * whose own is English (an English-only browser was guessed as learning English,
 * first-session break test, 17 Dec). Only languages in LANGUAGES are chosen; the
 * reader changes the guess under "I am learning".
 */
export function guessLearningLanguage(browserLanguages: readonly string[]): string {
  const codes = [...new Set(browserLanguages.map((tag) => primaryLanguage(tag)))].map(appLanguage);
  const [own, ...others] = codes;
  return others.find((code) => code !== null && code !== own) ?? (own === 'en' ? 'es' : 'en');
}

/** A language's name from LANGUAGES, or the code itself. */
export function languageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code;
}

/** Where chooseBookLanguage() took a book's language from. */
export type LanguageSource = 'remembered' | 'script' | 'words' | 'tag' | 'current';

/**
 * The language to read a book in: the reader's remembered choice; else the
 * language the text's script points to, when the tag names another language or
 * none the app knows; else, in the Latin alphabet, the language the text's
 * common words clearly point to when the tag names another; else the tag;
 * else the current language.
 */
export function chooseBookLanguage(input: {
  remembered: string | null;
  tag: string | null;
  sample: string;
  current: string;
}): { language: string; source: LanguageSource } {
  const remembered = appLanguage(input.remembered);
  if (remembered) return { language: remembered, source: 'remembered' };
  const tagged = appLanguage(input.tag);
  const written = languageOfScript(input.sample);
  if (written && written !== tagged) return { language: written, source: 'script' };
  // In the Latin alphabet, the text's common words (story O2): a label that is plainly wrong gives way to them.
  const worded = written ? null : appLanguage(languageOfWords(input.sample));
  if (worded && worded !== tagged) return { language: worded, source: 'words' };
  if (tagged) return { language: tagged, source: 'tag' };
  return { language: input.current, source: 'current' };
}

export const FONT_SIZE = { min: 12, max: 32, default: 18 };
/**
 * The book's size as the reader chose it. Stored once it differs from the
 * default (or was stored before), so that a reader who never chose follows a
 * new default. Earlier versions wrote their size under hilight-font-size at
 * every start, their default of 16 included: a 16 there says nothing and
 * gives way to the default, any other size there was chosen and is kept.
 */
export const FONT_SIZE_KEY = 'hilight-text-size';
const OLD_FONT_SIZE_KEY = 'hilight-font-size';
const OLD_FONT_SIZE_DEFAULT = 16;

function storedNumber(key: string, fallback: number, min: number, max: number): number {
  const value = Number.parseFloat(readStored(key) ?? '');
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function storedFontSize(): number {
  const { min, max, default: fallback } = FONT_SIZE;
  if (readStored(FONT_SIZE_KEY) !== null) return storedNumber(FONT_SIZE_KEY, fallback, min, max);
  const old = storedNumber(OLD_FONT_SIZE_KEY, fallback, min, max);
  return old === OLD_FONT_SIZE_DEFAULT ? fallback : old;
}

/** The reader's line spacing: a factor on each script's line height (see book-theme.css). */
export const LINE_SPACINGS = { tight: 0.9, normal: 1, loose: 1.15 } as const;
export type LineSpacing = keyof typeof LINE_SPACINGS;
export const isLineSpacing = (value: unknown): value is LineSpacing => typeof value === 'string' && Object.hasOwn(LINE_SPACINGS, value);
/** 'auto': ragged on phones, justified from 600 px wide, Chinese and Japanese always justified. */
export const JUSTIFY_CHOICES = ['auto', 'on', 'off'] as const;
export type Justify = (typeof JUSTIFY_CHOICES)[number];
export const isJustify = (value: unknown): value is Justify => JUSTIFY_CHOICES.includes(value as Justify);

// ─── Settings, kept in localStorage ──────────────────────────────────

const LEARNING_ASKED_KEY = 'hilight-learning-asked';

/** The language of the open book; vocabulary and lookups are per language. Change it with changeLanguage(). A new reader's is guessed. */
export const language = signal(readStored('hilight-lang') ?? guessLearningLanguage(browserLanguages()));
/**
 * The language the reader is learning: "I am learning" on the start page. Kept apart from the open book's language,
 * so that opening a book in another language does not change it (R16 T6, R17 F4). Set only with no book open
 * (changeLanguage); the start page goes back to it when the book is closed.
 */
export const learningLanguage = signal(readStored('hilight-learning') ?? language.peek());

/**
 * The language a book is read as when it doesn't say its language and its
 * script doesn't tell: the reader's choice under Fix, or (null) the language in use.
 */
export const DEFAULT_BOOK_LANGUAGE_KEY = 'hilight-default-lang';
export const defaultBookLanguage = signal<string | null>(readStored(DEFAULT_BOOK_LANGUAGE_KEY));

/**
 * Whether the reader has told the start screen which language they are
 * learning, or opened a book, which tells it too. A reader of a version
 * before the question who has opened a book (a place is kept for it) is not asked.
 */
export const learningAsked = signal(readStored(LEARNING_ASKED_KEY) !== null || readStored('hilight-book-positions') !== null); // BOOK_POSITIONS_KEY, below

/** When the reader last picked the language they are learning on the start page (ms), or 0 when never. */
const LEARNING_CHOSEN_KEY = 'hilight-learning-chosen';
export const learningChosenAt = signal(Number(readStored(LEARNING_CHOSEN_KEY)) || 0);

/** The reader picked the language under "I am learning": it stays until they read a book again (R22 hana-3). */
export function chooseLearningLanguage(at = Date.now()): void {
  learningChosenAt.value = at;
  writeStored(LEARNING_CHOSEN_KEY, String(at));
}

export function markLearningAsked(): void {
  learningAsked.value = true;
  writeStored(LEARNING_ASKED_KEY, 'yes');
}

function browserLanguages(): readonly string[] {
  try {
    return navigator.languages?.length ? navigator.languages : [navigator.language];
  } catch {
    return [];
  }
}
export const fontSize = signal(storedFontSize());
const storedSpacing = readStored('hilight-line-spacing');
export const lineSpacing = signal<LineSpacing>(isLineSpacing(storedSpacing) ? storedSpacing : 'normal');
const storedJustify = readStored('hilight-justify');
export const justify = signal<Justify>(isJustify(storedJustify) ? storedJustify : 'auto');
/** The reader's word levels (see levels/config.ts): one configuration for every language; a value that is not one gives the default. */
export const levels = signal<LevelConfig>(storedLevels());
/**
 * Whether unknown words have a mark: false when the Unknown level is "No mark". This was a switch of its own
 * ("Underline unknown words"); its stored value is still read once at load (see storedLevels) and still written
 * (below), so an older version of the app shows the same.
 */
export const markUnknown = computed(() => unknownIsMarked(levels.value));
// When the forms of one word had different levels, the one further along in the reader's order is kept (vocabulary.ts).
setLevelOrder((level) => levelRank(levels.peek(), level));
/** Whether the definition shows the sentence in which the word was last looked up. */
export const showLastSeen = signal(readStored('hilight-last-seen') !== 'off');
/** Story R7: a Learning word's panel opens on Recall, its definition covered until Show. On unless switched off. */
/**
 * Cover the definition of Learning words (the Test tab) is off unless the reader turns it on (Ane, 8 Dec: most readers
 * found it in the way while reading). A new key, so that the 'on' every device stored while it was the default is not
 * read as a choice; a backup made before then still brings back what it holds.
 */
export const COVER_LEARNING_KEY = 'hilight-test-learning-words';
export const coverLearning = signal(readStored(COVER_LEARNING_KEY) === 'on');
/** Share of the width the book gets while the reference pane is open. */
export const referenceSplit = signal(storedNumber('hilight-ref-split', 0.5, 0.25, 0.75));
/**
 * Where the reader's Chinese is from: 'tw' saves and lists Chinese words in
 * Traditional characters, as written in Taiwan; 'cn' in Simplified, as on the
 * mainland (see text/chinese-script.ts, set from this in analysers.ts). Until the
 * reader chooses, the script of the first Chinese book they open (F-042), else Taiwan.
 */
export const CHINESE_VARIANT_KEY = 'hilight-chinese-variant';
export const CHINESE_READING_KEY = 'hilight-chinese-reading';
export const chineseVariant = signal<'tw' | 'cn'>(readStored(CHINESE_VARIANT_KEY) === 'cn' ? 'cn' : 'tw');
const storedReading = readStored(CHINESE_READING_KEY);
/** How Chinese readings are written: pinyin, Zhuyin, or both (see text/chinese-script.ts). Pinyin unless the reader chose. */
export const chineseReadingStyle = signal<'pinyin' | 'zhuyin' | 'both'>(storedReading === 'zhuyin' || storedReading === 'both' ? storedReading : 'pinyin');

/**
 * Whether the reader reads hanja, the Chinese characters behind many Korean words (word parts round, story WP2): the
 * low line shows a word's hanja, 후회(後悔), only to a reader who said yes, on the Before you start page of a Korean
 * book or in Settings. null until they say: shown to no one who has not said yes.
 */
export const SHOW_HANJA_KEY = 'hilight-show-hanja';

/** Whether the low word panel and Practice show a word's parts (word parts round, WP1 and WP5). On unless switched off. */
export const WORD_PARTS_KEY = 'hilight-word-parts';
export const showsWordParts = signal(readStored(WORD_PARTS_KEY) !== 'off');
const storedHanja = readStored(SHOW_HANJA_KEY);
export const showsHanja = signal<boolean | null>(storedHanja === 'yes' ? true : storedHanja === 'no' ? false : null);

/**
 * Which Japanese language pack the reader picked in Settings: 'ipadic', the
 * smaller (the default, so nothing large downloads without the reader's
 * asking), or 'sudachi', larger and more accurate (see text/analysers/index.ts).
 */
export const JAPANESE_WORD_DATA_KEY = 'hilight-japanese-word-data';
const storedJapaneseWordData = readStored(JAPANESE_WORD_DATA_KEY);
export const japaneseWordData = signal<JapaneseWordData>(storedJapaneseWordData === 'sudachi' ? 'sudachi' : 'ipadic');

/** 'system' follows the device between light and dark (see theme.ts). */
export const THEMES = ['system', 'light', 'sepia', 'dark'] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_KEY = 'hilight-theme';
export const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme);
const storedTheme = readStored(THEME_KEY);
export const theme = signal<Theme>(isTheme(storedTheme) ? storedTheme : 'system');

effect(() => void writeStored('hilight-lang', language.value));
effect(() => void writeStored('hilight-learning', learningLanguage.value));
effect(() => void (defaultBookLanguage.value !== null && writeStored(DEFAULT_BOOK_LANGUAGE_KEY, defaultBookLanguage.value)));
// Kept only once it is a choice (F-042): until the reader chooses, the first Chinese book sets it (chinese-from-book.ts).
effect(() => void ((readStored(CHINESE_VARIANT_KEY) !== null || chineseVariant.value !== 'tw') && writeStored(CHINESE_VARIANT_KEY, chineseVariant.value)));
effect(() => void writeStored(CHINESE_READING_KEY, chineseReadingStyle.value));
effect(() => void (showsHanja.value !== null && writeStored(SHOW_HANJA_KEY, showsHanja.value ? 'yes' : 'no')));
effect(() => void writeStored(JAPANESE_WORD_DATA_KEY, japaneseWordData.value));
effect(() => void writeStored(THEME_KEY, theme.value));
effect(() => {
  const size = fontSize.value;
  if (size !== FONT_SIZE.default || readStored(FONT_SIZE_KEY) !== null) writeStored(FONT_SIZE_KEY, String(size));
});
effect(() => void writeStored('hilight-line-spacing', lineSpacing.value));
effect(() => void writeStored('hilight-justify', justify.value));
effect(() => void writeStored(MARK_UNKNOWN_KEY, markUnknown.value ? 'on' : 'off'));
effect(() => void writeStored('hilight-last-seen', showLastSeen.value ? 'on' : 'off'));
effect(() => void writeStored(WORD_PARTS_KEY, showsWordParts.value ? 'on' : 'off'));
effect(() => void writeStored(COVER_LEARNING_KEY, coverLearning.value ? 'on' : 'off'));
effect(() => void writeStored('hilight-ref-split', referenceSplit.value.toFixed(3)));
effect(() => {
  // Not written while it is the default and nothing was stored: a reader who never changed it follows a new default.
  const value = JSON.stringify(levels.value);
  if (value !== JSON.stringify(parseLevels(null)) || readStored(LEVELS_KEY) !== null) writeStored(LEVELS_KEY, value);
});

function storedLevels(): LevelConfig {
  try {
    return migrateUnderlineSwitch(parseLevels(JSON.parse(readStored(LEVELS_KEY) ?? 'null')), readStored(MARK_UNKNOWN_KEY));
  } catch {
    return migrateUnderlineSwitch(parseLevels(null), readStored(MARK_UNKNOWN_KEY));
  }
}

// ─── The language chosen for each book, kept in localStorage ────────

const BOOK_LANGUAGES_KEY = 'hilight-book-languages';
const BOOK_LANGUAGES_MAX = 200;

interface BookLanguage {
  book: string;
  language: string;
}

/** Identifies a book by title and author; null for a book without a title, which is not remembered. */
export function bookKey(book: Pick<Book, 'title' | 'author'>): string | null {
  const title = book.title.trim();
  return title ? `${title}\n${book.author.trim()}` : null;
}

/** Most recently used first. */
function storedBookLanguages(): BookLanguage[] {
  try {
    const parsed: unknown = JSON.parse(readStored(BOOK_LANGUAGES_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((e): e is BookLanguage => typeof e?.book === 'string' && typeof e?.language === 'string')
      : [];
  } catch {
    return [];
  }
}

/** The language the reader chose for a book, or null. */
export function rememberedLanguage(key: string): string | null {
  return storedBookLanguages().find((e) => e.book === key)?.language ?? null;
}

/** Remember a book's language and mark the book as the most recently used; the oldest beyond 200 are dropped. */
export function rememberBookLanguage(key: string, language: string): void {
  const rest = storedBookLanguages().filter((e) => e.book !== key);
  const entries = [{ book: key, language }, ...rest].slice(0, BOOK_LANGUAGES_MAX);
  writeStored(BOOK_LANGUAGES_KEY, JSON.stringify(entries));
}

// ─── Where each book was left, kept in localStorage ─────────────────

export const BOOK_POSITIONS_KEY = 'hilight-book-positions';
export const BOOK_POSITIONS_MAX = 200;

export interface ReadingPosition {
  sectionIndex: number;
  scrollFraction: number;
  /** The first word on screen, as the characters of the section's text before it (see reader/text-place.ts); restores the place exactly. */
  textOffset?: number;
  /** How far that word's line sat from the top of the page, in lines (reader.ts ReadingPlace.lineShift). */
  lineShift?: number;
}

export interface BookPosition extends ReadingPosition {
  book: string;
  /**
   * The edition the place is in (editions.ts, editionOf): two files of one book with the same title and author keep a
   * place each (R22, graham-1). Absent for places kept before editions were told apart.
   */
  edition?: string;
  /** The text at the place, from its first word on (editions.ts, placeText): it finds the place in another edition. */
  sentence?: string;
  /** The chapter the place is in, as Contents names it. */
  chapter?: string;
}

/** What a place keeps besides where it is: its edition, its text and its chapter. */
export type PlaceAnchor = Pick<BookPosition, 'edition' | 'sentence' | 'chapter'>;

/** A book key, a whole section index of 0 or more and a fraction from 0 to 1 (and, when there is one, a whole text offset of 0 or more). */
export function isBookPosition(value: unknown): value is BookPosition {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.book === 'string' &&
    e.book !== '' &&
    Number.isSafeInteger(e.sectionIndex) &&
    (e.sectionIndex as number) >= 0 &&
    typeof e.scrollFraction === 'number' &&
    e.scrollFraction >= 0 &&
    e.scrollFraction <= 1 &&
    (e.textOffset === undefined || (Number.isSafeInteger(e.textOffset) && (e.textOffset as number) >= 0)) &&
    (e.lineShift === undefined || (typeof e.lineShift === 'number' && Math.abs(e.lineShift) <= 3)) &&
    (e.edition === undefined || typeof e.edition === 'string') &&
    (e.sentence === undefined || typeof e.sentence === 'string') &&
    (e.chapter === undefined || typeof e.chapter === 'string')
  );
}

/** Most recently read first. */
function storedBookPositions(): BookPosition[] {
  try {
    const parsed: unknown = JSON.parse(readStored(BOOK_POSITIONS_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isBookPosition) : [];
  } catch {
    return [];
  }
}

/**
 * Where the reader left a book (see bookKey), or null: in the edition given, or the place kept before editions were
 * told apart when none is given.
 */
export function rememberedPosition(key: string, edition?: string): ReadingPosition | null {
  const entry = storedBookPositions().find((e) => e.book === key && e.edition === edition);
  if (!entry) return null;
  const { sectionIndex, scrollFraction, textOffset, lineShift } = entry;
  if (textOffset === undefined) return { sectionIndex, scrollFraction };
  return lineShift === undefined ? { sectionIndex, scrollFraction, textOffset } : { sectionIndex, scrollFraction, textOffset, lineShift };
}

/** Every place kept for a book's key, in every edition, most recently read first. */
export function positionsOf(key: string): BookPosition[] {
  return storedBookPositions().filter((e) => e.book === key);
}

/**
 * Remember where a book was left, in its edition (anchor.edition; another edition's place stays as it is); the books
 * read longest ago beyond 200 are dropped. A place given without its text keeps the text kept for it, when it is the
 * same place (a look that left the place as it was, R21 graham-7).
 */
export function rememberPosition(key: string, { sectionIndex, scrollFraction, textOffset, lineShift }: ReadingPosition, anchor: PlaceAnchor = {}): void {
  const stored = storedBookPositions();
  const edition = anchor.edition;
  const before = stored.find((e) => e.book === key && e.edition === edition);
  const rest = stored.filter((e) => e !== before);
  // Clamped here, as a stored fraction outside 0 to 1 is dropped when read.
  const entry: BookPosition = { book: key, sectionIndex, scrollFraction: Math.min(1, Math.max(0, scrollFraction)) };
  if (textOffset !== undefined) entry.textOffset = textOffset;
  if (textOffset !== undefined && lineShift !== undefined && lineShift !== 0) entry.lineShift = lineShift;
  if (edition !== undefined) entry.edition = edition;
  const samePlace = before !== undefined && before.sectionIndex === sectionIndex && before.textOffset === textOffset;
  const sentence = anchor.sentence ?? (samePlace ? before.sentence : undefined);
  const chapter = anchor.chapter ?? (samePlace ? before.chapter : undefined);
  if (sentence) entry.sentence = sentence;
  if (chapter) entry.chapter = chapter;
  const entries = [entry, ...rest].slice(0, BOOK_POSITIONS_MAX);
  // Not kept when there is no space: the book opens at its start next time.
  writeStored(BOOK_POSITIONS_KEY, JSON.stringify(entries));
}

// ─── How much text each book's sections hold, kept in localStorage ──

const BOOK_TEXT_LENGTHS_KEY = 'hilight-book-text-lengths';
const BOOK_TEXT_LENGTHS_MAX = 200;

interface BookTextLengths {
  book: string;
  /** Characters of text per spine section; its length guards against another edition under the same key. */
  lengths: number[];
}

/** Most recently opened first. */
function storedTextLengths(): BookTextLengths[] {
  try {
    const parsed: unknown = JSON.parse(readStored(BOOK_TEXT_LENGTHS_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter(
          (e): e is BookTextLengths =>
            typeof e?.book === 'string' && Array.isArray(e?.lengths) && e.lengths.every((n: unknown) => Number.isInteger(n) && (n as number) >= 0),
        )
      : [];
  } catch {
    return [];
  }
}

/** The kept section lengths of the book kept under this key (bookKey), or null; a list for another edition (another section count) is ignored. */
export function textLengthsOf(key: string, sectionCount: number | undefined): number[] | null {
  const entry = storedTextLengths().find((e) => e.book === key);
  return entry && entry.lengths.length === sectionCount ? entry.lengths : null;
}

/** The reader's store for section lengths (see TextLengthStore): per book, up to 200 books. */
export const textLengthStore: TextLengthStore = {
  load(book) {
    const key = bookKey(book);
    return key === null ? null : textLengthsOf(key, book.sectionCount);
  },
  save(book, lengths) {
    const key = bookKey(book);
    if (key === null) return;
    const entries = [{ book: key, lengths }, ...storedTextLengths().filter((e) => e.book !== key)].slice(0, BOOK_TEXT_LENGTHS_MAX);
    // Not kept when there is no space: measured again next time.
    writeStored(BOOK_TEXT_LENGTHS_KEY, JSON.stringify(entries));
  },
};

// ─── What is open ────────────────────────────────────────────────────

/** The side panels exclude each other. */
export const panel = signal<'toc' | 'vocab' | null>(null);

/** Whether the reading screen is shown (a book open, opening, or one that did not open), not the start page: its top is the desk tone (theme.ts). */
export const readingScreen = signal(false);

/**
 * The book shown in the reader, and whether it is shown in vertical text: the reader keeps them in these signals
 * (book-reader.ts), so that the start page, messages and frames can read them without the reader's code (main.tsx).
 */
export const shownBook = signal<Book | null>(null);
export const verticalShown = signal(false);
/** Whether the book shown reads right to left (the reader keeps it here, so that light parts need not import it). */
export const rtlShown = signal(false);
/**
 * A right-to-left book open: on <html> as data-book-dir="rtl", so that on a computer the places' columns open on the
 * left, beside Close, which the bottom bar puts at the left in such a book (rtl-columns.css; product owner, 17 Dec 2026:
 * the usual right-to-left convention). The start page and left-to-right books keep them on the right.
 */
effect(() => {
  if (typeof document === 'undefined') return;
  const rtl = rtlShown.value && shownBook.value !== null;
  if (rtl) document.documentElement.dataset.bookDir = 'rtl';
  else delete document.documentElement.dataset.bookDir;
});
/** 'analyser' is the question whether to download a word analyser, for the language in analyserQuestion. */
export const modal = signal<'settings' | 'help' | 'analyser' | 'practice' | 'diary' | 'sort' | 'copies' | 'before' | null>(null);
export const referenceOpen = signal(false);
/**
 * A practice session is running, or a card is asking for the word itself: on a laptop the book beside Practice shows as
 * plain paper meanwhile, so that the word's highlight on the page doesn't give the answer away (F1).
 */
export const practiceAnswerHidden = signal(false);
/**
 * One step back inside the open dialog place (a Settings page to its contents, a sitting to the Diary), while there is
 * one: Escape and the phone's back take it before closing the place (round E, story CF8).
 */
export const dialogStepBack = signal<(() => void) | null>(null);

export function togglePanel(which: 'toc' | 'vocab'): void {
  panel.value = panel.value === which ? null : which;
}

/** Open the practice dialog (the toolbar's More menu, the vocabulary panel, the L key and the start screen). */
/** The session the practice dialog opens with chosen, when one was asked for: My phrases, from Vocab listing them (FS4). */
export const practiceSource = signal<'phrases' | null>(null);

export function openPractice(source: 'phrases' | null = null): void {
  practiceSource.value = source;
  modal.value = 'practice';
}

/** The round the start page offered (practice-round.ts), started as Practice opens: exactly these words. */
export const practiceRoundWords = signal<readonly string[] | null>(null);

export function openPracticeRound(words: readonly string[]): void {
  practiceSource.value = null;
  practiceRoundWords.value = words;
  modal.value = 'practice';
}

/* One place at a time: a place opened while Contents or Vocabulary is open takes its place, rather than lying over it
   (Ane, 15 Dec: on a laptop, Practice opened from the start page lay over an open Vocabulary). Settings and Help are
   looked at and left, back to what was open (the word list's "Find names in this book" opens Settings; Escape out of
   Help gives Contents back), so they leave it open; so does the analyser's question, a small dialog. */
const LEAVES_THE_PANEL = new Set(['analyser', 'settings', 'help']);
effect(() => {
  const opened = modal.value;
  if (opened !== null && !LEAVES_THE_PANEL.has(opened) && panel.peek() !== null) panel.value = null;
});

/** What Settings goes back to, one step back, when it was opened from inside something else: Escape and the phone's
 * back return to that place and task. Its Close closes, to the book or the page under it (R23 sam-6, margit-12: Close
 * from Settings opened in the Text sheet gave the sheet back, and a second Close was needed to read on). */
export type SettingsReturn = 'help' | 'text-sheet';
const settingsReturn = signal<SettingsReturn | null>(null);

/** Open Settings at `place`; a step back out of it goes back to `returnTo` when given. */
export function openSettingsAt(place: SettingsPlace, returnTo: SettingsReturn | null = null): void {
  settingsReturn.value = returnTo;
  requestSettingsPlace(place);
  modal.value = 'settings';
}

/** What HiLight sends out and keeps, in one place: Settings at the Data page (story DD8). */
export function openDataPage(returnTo: SettingsReturn | null = null): void {
  openSettingsAt({ page: 'privacy' }, returnTo);
}

// Settings closed some other way (another dialog opened over it): the next opening is an ordinary one.
effect(() => {
  if (modal.value !== 'settings') settingsReturn.value = null;
});

/** Close Settings all the way: its Close, a swipe down. What it was opened from stays closed. */
export function closeSettings(): void {
  if (modal.value !== 'settings') return;
  settingsReturn.value = null;
  modal.value = null;
}

/** One step back out of Settings (Escape, the phone's back): to where it was opened from, else closed. */
export function backOutOfSettings(): void {
  // Escape closes it twice over (the shortcut, then the dialog's own cancel): the second finds it gone.
  if (modal.value !== 'settings') return;
  const back = settingsReturn.value;
  settingsReturn.value = null;
  modal.value = back === 'help' ? 'help' : null;
  if (back === 'text-sheet') textSheetOpen.value = true;
}

/** Escape in an open dialog place: one step back inside it, else out of it, to where it was opened from. */
export function escapeDialog(): void {
  const back = dialogStepBack.value;
  if (back) back();
  else if (modal.value === 'settings') backOutOfSettings();
  else closeDialog();
}

/** Close the open dialog the way its own Close button does. */
export function closeDialog(): void {
  if (modal.value === 'settings') closeSettings();
  else modal.value = null;
}

/** The vocabulary panel's level filter: 'all' or a level's id. Kept here so that the bottom bar's counts can open the panel filtered. */
export const vocabFilter = signal<'all' | Level>('all');

/** Open the vocabulary panel showing one level's words, or all of them. */
export function openVocabulary(filter: 'all' | Level = 'all'): void {
  // One place at a time (see the effect after openPractice): Vocabulary takes the place of an open one.
  if (modal.value !== null && modal.value !== 'analyser') closeDialog();
  vocabFilter.value = filter;
  panel.value = 'vocab';
}

/**
 * Open the vocabulary panel on one word's page (R18 Q5: a tap on a highlighted word outside the book opens it). `word`
 * as the list keeps it, its dictionary form. Closes the dialog the word was tapped in (the diary, practice's end).
 * The panel opens before the seek is set; the seek, marked `page`, opens the word's page as well as finding its row.
 */
export function openVocabularyAt(word: string, fromCard = false, cameFrom?: CameFrom): void {
  if (modal.value !== null) closeDialog();
  lastLooked.value = { language: language.value, word };
  vocabFilter.value = 'all';
  panel.value = 'vocab';
  vocabularySeek.value = { language: language.value, word, page: true, ...(fromCard && { fromCard: true }), ...(cameFrom && { cameFrom }) };
}

/** The word being studied when a word linked from its family or history was tapped, and the tab it was on: Back goes there. */
export interface CameFrom {
  word: string;
  tab: 'family' | 'history';
}

// ─── Definition popup ────────────────────────────────────────────────

export interface DefinitionPopup {
  /** What is looked up: the word as saved, its dictionary form when the analyser knows it. */
  word: string;
  /** Where this word's definition was opened the time before, when that was another sentence. */
  lastSeen?: Encounter;
  /** Opened by the panel moving on by itself after a mark, not asked for by the reader (nextOpenMovesOn). */
  movedOn?: boolean;
  /**
   * Opened only to show the first-click tip beside a word the click marked (tips.ts): not asked for, so not a look-up
   * and not the word Vocabulary opens on, until the reader uses the card (cardUsed).
   */
  unasked?: boolean;
  /** The word as printed, when it differs from `word`. */
  printed?: string;
  /** The printed form's reading, from the analyser. */
  reading?: string;
  /** The reading of `word`, when it is a dictionary form that differs from the printed form (Japanese). */
  wordReading?: string;
  /**
   * A short definition from the analyser's dictionary, shown before the lookup
   * returns. Several lines mean several entries; a line can start with that
   * entry's reading and a tab ("le\t(completed action marker)").
   */
  gloss?: string;
  /** Every sense of the analyser's dictionary entry, when the gloss leaves some out (see Token.senses). */
  senses?: string[];
  /** The hanja of the gloss's sense, shown in place of the dictionary page's (Korean 면: 面, not 綿). */
  hanja?: string;
  /** The dictionary the gloss comes from, shown as its source ("CC-CEDICT"). */
  glossSource?: string;
  /** The form the online dictionary is asked for, when it differs from `word` (Chinese: the traditional form). */
  lookup?: string;
  /** A verb saved under the verb it makes with its particle (anfangen): the two as printed ("fängt … an"). */
  joined?: string;
  /** Where the word is on screen; the popup is placed next to it. */
  anchor: DOMRect;
  /** The word is in vertical text: the card goes beside its column. */
  vertical?: boolean;
  /** The words a compound is made of, from the analyser; looked up when the compound itself has no entry. */
  parts?: string[];
  /** The parts that have an entry, once the compound was not found and its parts were looked up. */
  partEntries?: DictionaryEntry[];
  /**
   * The analyser read the word as a name (Token.wordClass 'Proper noun'): when it has no entry of its own, the
   * dictionary's split into two words is not shown, since a name's syllables are not its definition.
   */
  properNoun?: true;
  /** Where the word stands in its block of text, for the controls that correct its splitting (see WordFix). */
  context?: WordContext;
  /** Null while the lookup is running. */
  result: LookupResult | null;
}
export const definition = signal<DefinitionPopup | null>(null);

/**
 * The word looked at last in the open book, in the book (its definition opened) or in the word list (its sentence
 * opened); Vocabulary opens on it (story W3). Cleared when another book opens.
 */
export const lastLooked = signal<{ language: string; word: string } | null>(null);
effect(() => {
  const shown = definition.value;
  // A word the panel moved on to by itself after a mark is not one the reader looked at: the word marked stays the
  // one Vocabulary opens on (R21: the list opened deep down, on an old word the reader had never chosen).
  if (shown?.word && !shown.movedOn && !shown.unasked) lastLooked.value = { language: language.peek(), word: shown.word };
});

/**
 * The reader pressed something on the word card: a card opened unasked (the first-click tip) now counts as looked at,
 * so Vocabulary opens on its word, as for any card the reader opened (nightly screenshots, 22 Dec 2026: Vocabulary
 * opened deep down, on the word of a new laptop reader's first click).
 */
export function cardUsed(): void {
  const shown = definition.peek();
  if (shown?.unasked) lastLooked.value = { language: language.peek(), word: shown.word };
}

/**
 * A word pointed at in the book while Vocabulary is open on a computer (story W5): the list finds it and opens its
 * sentence. A new object each time, so that pointing at the same word again finds it again.
 */
/** `fromCard`: opened from the word panel while reading (WP12): the word's page goes "Back to the book" (button and Escape), closing Vocabulary. */
/** `phraseRow`: a phrase not saved yet, opened on its page from the phrase panel (Ane, 10 Dec); saved only when a level is picked. */
export const vocabularySeek = signal<{ language: string; word: string; phraseId?: string; phraseRow?: SavedPhrase; page?: boolean; fromCard?: boolean; cameFrom?: CameFrom } | null>(null);

/** A word next to the defined one in the same block of text. */
export interface NeighbourWord {
  printed: string;
  /** The text between it and the defined word. */
  between: string;
}

export interface WordContext {
  /** The word as printed, all its pieces. */
  printed: string;
  /** The block's text right before and right after the word, up to 40 characters each. */
  before: string;
  after: string;
  previous?: NeighbourWord;
  next?: NeighbourWord;
  /** The word after `next`; its `between` is the text between `next` and it. */
  afterNext?: NeighbourWord;
}

// ─── Toasts ──────────────────────────────────────────────────────────

/** Many words moved from one level to another ("Marked 162 words Known"): from Unknown to Known, say. */
export interface LevelChange {
  from: Level;
  to: Level;
}

/**
 * Several words changed at once (a page turn, Mark the rest, a restore; R21 design A): each word with its level before
 * and after. The message line names the first and the count, and "See N" opens the list, with an Undo on each.
 */
export interface ChangedWords {
  language: string;
  words: { word: string; from: Level; to: Level }[];
  /** Take back these words, or all of them when none are named. */
  undo(only?: readonly string[]): Promise<unknown>;
}

export interface Toast {
  kind: 'error' | 'undo' | 'notice';
  message: string;
  /** A notice's second, smaller line. */
  detail?: string;
  undo?: () => Promise<unknown>;
  /** The level of the word an undo is about, for its "Aa" mark, when the message does not name it. */
  level?: Level;
  /** Many words moved from one level to another: drawn as the two "Aa" samples, before → after, in place of the words. */
  change?: LevelChange;
  /** Several words changed: named by the first and a count, with "See N" in place of Undo. */
  changed?: ChangedWords;
  /** What the line says once undone, when it knows better than undoneMessage(message) (motion round 9). */
  undone?: string;
  /** An error's "Try again": do the failed action again (a download cut off). */
  retry?: () => void;
  /** When it came (performance.now()): a step the reader takes after it puts an undo or a notice away (story MA9). */
  at: number;
}
/** At most one toast of each kind is shown. */
export const toasts = signal<Toast[]>([]);

const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/**
 * Nothing goes on a timer (round A, story MA9). An undo or a notice stays until the reader's next step (see
 * stepTaken), an error until × or until it no longer applies (MA7).
 */
function showToast(toast: Omit<Toast, 'at'>): void {
  const shown: Toast = { ...toast, at: now() };
  toasts.value = [...toasts.value.filter((old) => old.kind !== shown.kind), shown];
}

export function dismissToast(toast: Toast): void {
  toasts.value = toasts.value.filter((t) => t !== toast);
}

/**
 * A message that came less than this before a press could not have been read before it began: that press is no step
 * past it. (A message the app gave while the finger was already on its way, as "There is room again" when the word
 * panel's own lookup was the write that found room, went with the very next press and was never seen.)
 */
export const READ_BEFORE_STEP_MS = 500;

/**
 * The reader took a step at `when` (a press, a key, a page turn; story MA9): an undo or a notice that came before it
 * has had its moment and goes. Reading is not a step.
 */
export function stepTaken(when: number = now()): void {
  const before = when - READ_BEFORE_STEP_MS;
  // A notice waiting behind the What's new card has not been seen: a step on the card does not take it.
  const goes = (toast: Toast) => toast.kind !== 'error' && toast.at < before && !(toast.kind === 'notice' && whatChangedOnScreen.peek());
  if (toasts.value.some(goes)) toasts.value = toasts.value.filter((toast) => !goes(toast));
  const placed = placedMessage.peek();
  if (placed && !placed.error && placed.at < before) placedMessage.value = null;
}

/**
 * Where a message about an action is shown, in the place the action happened (round A, story MA4), instead of a toast:
 * the chapter end's Mark the rest card, a row of Your books, the level list in Settings, a word's row in Vocabulary,
 * the What changed card, a word's Practice card, a choice in Settings, Settings → Data, a request's card at the chapter end,
 * the chapter end's card about forms at different levels.
 */
export type MessagePlace = 'request' | 'mark-rest' | 'shelf-row' | 'level-list' | 'vocab-row' | 'what-changed' | 'practice-card' | 'setting' | 'data' | 'corrections' | 'copies' | 'forms-apart';

/** A message in its place: which place, which row or item there (`key`), what it says, and Undo when there is one. */
export interface PlacedMessage {
  place: MessagePlace;
  key: string;
  message: string;
  undo?: () => Promise<unknown>;
  /** An error in its own place (MA7): it stays until the next message there, not only until the next step. */
  error?: true;
  /** Do the failed action again (a download cut off), offered as "Try again" beside the error. */
  retry?: () => void;
  /** The whole account, one tap away behind Details, where the message is its short form (a restore's list). */
  detail?: string;
  at: number;
}

/** The one message in its place now, until the reader's next step (MA9), or null. */
export const placedMessage = signal<PlacedMessage | null>(null);

/**
 * What HiLight changed in the reader's words by itself as an update's one-time work ran (forms listed under their
 * dictionary form, levels given back, phrases folded into their pattern...). Coming back after several updates, each
 * of these came on its own: one in the line, one on the What's new card, the line lying over the card, and each new
 * one taking the last one's place (Ane, 21 Dec 2026: "a lot of overlapping notices"). Now they are gathered, one row
 * each, on the one What's new card (WhatChanged.tsx), which shows once the work is done. A row stays until the card
 * is closed, never only until the next step: the reader reads it as a list.
 */
export interface UpdateChange {
  /** One row per key: the same change told again takes its row's place. */
  key: string;
  message: string;
  detail?: string;
  undo?: () => Promise<unknown>;
  /** A button other than Undo ("Show the words"). */
  action?: { label: string; run(): void };
  /** Undo was pressed: the row says it was taken back, with no button. */
  undone?: true;
}

export const updateChanges = signal<readonly UpdateChange[]>([]);

/** How long the card waits after the last row came, so that rows told one after another come in together. */
const UPDATE_SETTLE_MS = 600;
/** One-time work running now (asUpdateWork): the card waits for it. */
export const updateWork = signal(0);
/** No row came in the last UPDATE_SETTLE_MS. */
export const updateChangesSettled = signal(true);
let settleTimer: ReturnType<typeof setTimeout> | undefined;

function settleAfterChange(): void {
  updateChangesSettled.value = false;
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => (updateChangesSettled.value = true), UPDATE_SETTLE_MS);
}

/** Add a row to the What's new card, or replace the row with the same key. */
export function tellUpdateChange(change: UpdateChange): void {
  const others = updateChanges.peek().filter((row) => row.key !== change.key);
  updateChanges.value = [...others, change];
  settleAfterChange();
}

/**
 * The longest the card and the line's offers wait for one-time work. The work may wait on a download (a table of
 * forms of several MB on a slow phone network, or one that never answers): "HiLight closed unexpectedly" or "Reload
 * to update" must not wait with it. Rows that come later join the card.
 */
export const UPDATE_WORK_WAIT_MS = 8000;

/** Run `work` (an update's one-time work on the words) with the What's new card and the line's offers held back. */
export async function asUpdateWork<T>(work: () => Promise<T>): Promise<T> {
  updateWork.value++;
  let held = true;
  const letGo = () => {
    if (!held) return;
    held = false;
    updateWork.value--;
    settleAfterChange();
  };
  const cap = setTimeout(letGo, UPDATE_WORK_WAIT_MS);
  try {
    return await work();
  } finally {
    clearTimeout(cap);
    letGo();
  }
}

/** The What's new card is on screen (WhatChanged.tsx): the line's offers wait behind it. */
export const whatChangedOnScreen = signal(false);

/**
 * The card's rows are all there: no one-time work runs, and no row came in the last moment. A card already on screen
 * stays: a row that comes while it is up joins it, and the card does not go away and come back.
 */
export const updateChangesReady = computed(() => whatChangedOnScreen.value || (updateWork.value === 0 && updateChangesSettled.value));

/** Undo a row's change: the row stays, saying it was taken back. */
export function undoUpdateChange(change: UpdateChange): void {
  const undo = change.undo;
  if (!undo || change.undone) return;
  updateChanges.value = updateChanges.peek().map((row) => (row === change ? { key: row.key, message: undoneMessage(row.message), undone: true } : row));
  undo().catch((error: unknown) => {
    console.error('[hilight] undo failed:', error);
    showError('Could not undo that action. Please try again.');
  });
}

// The card closed: a notice that waited behind it shows from now, and lasts until the reader's next step after that.
let cardWasUp = false;
effect(() => {
  const up = whatChangedOnScreen.value;
  if (cardWasUp && !up) {
    const at = now();
    untracked(() => {
      if (toasts.peek().some((toast) => toast.kind === 'notice')) toasts.value = toasts.peek().map((toast) => (toast.kind === 'notice' ? { ...toast, at } : toast));
    });
  }
  cardWasUp = up;
});

/** The card was closed: its rows are told. */
export function updateChangesSeen(): void {
  if (updateChanges.peek().length > 0) updateChanges.value = [];
}

/** Say what an action did in the place it happened (MA4), with Undo when given; the next step takes it away. */
export function sayInPlace(place: MessagePlace, key: string, message: string, undo?: () => Promise<unknown>, detail?: string): void {
  if (place === 'what-changed') {
    tellUpdateChange({ key, message, ...(undo && { undo }), ...(detail && { detail }) });
    return;
  }
  placedMessage.value = { place, key, message, ...(undo && { undo }), ...(detail && { detail }), at: now() };
}

/** An error said in its own place (MA7), such as under its button in Settings → Data; it stays until replaced. `retry`, when given, is offered as Try again. */
export function sayErrorInPlace(place: MessagePlace, key: string, message: string, retry?: () => void): void {
  placedMessage.value = { place, key, message, error: true, ...(retry && { retry }), at: now() };
}

/** Try the failed action again: the error goes at once, and the action says in its place how it goes. */
export function retryInPlace(placed: PlacedMessage): void {
  if (placedMessage.peek() === placed) placedMessage.value = null;
  placed.retry?.();
}

/** Undo the message's action: the message goes at once, and an error says so if the undo fails. */
export function undoInPlace(placed: PlacedMessage): void {
  if (placedMessage.peek() === placed) placedMessage.value = null;
  placed.undo?.().catch((error: unknown) => {
    console.error('[hilight] undo failed:', error);
    showError('Could not undo that action. Please try again.');
  });
}

/** The message put away with its ×, without undoing anything (every message can be closed, R18 Q6). */
export function dismissPlaced(placed: PlacedMessage): void {
  if (placedMessage.peek() === placed) placedMessage.value = null;
}

/** The message shown at `place` (and its `key`, when given), or null. */
export function messageAt(place: MessagePlace, key?: string): PlacedMessage | null {
  const placed = placedMessage.value;
  return placed && placed.place === place && (key === undefined || placed.key === key) ? placed : null;
}

export function showError(message: string, retry?: () => void): void {
  showToast({ kind: 'error', message, ...(retry && { retry }) });
}

/** A neutral message, for something the app decided on the reader's behalf. */
/** A level just set on one word, "casa: Learning", with its "Aa" and no Undo (Ane, 9 Dec): the word can be marked again. */
export function showNotice(message: string, detail?: string): void {
  showToast({ kind: 'notice', message, ...(detail && { detail }) });
}

/**
 * Where an undo goes instead of a toast while it is set: the definition
 * popup's top row, for an action taken in the popup (popup-undo.ts), so
 * that the same undo is not offered twice.
 */
export const undoTarget: { current: ((message: string, undo: () => Promise<unknown>) => void) | null } = { current: null };

/**
 * Offer to undo an action: in the panel's top row while an action of the panel runs (undoTarget), in the action's own
 * place when it has one (`at`, story MA4), else as a toast.
 */
export function showUndo(message: string, undo: () => Promise<unknown>, at?: { place: MessagePlace; key: string }, change?: LevelChange, undone?: string, detail?: string): void {
  if (undoTarget.current) undoTarget.current(message, undo);
  else if (at) sayInPlace(at.place, at.key, message, undo, detail);
  else showToast({ kind: 'undo', message, undo, ...(change && { change }), ...(undone && { undone }), ...(detail && { detail }) });
}

/**
 * Undo was pressed on a message line (motion round 9, 2B): the line stays until the reader's next step and says what
 * was taken back, "casa: back to Unknown", with × and no button.
 */
export function sayUndone(toast: Toast): void {
  toasts.value = toasts.value.filter((t) => t !== toast);
  showNotice(toast.undone ?? undoneMessage(toast.message));
}

/**
 * The reader read on (motion round 9): the book scrolled by half a screen since the line's message came. A word's
 * message has had its moment and gives way, so it does not cover the lines being read on a short screen, and an offer
 * waiting behind it ("Reload to update") gets the line. Errors stay; a message in its own place is not over the book.
 */
export function readOn(): void {
  if (toasts.value.some((toast) => toast.kind !== 'error')) toasts.value = toasts.value.filter((toast) => toast.kind === 'error');
}

/**
 * Several words changed at once (R21 design A): one word alone is said as "casa: Known" with its Undo; more are said as
 * "homme and 3 more: Known", and "See 4" opens the list of them (changedList) with an Undo on each.
 */
export function showWordsChanged(changed: ChangedWords, levelName: (level: Level) => string): void {
  const [first, ...rest] = changed.words;
  if (!first) return;
  const name = levelName(first.to);
  if (rest.length === 0) {
    showToast({ kind: 'undo', message: `${first.word}: ${name}`, undo: () => changed.undo(), level: first.to });
    return;
  }
  showToast({ kind: 'undo', message: `${first.word} and ${formatCount(rest.length)} more: ${name}`, undo: () => changed.undo(), level: first.to, changed });
}

/** The list of words changed at once, open over the page (ChangedList.tsx), or null. */
export const changedList = signal<ChangedWords | null>(null);

/** Drop the undo toast, for when another book or language makes it meaningless. */
export function dismissUndo(): void {
  for (const toast of toasts.value) if (toast.kind === 'undo') dismissToast(toast);
}

/** A message with a button, shown beside the toasts until the reader uses it, puts it away (× or a swipe), or it no longer applies. */
export interface ActionToast {
  message: string;
  /** A second, smaller line under the message. */
  detail?: string;
  label: string;
  run: () => void;
  /** Runs when the reader puts it away with ×. */
  dismissed?: () => void;
  /**
   * It says what a press of the reader's just did (Back to my place after a jump): it comes up at once, not under the
   * rule for things that come up on their own (unasked.ts), and its button is taken at once.
   */
  answers?: true;
  /**
   * The same message shown again with new numbers (a download's progress) keeps its id, and is read aloud only the
   * first time.
   */
  id?: string;
}
export const actionToast = signal<ActionToast | null>(null);

// ─── Storage problems (see storage.ts), each said once per page load ─

/** What each storage problem says; a change that could not be saved is said by unsavedMessage instead. */
export const STORAGE_MESSAGES: Record<Exclude<StorageProblem, `${SavedThing}-not-saved`>, string> = {
  unavailable: "HiLight can't save on this device right now, so changes you make now may be lost when you close it. To keep your words, back them up in Settings, on the Data tab.",
  full: 'This device is full, so new changes may not be saved. Back up now, then make room in Settings, on the Data tab.',
  blocked: 'HiLight is open in another tab, so this tab cannot load your saved words. Close the other HiLight tabs, then reload this page.',
  'book-not-kept': 'There is no room in the browser to keep this book for next time. Your words are saved; open the file again to keep reading later.',
};

/** How the message names each thing that could not be saved. */
const UNSAVED_NAMES: Record<SavedThing, string> = {
  words: 'words',
  phrases: 'phrases',
  notes: 'notes',
  practice: 'practice results',
  diary: 'reading log',
  place: 'place in the book',
  settings: 'settings',
};

/**
 * The one message for changes that could not be saved (R22 mats-1): what was not saved (the first two by name, so that
 * the line stays short), why when it is known, and what to do. "Your words and notes are not saved."
 */
export function unsavedMessage(things: readonly SavedThing[], full: boolean): { message: string; detail: string } {
  const names = things.map((thing) => UNSAVED_NAMES[thing]);
  const list = names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and other changes`;
  return {
    message: `Your ${list || 'changes'} ${names.length === 1 && (things[0] === 'diary' || things[0] === 'place') ? 'is' : 'are'} not saved.`,
    // What happened, what HiLight does about it and when, and what the reader can do (Ane, 15 Dec: "HiLight will try
    // again" said neither what nor when).
    detail: full
      ? 'This device is full. Back up now, then make room in Settings, on the Data tab.'
      : `HiLight could not write to this device's storage. It tries again every ${RETRY_SAVING_MS / 1000} seconds. If this message stays, back up now, then reload the page.`,
  };
}

/**
 * Changes wait unsaved (storage.ts, saveFailed): the message that says so, at once and wherever the reader is (the
 * page's message line, an open window's, the line above a word's panel), until saving works again or the reader puts
 * it away. A thing not named yet that fails later brings it back. Null when nothing waits or it was put away.
 */
export interface UnsavedWarning {
  things: SavedThing[];
  full: boolean;
  message: string;
  detail: string;
}
export const unsavedWarning = signal<UnsavedWarning | null>(null);
/** The things named when the reader put the message away. */
let putAwayFor = new Set<SavedThing>();

/** Show the message again for what waits now, unless the reader put it away and nothing new failed since. */
function sayUnsaved(): void {
  const things = unsavedThings();
  if (things.length === 0 || things.every((thing) => putAwayFor.has(thing))) return;
  const full = storageFull();
  unsavedWarning.value = { things, full, ...unsavedMessage(things, full) };
}

/** The reader put the message away with ×: it stays away until something else fails. */
export function putAwayUnsaved(): void {
  putAwayFor = new Set(unsavedWarning.peek()?.things ?? []);
  unsavedWarning.value = null;
}

/** Back up now, from the message: a backup holds every change that waits (the stores' memory is read). */
export function backUpUnsaved(): void {
  void import('./backup').then((m) => m.downloadBackup());
}

// Registered here, after the toasts: the reads above may already have reported a problem, which is passed on now.
onStorageProblem((problem) => {
  if (problem.endsWith('-not-saved')) return sayUnsaved();
  const message = STORAGE_MESSAGES[problem as keyof typeof STORAGE_MESSAGES];
  // A full device: the step the message names is one press away.
  if (problem === 'full') actionToast.value = { message, label: 'Back up now', run: backUpUnsaved };
  else showNotice(message);
});

/** Said once changes that waited for room have all been stored (storage.ts retries them). */
export const SAVED_AGAIN = 'All your changes are saved now.';

onSavingRecovered(() => {
  unsavedWarning.value = null;
  putAwayFor = new Set();
  showNotice(SAVED_AGAIN);
});

// ─── Word analysers (see analysers.ts) ───────────────────────────────

export type AnalyserState = { kind: 'off' } | { kind: 'loading'; progress: number } | { kind: 'on' } | { kind: 'failed' };
/** What each language's analyser is doing; a language not listed is off. */
export const analyserStates = signal<Readonly<Record<string, AnalyserState>>>({});
/** Whether each language's analyser file is stored on this device; a language not listed is not, or not known yet. */
/**
 * The language pack of the language shown is getting ready (downloading, starting, splitting the book): until it is,
 * the book's words are not split as they will be, so the page shows its progress in the book's place and nothing
 * that marks or sorts words opens (Ane, 6 Dec).
 */
export const languagePackLoading = computed(() => analyserStates.value[language.value]?.kind === 'loading');
/** The language whose pack, in use already, is splitting a book opened after the first; null while none is. */
export const shownBookSplitting = signal<{ readonly language: string } | null>(null);
export const analyserDownloaded = signal<Readonly<Record<string, boolean>>>({});
/** How long an analyser's last start took: reading or downloading the file, then starting it, in ms. */
export interface AnalyserTiming {
  downloadMs: number;
  startMs: number;
  /** the file was already on the device */
  cached: boolean;
}
export const ANALYSER_TIMINGS_KEY = 'hilight-analyser-timings';

/** What is stored now, which another tab may have changed since this page read it. */
export function storedTimings(): Record<string, AnalyserTiming> {
  try {
    const parsed: unknown = JSON.parse(readStored(ANALYSER_TIMINGS_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    const result: Record<string, AnalyserTiming> = {};
    for (const [code, value] of Object.entries(parsed)) {
      const t = value as Partial<AnalyserTiming> | null;
      if (t && Number.isFinite(t.downloadMs) && Number.isFinite(t.startMs) && typeof t.cached === 'boolean') {
        result[code] = { downloadMs: t.downloadMs as number, startMs: t.startMs as number, cached: t.cached };
      }
    }
    return result;
  } catch {
    return {};
  }
}
/** The last start of each language's analyser, kept across reloads. */
export const analyserTimes = signal<Readonly<Record<string, AnalyserTiming>>>(storedTimings());
/**
 * Languages whose analyser is switched off but whose memory the page still
 * holds, since only a reload frees it.
 */
export const analyserHeld = signal<Readonly<Record<string, boolean>>>({});
/** The language the analyser question is about, while modal.value is 'analyser'. */
export const analyserQuestion = signal<string | null>(null);
/**
 * Bumped when a language's words are split differently: an analyser loaded, or the reader's corrections changed.
 * `texts`: when only these printed texts are split differently (a correction), only the blocks that hold them are
 * split again; without it, the whole section. `outsideBook`: none of `texts` is a block of the open book (the
 * language pack's later answer for a word or sentence the word panel looked up), so the book's words stay as read.
 */
export const wordSplitting = signal<{ count: number; language: string | null; texts?: readonly string[]; outsideBook?: true }>({ count: 0, language: null });

/**
 * Bumped with wordSplitting, unless the change is outside the open book. Whatever reads the whole book (its word
 * counts, Vocabulary, Sort) reads it again when this changes. Ane, 18 Dec 2026: 默读, about a million characters, closed
 * on her iPhone after a few Next words, because each word the Chinese pack answered for started a new read of the book.
 */
export const bookSplitting = signal(0);
effect(() => {
  const { count, outsideBook } = wordSplitting.value;
  if (count > 0 && !outsideBook) bookSplitting.value = untracked(() => bookSplitting.value) + 1;
});

// ─── Vocabulary, made reactive ───────────────────────────────────────

/** Changes whenever saved words change or a language finishes loading; read it to re-render on vocabulary changes. */
export const vocabularyVersion = signal(0);
vocabulary.subscribe(() => vocabularyVersion.value++);

/**
 * vocabularyVersion, caught up just after the next frame: for what is worked out again over the whole book at a
 * change but is not on screen at once (the chapter's end), so that a word just marked is painted before that work.
 */
export const settledVocabularyVersion = signal(0);
let settling = false;
vocabulary.subscribe(() => {
  if (settling) return;
  settling = true;
  const catchUp = () => {
    settling = false;
    settledVocabularyVersion.value = vocabularyVersion.peek();
  };
  void afterFrame().then(catchUp);
});
