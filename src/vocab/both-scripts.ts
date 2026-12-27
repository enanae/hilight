/**
 * Chinese words printed in Traditional and in Simplified characters share a level (Ane, 22 Dec 2026, S-3): 書 marked
 * Known in a Taiwan book shows Known as 书 in a mainland book, and 頭髮 shows the level of 头发. Each word stays saved
 * as it was printed: the two spellings are compared through the Simplified form (simplified.ts), and nothing saved is
 * ever rewritten in the other script.
 *
 * Some Simplified characters each stand for two Traditional characters with different definitions that are each
 * common alone (发: 發 "send out" and 髮 "hair"). A single such character is kept apart from its Traditional forms,
 * and so is a longer word whose two Traditional spellings are two words (機制 "mechanism" and 機製 "machine-made").
 * The lists were checked by hand against CC-CEDICT and the Traditional starter (redteam-21dec/decisions/s3-chinese-expert.md).
 */
import { primaryLanguage } from '../languages/primary-language';
import { hasTwoSetsOfCharacters } from '../languages/writing';
import type { Level, VocabChange } from '../types';

/**
 * Simplified characters that, alone, stand for two Traditional words: kept apart from them. The first 53 are the
 * expert's list; the last 6 were found in a second pass over the whole table (游: 遊 "roam" and 游 "swim"; 划: 劃
 * "draw" and 划 "row"; 脏: 髒 "dirty" and 臟 "organ"; 喂: 餵 "feed" and 喂 "hey"; 周: 週 "week" and 周 "circle";
 * 扎: 紮 "tie" and 扎 "prick").
 */
const APART_ALONE = new Set(Array.from('发后只面干复须尽准注台系历制冲钟松谷丑斗范云卷舍胡几姜汇获表借板千仆朴吁郁致蒙涂咸签帘恶困苏价夸适筑纤坛折游划脏喂周扎'));

/** Simplified spellings of longer words that have two Traditional spellings with different definitions. */
const APART_WORDS = new Set(['机制', '编制', '调制', '复合', '历年', '台风', '制图', '台子', '舍下', '复读', '发卡', '发包', '当当']);

/** At most this many spellings are named for one word (a word of many characters with several forms each). */
const MOST_SPELLINGS = 32;

/** Whether the words saved under this language are compared through their Simplified form: under "zh", not "zh-TW". */
export const sharesScripts = (language: string): boolean => language === primaryLanguage(language) && hasTwoSetsOfCharacters(language);

type Characters = Pick<typeof import('../text/simplified'), 'toSimplified' | 'traditionalOf'>;

/** The table of characters, once a language that needs it is read. It is 18 kB that every reader's start page would load. */
let characters: Characters | null = null;

/**
 * Fetch the table of characters when the language needs it, before its saved words are taken in. Never rejects: without
 * the table, each Chinese word shows only its own level.
 */
export async function loadScripts(language: string): Promise<void> {
  if (characters || !sharesScripts(language)) return;
  try {
    characters = await import('../text/simplified');
  } catch (error) {
    console.error('[hilight] could not load the table of Chinese characters:', error);
  }
}

/** The form a Chinese word is compared through, or null when it is kept apart from its spellings in the other script. */
export function bothScriptsKey(word: string, { toSimplified }: Characters): string | null {
  const key = toSimplified(word);
  const single = Array.from(word).length === 1;
  if (single ? APART_ALONE.has(key) : APART_WORDS.has(key)) return null;
  return key;
}

const spellingsOf = new Map<string, readonly string[]>();

/**
 * The word's other spellings that share its level: every mix of each character's Simplified and Traditional forms.
 * Kept once worked out: a page asks for the same words again and again.
 */
export function otherSpellings(word: string): readonly string[] {
  if (!characters) return [];
  let found = spellingsOf.get(word);
  if (!found) spellingsOf.set(word, (found = spellingsWorkedOut(word, characters)));
  return found;
}

function spellingsWorkedOut(word: string, table: Characters): string[] {
  const { toSimplified, traditionalOf } = table;
  const key = bothScriptsKey(word, table);
  if (key === null) return [];
  let spellings = [''];
  for (const character of key) {
    const others = traditionalOf(character);
    // The character itself only when it is its own Simplified form (麽 is written 么).
    const forms = toSimplified(character) === character || others.length === 0 ? [character, ...others] : others;
    if (forms.length === 1) {
      const only = forms[0]!;
      spellings = spellings.map((start) => start + only);
      continue;
    }
    const next: string[] = [];
    for (const start of spellings) for (const form of forms) if (next.length < MOST_SPELLINGS) next.push(start + form);
    spellings = next;
  }
  return spellings.filter((spelling) => spelling !== word);
}

/** The saved spelling in the other script whose level `word`, with no row of its own, shows: the one further along. */
export function savedInOtherScript(words: ReadonlyMap<string, Level>, word: string, rank: (level: Level) => number): string | undefined {
  if (words.has(word)) return undefined;
  let found: string | undefined;
  for (const saved of otherSpellings(word)) if (words.has(saved) && (found === undefined || rank(words.get(saved)!) > rank(words.get(found)!))) found = saved;
  return found;
}

/**
 * Chinese words in Traditional and Simplified characters share a level, each saved as printed: what the saved words
 * (vocabulary.ts) need for it, given how levels rank, the saved words of a language and a word's dictionary form.
 */
export function scriptsSharingLevels(
  rank: (level: Level) => number,
  savedOf: (language: string) => ReadonlyMap<string, Level> | undefined,
  formOf: (language: string, word: string) => string,
) {
  const sharedWith = (language: string, words: ReadonlyMap<string, Level> | undefined, word: string) =>
    words && sharesScripts(language) ? savedInOtherScript(words, word, rank) : undefined;
  /**
   * The row a dictionary form's level is kept in: its own, or its spelling's in the other script. Not that spelling
   * when the same change sets it too: a move from one spelling to the other (the language pack writing saved words in
   * the reader's script) sets each where it was asked.
   */
  const rowFor = (language: string, form: string, setTogether: readonly { word: string }[] = []): string => {
    const shared = sharedWith(language, savedOf(language), form);
    return shared === undefined || setTogether.some((entry) => entry.word === shared) ? form : shared;
  };
  return {
    /** The level `form` (a dictionary form with no row of its own) shows from its spelling in the other script, if saved. */
    level(language: string, words: ReadonlyMap<string, Level>, form: string): Level | undefined {
      const saved = sharedWith(language, words, form);
      return saved === undefined ? undefined : words.get(saved);
    },
    /** The saved word whose level the word shows and sets: its dictionary form, or that form's spelling in the other script. */
    levelKey: (language: string, word: string): string => rowFor(language, formOf(language, word)),
    rowFor,
    /** The change with the other-script spellings of its words among the forms whose shown level may have changed. */
    told(change: VocabChange): VocabChange {
      if (change.all || !sharesScripts(change.language)) return change;
      const spellings = change.entries.flatMap((entry) => otherSpellings(entry.word));
      return spellings.length > 0 ? { ...change, forms: [...new Set([...(change.forms ?? []), ...spellings])] } : change;
    },
  };
}
