/**
 * Words marked while a language's pack is not in use (Japanese, Korean, Chinese: still loading, turned off, not
 * downloaded). They are saved as printed ("먹었어요"), and with the pack the page asks for the dictionary form (먹다),
 * so the mark was gone once the pack was in use: saved words were moved to their dictionary forms only the first time a
 * pack started (analysers.ts). Now the moment of the first such mark is kept per language, and the words marked from
 * then on are moved when the pack starts next.
 *
 * Only those: a dictionary form is not always its own answer when the pack reads it alone (날, "day", is read as 나,
 * "I"; 94 of the 1,501 words of the Korean starter book, 22 Dec 2026), so moving every saved word each time would
 * take levels from words that have the right one. For the same reason a backup says which languages its words were
 * moved in, and another device does not move them again.
 */
import { packsHeld } from '../big-workers';
import { readStored, writeStored } from '../storage';
import { slicePauses } from '../reader/slices';
import { hasAnalyser, normalizeWord, tokenize, wordKey } from '../text/tokenizer';
import type { Level, WordLevel } from '../types';
import { planConversion } from '../vocab/convert';
import { vocabulary } from '../vocab/vocabulary';
import { OFFERED } from '../languages/all';
import { needsLanguagePack } from '../languages/words';

/** localStorage: per language, when the first word was marked without the pack since saved words were last moved, { "ko": 1797950000000 }. */
export const MARKED_WITHOUT_PACK_KEY = 'hilight-marked-without-pack';
/** localStorage: the languages whose saved words were moved to the pack's dictionary forms; Chinese by script (zh-tw, zh-cn). */
export const CONVERTED_KEY = 'hilight-analysers-converted';

const PACKED = OFFERED.map(({ code }) => code).filter(needsLanguagePack);

/** The language of an entry in the list of languages moved (zh-tw is zh). */
const languageOf = (entry: string): string => entry.split('-')[0]!;

function parsed(key: string): unknown {
  try {
    return JSON.parse(readStored(key) ?? 'null') as unknown;
  } catch {
    return null;
  }
}

/** The stored moments, cleaned of anything else; undefined when nothing is left. */
export function cleanMarkedWithoutPack(value: unknown): Record<string, number> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const kept = Object.entries(value).filter((entry): entry is [string, number] => PACKED.includes(entry[0]) && Number.isFinite(entry[1]));
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

/** The stored list of languages moved, cleaned of anything else; undefined when nothing is left. */
export function cleanConverted(value: unknown): string[] | undefined {
  const kept = Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string' && PACKED.includes(languageOf(entry))) : [];
  return kept.length > 0 ? kept : undefined;
}

export const convertedLanguages = (): string[] => cleanConverted(parsed(CONVERTED_KEY)) ?? [];
const moments = (): Record<string, number> => cleanMarkedWithoutPack(parsed(MARKED_WITHOUT_PACK_KEY)) ?? {};

/** When the first word was marked without the pack, if one was. */
export const markedWithoutPackSince = (language: string): number | undefined => moments()[language];

/** The words marked without the pack are moved now. */
export function forgetMarkedWithoutPack(language: string): void {
  const { [language]: since, ...rest } = moments();
  if (since !== undefined) writeStored(MARKED_WITHOUT_PACK_KEY, JSON.stringify(rest));
}

vocabulary.subscribe(({ language, entries, elsewhere, imported }) => {
  // A pack held back (the visit after HiLight closed unexpectedly) gives its kept words only: a word marked where the
  // text was split the simpler way is moved once the pack is back on, as one marked without it.
  if (!PACKED.includes(language) || elsewhere || imported || (hasAnalyser(language) && !packsHeld())) return;
  if (!entries.some(({ level }) => level !== 0) || markedWithoutPackSince(language) !== undefined) return;
  // A little before now: the words' own dates were taken a moment ago.
  writeStored(MARKED_WITHOUT_PACK_KEY, JSON.stringify({ ...moments(), [language]: Date.now() - 1000 }));
});

/** The saved words marked without the pack, from the moment kept. */
export function wordsMarkedSince(language: string, since: number): WordLevel[] {
  return vocabulary.saved(language).filter(({ word }) => (vocabulary.changedAt(language, word) ?? 0) >= since);
}

/** Kana only: what follows a verb's or an adjective's stem in Japanese (通っていた is 通 + っていた). */
const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;

/**
 * The stem a word printed with endings starts with, as the browser cut it: 通 of 通っていた, 見え of 見えた, where the
 * pack reads the whole as one word (通る, 見える) whose dictionary form starts with that stem too. Kana must follow,
 * so that 日 is not taken for 日本.
 */
function stemOf(text: string, form: string, printed: ReadonlySet<string>): string | null {
  for (let cut = text.length - 1; cut > 0; cut--) {
    const stem = text.slice(0, cut);
    if (!KANA_ONLY.test(text.slice(cut))) return null;
    if (printed.has(stem) && form.startsWith(stem) && form !== stem) return stem;
  }
  return null;
}

/**
 * The dictionary form the book gives each of these printed words most often: what the reader marked, read in its
 * sentence ("좋아해요" is 좋아하다, alone 좋다). A word the pack never gives on its own may be the stem of one it does
 * give (stemOf): the browser cut Japanese verbs from their endings, and the reader marked the stem (24 Dec 2026).
 */
