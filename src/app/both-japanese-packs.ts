/**
 * Whether the reader has used both Japanese language packs, and the saved words that Japanese text is then read by, so
 * that a word marked with one pack keeps its level with the other (src/text/analysers/japanese-marked-words.ts). The
 * smaller pack is everyone's first, so a reader who has used the larger one may have words of both. A backup says so
 * too: an iPhone always uses the smaller pack, also for words marked with the larger one on a laptop.
 *
 * The words are listed by the pack that was in use when they were marked, in that order (MarkedWith). The list grows
 * only when the pack is changed or words come from elsewhere, not at every start: words marked with the pack in use
 * show their level without it, and taken in at the next start they could change a page the reader has read.
 */
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import type { JapaneseWordData } from '../text/analysers';
import type { MarkedWith } from '../text/analysers/japanese-both-readings';
import { readByMarkedWords } from '../text/analysers/japanese-marked-words';
import { loadJapaneseByPack, saveJapaneseByPack } from '../vocab/db';
import { vocabulary } from '../vocab/vocabulary';

/** localStorage: "yes" once the larger Japanese pack was in use, here or on the device a backup came from. */
export const BOTH_JAPANESE_PACKS_KEY = 'hilight-both-japanese-packs';

export const cleanBothPacks = (value: unknown): 'yes' | undefined => (value === 'yes' ? 'yes' : undefined);

/** Goes up when a backup says so: Japanese on the page is then read again (analysers.ts). */
export const bothPacksFromBackup = signal(0);

const usedBoth = (): boolean => cleanBothPacks(readStored(BOTH_JAPANESE_PACKS_KEY)) !== undefined;

/** The saved words by pack, as kept on the device, and the pack they were last read with. */
interface WordsByPack {
  pack: JapaneseWordData;
  marked: { pack: JapaneseWordData; words: string[] }[];
}

const isPack = (value: unknown): value is JapaneseWordData => value === 'ipadic' || value === 'sudachi';

async function keptByPack(): Promise<WordsByPack | null> {
  const kept = (await loadJapaneseByPack().catch(() => null)) as Partial<WordsByPack> | null | undefined;
  return isPack(kept?.pack) && Array.isArray(kept.marked) ? { pack: kept.pack, marked: kept.marked } : null;
}

/** The list with the saved words that are not in it yet, as marked with `pack`; words no longer saved are left out. */
function withWordsSavedNow(marked: WordsByPack['marked'], pack: JapaneseWordData): WordsByPack['marked'] {
  const saved = new Set(vocabulary.saved('ja').map(({ word }) => word));
  const listed = new Set(marked.flatMap(({ words }) => words));
  const still = marked.map((some) => ({ ...some, words: some.words.filter((word) => saved.has(word)) }));
  return [...still, { pack, words: [...saved].filter((word) => !listed.has(word)) }].filter(({ words }) => words.length > 0);
}

/**
 * Read Japanese text by the words marked before `pack` came into use, and those that came from elsewhere (`imported`:
 * some just did). Resolves to whether there are any to read it by.
 */
async function readByWords(pack: JapaneseWordData, imported: boolean): Promise<boolean> {
  const firstUse = pack === 'sudachi' && !usedBoth();
  if (firstUse) writeStored(BOTH_JAPANESE_PACKS_KEY, 'yes');
  if (!usedBoth()) return false;
  await vocabulary.load('ja');
  const kept = await keptByPack();
  // Without a list, the words were marked with the smaller pack before the larger one's first use, and else, as far as can be told, with this one.
  const before = kept?.pack ?? (firstUse ? 'ipadic' : pack);
  let marked = kept?.marked ?? [];
  if (!kept || before !== pack || imported) {
    marked = withWordsSavedNow(marked, before);
    await saveJapaneseByPack({ pack, marked } satisfies WordsByPack).catch(() => {});
  }
  readByMarkedWords(marked.map((some): MarkedWith => ({ pack: some.pack, words: new Set(some.words) })), pack);
  return marked.length > 0;
}

/** One at a time: words can come from a backup while the pack starts. */
let reading: Promise<unknown> = Promise.resolve();

export function readByWordsMarkedBefore(pack: JapaneseWordData, imported = false): Promise<boolean> {
  const next = reading.then(() => readByWords(pack, imported));
  reading = next.catch(() => {});
  return next;
}

/** Read Japanese text as the pack does: while it starts, the saved words may be printed forms that are still to be moved (marked-without-pack.ts). */
export const readAsThePackDoes = (): void => readByMarkedWords([], 'ipadic');
