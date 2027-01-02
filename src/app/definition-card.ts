/** The definition on screen, and the word looked at last. */
import { effect, signal } from '@preact/signals';
import type { Encounter } from './encounters';
import type { DictionaryEntry, LookupResult } from '../types';
import type { Phrase } from './phrase-selection';
import type { SavedPhrase } from '../phrases/db';
import { language } from './language-settings';

/** The word being studied when a word linked from its family or history was tapped, and the tab it was on: Back goes there. */
export interface CameFrom {
  word: string;
  tab: 'family' | 'history';
}

/**
 * How a word came to be opened: by the reader (`reader`), or with a click on it while another word's card was open
 * (`click`); with Next, Previous or a line up or down (`step`); by the panel, which goes on after a mark (`move-on`);
 * or only to show the tip beside the first word a click marked (`tip`, tips.ts), or the panel that the reader arranges
 * (`arrange`).
 */
export type OpenedBy = 'reader' | 'click' | 'step' | 'move-on' | 'tip' | 'arrange';

export interface DefinitionPopup {
  /** What is looked up: the word as saved, its dictionary form when the analyser knows it. */
  word: string;
  /** Where this word's definition was opened the time before, when that was another sentence. */
  lastSeen?: Encounter;
  /** How it came to be opened; absent: by the reader. */
  openedBy?: OpenedBy;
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
const UNASKED: readonly OpenedBy[] = ['move-on', 'tip', 'arrange'];

/** Whether the reader asked for the word: one the panel went on to, or opened for a tip or to arrange the panel, is not looked up. */
export const isAskedFor = (openedBy: OpenedBy = 'reader'): boolean => !UNASKED.includes(openedBy);

export const definition = signal<DefinitionPopup | null>(null);

/** The phrase whose sheet is open, or null. */
export const phrase = signal<Phrase | null>(null);

/** The phrase whose sheet is shown. */
export function shownPhrase(): Phrase | null {
  return phrase.value;
}

/**
 * The word looked at last in the open book, in the book (its definition opened) or in the word list (its sentence
 * opened); Vocabulary opens on it (story W3). Cleared when another book opens.
 */
export const lastLooked = signal<{ language: string; word: string } | null>(null);
effect(() => {
  const shown = definition.value;
  // A word the panel moved on to by itself after a mark is not one the reader looked at: the word marked stays the
  // one Vocabulary opens on (R21: the list opened deep down, on an old word the reader had never chosen).
  if (shown?.word && isAskedFor(shown.openedBy)) lastLooked.value = { language: language.peek(), word: shown.word };
});

/**
 * The reader pressed something on the word card: a card opened unasked (the first-click tip) now counts as looked at,
 * so Vocabulary opens on its word, as for any card the reader opened (nightly screenshots, 22 Dec 2026: Vocabulary
 * opened deep down, on the word of a new laptop reader's first click).
 */
export function cardUsed(): void {
  const shown = definition.peek();
  if (shown?.openedBy === 'tip') lastLooked.value = { language: language.peek(), word: shown.word };
}

/**
 * A word pointed at in the book while Vocabulary is open on a computer (story W5): the list finds it and opens its
 * sentence. A new object each time, so that pointing at the same word again finds it again.
 */
/** `fromCard`: opened from the word panel while reading (WP12): the word's page goes "Back to the book" (button and Escape), closing Vocabulary. */
/** `phraseRow`: a phrase not saved yet, opened on its page from the phrase panel (Ane, 10 Dec); saved only when a level is picked. */
export const vocabularySeek = signal<{ language: string; word: string; phraseId?: string; phraseRow?: SavedPhrase; page?: boolean; fromCard?: boolean; cameFrom?: CameFrom; marking?: true } | null>(null);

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
