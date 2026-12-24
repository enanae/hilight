/** How the reader has set the book and the definitions, kept in localStorage. */
import { computed, effect, signal } from '@preact/signals';
import type { JapaneseWordData } from '../text/analysers/index';
import { readStored, writeStored } from '../storage';
import { LEVELS_KEY, MARK_UNKNOWN_KEY, levelRank, migrateUnderlineSwitch, parseLevels, unknownIsMarked, type LevelConfig } from '../levels/config';
import { setLevelOrder } from '../vocab/vocabulary';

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