async function formsInBook(printed: ReadonlySet<string>, language: string, blocks: readonly string[]): Promise<Map<string, string>> {
  const counts = new Map<string, Map<string, number>>();
  const stems = new Map<string, Map<string, number>>();
  const count = (into: Map<string, Map<string, number>>, word: string, form: string) => {
    const forms = into.get(word) ?? new Map<string, number>();
    into.set(word, forms.set(form, (forms.get(form) ?? 0) + 1));
  };
  const pause = slicePauses();
  for (const block of blocks) {
    await pause();
    for (const token of tokenize(block, language)) {
      if (!token.isWord) continue;
      const word = normalizeWord(token.text, language);
      if (printed.has(word)) {
        count(counts, word, wordKey(token, language));
        continue;
      }
      const form = wordKey(token, language);
      const stem = stemOf(word, form, printed);
      if (stem !== null) count(stems, stem, form);
    }
  }
  // Only a word the pack never gives on its own goes by the words it starts.
  for (const [stem, forms] of stems) if (!counts.has(stem)) counts.set(stem, forms);
  return new Map([...counts].map(([word, forms]) => [word, [...forms].reduce((most, form) => (form[1] > most[1] ? form : most))[0]]));
}

/** Where the words marked without the pack belong: as the book reads them, else as the pack reads them alone. Words that stay are left out. */
export async function planMarkedWithoutPack(words: WordLevel[], language: string, blocks: readonly string[]): Promise<{ from: WordLevel; to: string }[]> {
  const inBook = await formsInBook(new Set(words.map(({ word }) => word)), language, blocks);
  const read = words.flatMap((from) => (inBook.has(from.word) ? [{ from, to: inBook.get(from.word)! }] : []));
  const alone = planConversion(words.filter(({ word }) => !inBook.has(word)), language);
  return [...read.filter(({ from, to }) => to !== from.word), ...alone];
}

/** At most this many of the pack's words make one word marked without it (第一章 is 第一 + 章, 小明 is 小 + 明). */
const MOST_PIECES = 4;

/**
 * Where the pack splits a word marked without it, the text it is printed as there: it stays one word, as the reader
 * saw it and marked it. Chinese is split by the browser while the pack is on its way, and the pack splits otherwise:
 * 第一章 is 第一 + 章 with it, and the mark was gone from the page. Only runs of whole words of the pack are named, with
 * nothing between them, so that no word of the pack is cut.
 */
export async function splitByThePack(words: readonly WordLevel[], language: string, blocks: readonly string[]): Promise<string[]> {
  const wanted = new Set(words.map(({ word }) => word).filter((word) => [...word].length > 1));
  const printed = new Set<string>();
  if (wanted.size === 0) return [];
  const pause = slicePauses();
  for (const block of blocks) {
    await pause();
    const tokens = tokenize(block, language);
    for (let start = 0; start < tokens.length; start++) {
      let key = '';
      let text = '';
      for (let end = start; end < Math.min(tokens.length, start + MOST_PIECES); end++) {
        const token = tokens[end]!;
        if (!token.isWord) break;
        key += wordKey(token, language);
        text += token.text;
        if (end > start && wanted.has(key)) printed.add(text);
      }
    }
  }
  return [...printed];
}

/** The level changes that move the words: where several meet on one dictionary form, the level given last stays. */
export function entriesMovingTo(plan: readonly { from: WordLevel; to: string }[], language: string): WordLevel[] {
  const when = (word: string) => vocabulary.changedAt(language, word) ?? 0;
  const given = new Map<string, { level: Level; at: number }>();
  for (const { from, to } of plan) {
    const before = given.get(to) ?? { level: vocabulary.level(language, to), at: when(to) };
    given.set(to, before.level === 0 || when(from.word) >= before.at ? { level: from.level, at: when(from.word) } : before);
  }
  return [...plan.map(({ from }) => ({ word: from.word, level: 0 as Level })).filter(({ word }) => !given.has(word)), ...[...given].map(([word, { level }]) => ({ word, level }))];
}

/**
 * A backup was opened: where all the words here in a language came with it, what it says of them holds here too. One
 * from before 22 Dec 2026 says only whether its reader used the pack; words here before it are gone through as before.
 */
export function takeInPackWords(words: readonly { language: string; word: string }[], given: Record<string, unknown>): void {
  const used = given.analysers as Record<string, unknown> | undefined;
  const moved = cleanConverted(given.wordsMovedToPack) ?? ['ja', 'ko'].filter((code) => used?.[code] === 'yes');
  const since = cleanMarkedWithoutPack(given.markedWithoutPack) ?? {};
  for (const language of PACKED) {
    if (convertedLanguages().some((entry) => languageOf(entry) === language)) continue;
    const fromFile = new Set(words.filter((row) => row.language === language).map((row) => row.word));
    if (fromFile.size === 0 || !vocabulary.saved(language).every(({ word }) => fromFile.has(word))) continue;
    // Chinese words were moved per script: a reader who read in both has both (zh-cn, zh-tw), and each holds here.
    const entries = moved.filter((code) => languageOf(code) === language);
    if (entries.length > 0) writeStored(CONVERTED_KEY, JSON.stringify([...convertedLanguages(), ...entries]));
    const first = since[language];
    if (first !== undefined) writeStored(MARKED_WITHOUT_PACK_KEY, JSON.stringify({ ...moments(), [language]: first }));
  }
}
