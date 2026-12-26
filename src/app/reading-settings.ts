/** How the reader has set the book and the definitions, kept in localStorage. */
import { computed, effect } from '@preact/signals';
import { keptSetting, onceChosen, oneOf, onOrOff } from '../kept-setting';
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

function numberIn(stored: string | null, fallback: number, min: number, max: number): number {
  const value = Number.parseFloat(stored ?? '');
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function fontSizeIn(stored: string | null): number {
  const { min, max, default: fallback } = FONT_SIZE;
  if (stored !== null) return numberIn(stored, fallback, min, max);
  const old = numberIn(readStored(OLD_FONT_SIZE_KEY), fallback, min, max);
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
export const fontSize = keptSetting<number>(FONT_SIZE_KEY, onceChosen({ read: fontSizeIn, write: String }, String(FONT_SIZE.default)));
export const lineSpacing = keptSetting('hilight-line-spacing', oneOf(Object.keys(LINE_SPACINGS) as LineSpacing[], 'normal'));
export const justify = keptSetting('hilight-justify', oneOf(JUSTIFY_CHOICES, 'auto'));
/** The reader's word levels (see levels/config.ts): one configuration for every language; a value that is not one gives the default. */
export const levels = keptSetting<LevelConfig>(LEVELS_KEY, onceChosen({ read: levelsIn, write: (config) => JSON.stringify(config) }, JSON.stringify(parseLevels(null))));
/**
 * Whether unknown words have a mark: false when the Unknown level is "No mark". This was a switch of its own
 * ("Underline unknown words"); its stored value is still read once at load (see storedLevels) and still written
 * (below), so an older version of the app shows the same.
 */
export const markUnknown = computed(() => unknownIsMarked(levels.value));
effect(() => void writeStored(MARK_UNKNOWN_KEY, markUnknown.value ? 'on' : 'off'));
// When the forms of one word had different levels, the one further along in the reader's order is kept (vocabulary.ts).
setLevelOrder((level) => levelRank(levels.peek(), level));
/** Whether the definition shows the sentence in which the word was last looked up. */
export const showLastSeen = keptSetting('hilight-last-seen', onOrOff('on'));
/** Story R7: a Learning word's panel opens on Recall, its definition covered until Show. On unless switched off. */
/**
 * Cover the definition of Learning words (the Test tab) is off unless the reader turns it on (Ane, 8 Dec: most readers
 * found it in the way while reading). A new key, so that the 'on' every device stored while it was the default is not
 * read as a choice; a backup made before then still brings back what it holds.
 */
export const COVER_LEARNING_KEY = 'hilight-test-learning-words';
export const coverLearning = keptSetting(COVER_LEARNING_KEY, onOrOff('off'));
/** Share of the width the book gets while the reference pane is open. */
export const referenceSplit = keptSetting('hilight-ref-split', { read: (stored) => numberIn(stored, 0.5, 0.25, 0.75), write: (share) => share.toFixed(3) });
/**
 * Where the reader's Chinese is from: 'tw' saves and lists Chinese words in
 * Traditional characters, as written in Taiwan; 'cn' in Simplified, as on the
 * mainland (see text/chinese-script.ts, set from this in analysers.ts). Until the
 * reader chooses, the script of the first Chinese book they open (F-042), else Taiwan.
 */
export const CHINESE_VARIANT_KEY = 'hilight-chinese-variant';
export const CHINESE_READING_KEY = 'hilight-chinese-reading';
// Stored only once it is a choice (F-042): until the reader chooses, the first Chinese book sets it (chinese-from-book.ts).
// Each tab keeps it until it is opened again: a change moves every saved Chinese word to the other script, once.
export const chineseVariant = keptSetting(CHINESE_VARIANT_KEY, { ...onceChosen(oneOf<'tw' | 'cn'>(['tw', 'cn'], 'tw')), followsTabs: false });
/** How Chinese readings are written: pinyin, Zhuyin, or both (see text/chinese-script.ts). Pinyin unless the reader chose. */
export const chineseReadingStyle = keptSetting(CHINESE_READING_KEY, oneOf<'pinyin' | 'zhuyin' | 'both'>(['pinyin', 'zhuyin', 'both'], 'pinyin'));

/**
 * Whether the reader reads hanja, the Chinese characters behind many Korean words (word parts round, story WP2): the
 * low line shows a word's hanja, 후회(後悔), only to a reader who said yes, on the Before you start page of a Korean
 * book or in Settings. null until they say: shown to no one who has not said yes.
 */
export const SHOW_HANJA_KEY = 'hilight-show-hanja';

/** Whether the low word panel and Practice show a word's parts (word parts round, WP1 and WP5). On unless switched off. */
export const WORD_PARTS_KEY = 'hilight-word-parts';
export const showsWordParts = keptSetting(WORD_PARTS_KEY, onOrOff('on'));
export const showsHanja = keptSetting<boolean | null>(SHOW_HANJA_KEY, {
  read: (stored) => (stored === 'yes' ? true : stored === 'no' ? false : null),
  write: (shows) => (shows === null ? null : shows ? 'yes' : 'no'),
});

/**
 * Which Japanese language pack the reader picked in Settings: 'ipadic', the
 * smaller (the default, so nothing large downloads without the reader's
 * asking), or 'sudachi', larger and more accurate (see text/analysers/index.ts).
 */
export const JAPANESE_WORD_DATA_KEY = 'hilight-japanese-word-data';
// Each tab keeps it until it is opened again: a change downloads the other pack.
export const japaneseWordData = keptSetting(JAPANESE_WORD_DATA_KEY, { ...oneOf<JapaneseWordData>(['ipadic', 'sudachi'], 'ipadic'), followsTabs: false });

/** 'system' follows the device between light and dark (see theme.ts). */
export const THEMES = ['system', 'light', 'sepia', 'dark'] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_KEY = 'hilight-theme';
export const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme);
export const theme = keptSetting(THEME_KEY, oneOf(THEMES, 'system'));

function levelsIn(stored: string | null): LevelConfig {
  try {
    return migrateUnderlineSwitch(parseLevels(JSON.parse(stored ?? 'null')), readStored(MARK_UNKNOWN_KEY));
  } catch {
    return migrateUnderlineSwitch(parseLevels(null), readStored(MARK_UNKNOWN_KEY));
  }
}
