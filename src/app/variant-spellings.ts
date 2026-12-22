/**
 * A Chinese word printed in a Taiwan variant spelling that the dictionary files under another one (閒逛, filed as
 * 閑逛) is saved as printed since 17 Dec 2026 (#1053). Before, a Traditional-script reader's level, note and practice
 * were kept under the dictionary's spelling, so the page showed the word as new (pat-6). Once the page shows the
 * printed spelling (src/text/analysers/chinese-variants.ts), they move to it: the new row is written before the old
 * one is cleared, a level on both keeps the one further along, and notes on both are joined. Nothing is said: the
 * reader only sees their level again. Moving again finds nothing left under the old spelling, so it is idempotent.
 */
import { notes } from '../notes/notes';
import { joinNotes } from '../notes/store';
import { phraseId, phraseStore, type SavedPhrase } from '../phrases/store';
import { PHRASE_PRACTICE_KEY, PRACTICE_KEY } from '../practice/store';
import { onVariantMet, variantsMet } from '../text/analysers/chinese-variants';
import { primaryLanguage } from '../text/word-key';
import { levelOrder, vocabulary } from '../vocab/vocabulary';
import { moveRecords } from './join-words';

/** "language\tprinted" of the variants already looked at in this session. */
const looked = new Set<string>();

/**
 * The level saved under exactly this spelling: not the one it shows from its spelling in the other script (閒逛 and
 * 閑逛 share one, src/vocab/both-scripts.ts). Looked up rarely, once per variant met.
 */
const rowLevel = (language: string, word: string) => vocabulary.saved(language).find((row) => row.word === word)?.level ?? 0;

/** One word's move from the dictionary's spelling to the printed one. */
async function moveOne(language: string, printed: string, filed: string): Promise<boolean> {
  let moved = false;
  const before = rowLevel(language, filed);
  if (before !== 0) {
    const there = rowLevel(language, printed);
    const keepOld = levelOrder(before) > levelOrder(there);
    if (keepOld) {
      const changed = vocabulary.changedAt(language, filed);
      // The printed spelling's row first: the old one is cleared only once the level is kept here.
      await vocabulary.set(language, [{ word: printed, level: before, ...(changed !== undefined && { changed }) }], { exact: true, dated: true });
    }
    if (rowLevel(language, printed) === (keepOld ? before : there)) {
      const changed = vocabulary.changedAt(language, filed);
      await vocabulary.set(language, [{ word: filed, level: 0, ...(changed !== undefined && { changed }) }], { exact: true, dated: true });
      await moveRecords(language, [{ to: printed, from: [filed], first: keepOld ? filed : printed }], PRACTICE_KEY);
      moved = true;
    }
  }
  if (notes.list(language).some((note) => note.word === filed)) {
    await notes.move(language, filed, printed);
    moved = true;
  }
  if (await movePhrases(language, printed, filed)) moved = true;
  return moved;
}

/** A saved phrase's words with the printed spelling for the dictionary's (its variants' too). */
function withPrinted(row: SavedPhrase, printed: string, filed: string): SavedPhrase {
  const swap = (word: string) => (word === filed ? printed : word);
  const words = row.words.map(swap);
  const next: SavedPhrase = { ...row, id: phraseId(words), words };
  if (row.variants) next.variants = row.variants.map((v) => ({ ...v, words: v.words.map(swap), forms: v.forms.map(swap) }));
  if (row.notSame) next.notSame = [...new Set(row.notSame.map(swap))];
  return next;
}

/** Saved phrases with the word under the dictionary's spelling move to the printed one, the new row written first. */
async function movePhrases(language: string, printed: string, filed: string): Promise<boolean> {
  const rows = phraseStore.list(language).filter((row) => row.words.includes(filed) || row.variants?.some((v) => v.words.includes(filed) || v.forms.includes(filed)));
  for (const row of rows) {
    const next = withPrinted(row, printed, filed);
    const there = next.id === row.id ? null : phraseStore.get(language, next.id);
    if (there) {
      if (levelOrder(there.level) > levelOrder(next.level)) next.level = there.level;
      const note = joinNotes(there.note ?? '', row.note ?? '');
      if (note) next.note = note;
    }
    await phraseStore.put(next);
    if (next.id !== row.id) {
      await phraseStore.remove(language, row.id);
      await moveRecords(language, [{ to: next.id, from: [row.id], first: there && levelOrder(there.level) > levelOrder(row.level) ? next.id : row.id }], PHRASE_PRACTICE_KEY);
    }
  }
  return rows.length > 0;
}

/** Move what was kept under the dictionary's spelling of each variant met to the printed spelling. Returns how many words moved. */
export async function moveVariantSpellings(language: string): Promise<number> {
  if (primaryLanguage(language) !== 'zh') return 0;
  const waiting = [...variantsMet()].filter(([printed]) => !looked.has(`${language}\t${printed}`));
  if (waiting.length === 0) return 0;
  await Promise.all([vocabulary.load(language), notes.load(language), phraseStore.load(language)]);
  let moved = 0;
  for (const [printed, filed] of waiting) {
    looked.add(`${language}\t${printed}`);
    if (await moveOne(language, printed, filed)) moved++;
  }
  return moved;
}

/**
 * Follow the variants the page meets for the language `current()` gives, in the background: a move waits until the
 * page is idle, so that it never holds up a page being drawn. Returns the stop.
 */
export function followVariantSpellings(current: () => string): () => void {
  let waiting = false;
  const later = (run: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(run, { timeout: 2000 }) : setTimeout(run, 200));
  return onVariantMet(() => {
    if (waiting) return;
    waiting = true;
    later(() => {
      waiting = false;
      moveVariantSpellings(current()).catch((error: unknown) => console.error('[hilight] could not move words saved under another variant spelling:', error));
    });
  });
}

/** For tests: forget which variants were looked at. */
export function forgetLookedVariants(): void {
  looked.clear();
}
