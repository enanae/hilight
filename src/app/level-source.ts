/**
 * What set a word's level, and what moved the popup to another word: told by
 * the code that does it (a tap in actions.ts, the ring in actions.ts, a popup
 * button in DefinitionPopup.tsx, a key in word-mode.ts), since the vocabulary's
 * change does not say. The use record (use-record.ts) counts by it, and a
 * screen reader hears the level ("casa: Learning", announce.ts).
 *
 * A source is told just before the change it belongs to and is used by the next
 * change of one word in the vocabulary within SOURCE_MS; a change with no source
 * told (the vocabulary panel, practice, a whole chapter marked known) has none.
 */
import { levelOf } from '../levels/config';
import { piecesOf } from '../phrases/selection';
import { vocabulary } from '../vocab/vocabulary';
import type { VocabChange } from '../types';
import { say } from './announce';
import { language, levels } from './state';
import { keepReadingOf } from './context-word';

export type LevelSource = 'tap' | 'button' | 'key' | 'ring';
/** How the popup came to show another word: Previous, Next or a line up or down (`step`), or a tap on another word (`tap`). */
export type MoveSource = 'step' | 'tap';

/** A source older than this is not used: the change it was told for did not come (the level was already that one). */
const SOURCE_MS = 2000;

let pendingLevel: { source: LevelSource; printed: string; span: HTMLElement | null; at: number } | null = null;
let pendingMove: { source: MoveSource; at: number } | null = null;

/** A level set with its source told: the word's printed text, its new level, the element it was set on, and the change itself. */
export interface LevelSet {
  source: LevelSource;
  printed: string;
  level: number;
  span: HTMLElement | null;
  change: VocabChange;
}

/** A listener that shows the change in a message the page's live region reads out returns 'said', so it is not said twice. */
type LevelSetListener = (set: LevelSet) => void | 'said';
const listeners = new Set<LevelSetListener>();

/** Tell what is about to set the level of the word `span` (its printed text is what a screen reader hears). */
export function levelSetBy(source: LevelSource, span: HTMLElement | null): void {
  pendingLevel = { source, printed: printedWord(span), span, at: Date.now() };
}

/**
 * Set a word's level with its source told, and forget the source once the level is stored, so that a level that
 * was already the word's (no change follows) does not lend its source to a later change.
 */
export async function setLevelBy(source: LevelSource, span: HTMLElement, set: () => Promise<void>): Promise<void> {
  levelSetBy(source, span);
  // A level given to the word a spelling follows here sticks to the spelling (context-word.ts).
  keepReadingOf(language.peek(), span);
  const told = pendingLevel;
  try {
    await set();
  } finally {
    if (pendingLevel === told) pendingLevel = null;
  }
}

/** Tell what is about to move the popup to another word. */
export function movedBy(source: MoveSource): void {
  pendingMove = { source, at: Date.now() };
}

/** The source told for the move now under way, once; null when none was told. */
export function takeMoveSource(): MoveSource | null {
  const move = pendingMove;
  pendingMove = null;
  return move && Date.now() - move.at < SOURCE_MS ? move.source : null;
}

/** Hear each level set with a source told. Returns a function that stops. */
export function onLevelSet(listener: LevelSetListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The word as printed, from all its pieces (a word split by markup is several spans). */
function printedWord(span: HTMLElement | null): string {
  if (!span) return '';
  return piecesOf([span]).map((piece) => piece.textContent ?? '').join('').trim() || span.dataset.word || '';
}

/** The level's name as the reader wrote it ("Learning"). */
export function levelLabel(level: number): string {
  return levelOf(levels.value, level).name;
}

vocabulary.subscribe((change) => {
  if (change.merged || change.moved || change.all || change.elsewhere || change.entries.length === 0) return;
  const told = pendingLevel;
  pendingLevel = null;
  if (!told || Date.now() - told.at >= SOURCE_MS) return;
  // The word's level as shown now (the first entry is the word set; any others are its forms, cleared).
  const level = change.entries[0]!.level;
  const set = { source: told.source, printed: told.printed, level, span: told.span, change };
  const saidByListener = [...listeners].map((listener) => listener(set)).includes('said');
  if (!saidByListener) say(`${told.printed || change.entries[0]!.word}: ${levelLabel(level)}`);
});
