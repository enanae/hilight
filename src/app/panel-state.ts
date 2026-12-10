/**
 * What the word panel keeps while it is open (stories R5 and Q11):
 *
 * - the tab picked, which stays picked while the panel shows the same word and goes back to the first slot for a
 *   new word or when the panel closes (Ane, 6 Dec);
 * - the message on its top row after a level change ("pescado: Learning", with Undo).
 */
import { effect, signal } from '@preact/signals';
import { vocabulary } from '../vocab/vocabulary';
import { KNOWN, UNKNOWN, type Level } from '../types';
import { offPath } from './level-order';
import { coverLearning, definition, language, type DefinitionPopup } from './state';
import { phrase } from '../phrases/selection';
import { clearPopupUndo, popupUndo } from './popup-undo';

/**
 * The tab slots of a word's panel: Here (or Recall, for a Learning word), Definitions, Forms, Note and Fix (story FX1).
 * A phrase's panel has the first four, named Here (or Recall), Words, Also seen and Note; with Fix picked it shows Here.
 */
export type WordTab = 'here' | 'meanings' | 'forms' | 'note' | 'fix' | 'family' | 'history';

export const wordTab = signal<WordTab>('here');

/**
 * One step inside the word panel (a Fix tool open from the Fix list): while set, the panel's last row is "‹ Fix" and
 * Close in place of ‹ Close › (round E, story CF3).
 */
export const panelStepBack = signal<{ label: string; name: string; onBack(): void } | null>(null);

/**
 * Fix pressed in a phone's low word panel (Ane, 10 Dec: it opened inside the old page, with its tabs and levels): Fix
 * is then a step of its own, with "‹ Back" and Close, and so is the definition list its "does not fit" row opens. Set
 * while that step (or a view it opened) shows; cleared when the panel closes, a new word opens or the sheet goes low.
 */
export const fixStep = signal(false);

/**
 * The definitions were opened from Fix's Definition row: under them, "None fit? Look it up as another word" opens
 * Fix's dictionary form tool (Ane, 10 Dec: one way in to correct a definition, not two). Cleared with the tab.
 */
export const definitionsFromFix = signal(false);

/** The Fix tool to open on next, rather than the Fix list: set by "Look it up as another word" under the definitions. */
export const fixOpensOn = signal<'form' | null>(null);

/**
 * Set for the next word the panel opens: it keeps the size the sheet had, as the same word opened again does. For a
 * step to another word (Previous, Next, a line up or down, a level that moves on): a sheet the reader pulled up for
 * focus stays up while they step, and the buttons just pressed stay under the finger (edge paths, motion finding 5:
 * it dropped 371 px to low in one frame). For a phrase made one word (story FX6), which comes back where the phrase
 * was (iPhone check, 6 Dec: it dropped to low). A tap on a word on the page still opens it low.
 */
export const keepSheetSizeOnce = { next: false };

/**
 * The message on the panel's top row (round A, story MA1): what was just done, "pescado: Learning", and the way back
 * when there is one. It stays until the reader's next step in the panel (story MA9): another mark replaces it, and
 * closing the panel or tapping another word on the page takes it away. The panel moving on by itself after a mark,
 * and ‹ or › inside it, keep it, so that the word just marked can still be undone from the next one.
 */
export interface HeaderNote {
  text: string;
  undo?: () => void;
  /** What the line says once undone (undoneMessage), when the note knows better than its text does. */
  undone?: string;
}

export const headerNote = signal<HeaderNote | null>(null);

export function showHeaderNote(note: HeaderNote): void {
  clearPopupUndo();
  headerNote.value = note;
}

export function clearHeaderNote(): void {
  headerNote.value = null;
}

/** The reader's next step outside the panel's own buttons (a tap on another word on the page): the message goes. */
export function clearPanelMessage(): void {
  clearHeaderNote();
  clearPopupUndo();
}

// One message at a time: an action's undo offered in the panel takes the level message's place.
effect(() => {
  if (popupUndo.value) headerNote.value = null;
});

// Closing the panel forgets both: the next word opens on the first slot, with its word class. Going from a word to
// a phrase (or back) keeps the tab picked: a phrase's panel has the same four slots (story R12).
effect(() => {
  if (definition.value !== null || phrase.value !== null) return;
  wordTab.value = 'here';
  fixStep.value = false;
  definitionsFromFix.value = false;
  clearHeaderNote();
});

// A new word opens on its first slot too (Ane, 6 Dec: swiping a new word's low panel up showed the Note tab picked
// on the word before). The tab picked stays only while the panel shows the same word in the text: a fix that changes
// what it is looked up as ("era" followed as "ser") keeps the reader on Fix.
let tabWord: string | null = null;
effect(() => {
  const shown = definition.value;
  const word = shown ? wordInText(shown) : null;
  if (word === null || word === tabWord) return;
  tabWord = word;
  fixStep.value = false;
  definitionsFromFix.value = false;
  if (wordTab.peek() !== 'here') wordTab.value = 'here';
});

/** The word as it stands in the text: its printed form between its neighbours, else what is looked up. */
function wordInText(shown: DefinitionPopup): string {
  const context = shown.context;
  return context ? [context.before, context.printed, context.after].join('\u0000') : shown.word;
}

/**
 * Story R7: the word whose panel opened on Recall, its definition covered, and whether Show has uncovered it. Decided
 * once as the word opens, so that marking a word while its panel is open never covers its definition.
 */
export const recall = signal<{ word: string; anchor: DOMRect; shown: boolean } | null>(null);

/** Whether a word at this level opens covered: a level between unknown and known, on the path. */
export function coversLevel(level: Level): boolean {
  return level !== UNKNOWN && level !== KNOWN && !offPath.peek().has(level);
}

effect(() => {
  const popup = definition.value;
  const open = recall.peek();
  if (!popup) {
    recall.value = null;
    return;
  }
  // The same word, still open (its entry arrived, a level was set): as it was.
  if (open && open.word === popup.word && open.anchor === popup.anchor) return;
  const covered = coverLearning.peek() && coversLevel(vocabulary.level(language.peek(), popup.word));
  recall.value = covered ? { word: popup.word, anchor: popup.anchor, shown: false } : null;
});

/** Show uncovers the definition: the first tab shows Here. */
export function showRecalled(): void {
  const open = recall.peek();
  if (open) recall.value = { ...open, shown: true };
}

// Another tab picked: the definitions are no longer the ones Fix opened.
effect(() => {
  if (wordTab.value !== 'meanings' && definitionsFromFix.peek()) definitionsFromFix.value = false;
});
