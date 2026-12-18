/**
 * One key for one action, everywhere (Ane, 17 Dec: "ignore should have the same key both for sort and in the word
 * pane"). The word panel, Sort, Practice and Vocabulary read their keys from here, so that an action that is offered
 * in two places is pressed the same way in both: Ignore is I in the word panel and in Sort, Previous is P beside a
 * word and in a Practice session, ← and → say "not yet" and "I know it" in Sort and in Practice alike.
 *
 * The reading screen's own keys (shortcuts.ts: T Contents, S Sort, L Practice...) open places; they are not in this map,
 * since they work only while no word is open, as the keys of a mode do.
 *
 * Each key is written as aria-keyshortcuts names it: a letter in capitals, "ArrowLeft", "Space". `dataKey` gives the
 * name a button carries for Sort's keys (sort-keys.ts keyName: letters in lower case).
 */
export const ACTION_KEYS = {
  /** The next word (word panel, Sort's level cards). */
  next: 'N',
  /** The word before, or the card before in Practice. */
  previous: 'P',
  /** Ignore a word: a name, or a word in another language. */
  ignore: 'I',
  /** Undo the last change. */
  undo: 'Z',
  /** Translate the sentence (word panel), the sentence's English as Practice's hint. */
  translate: 'T',
  /** Fix the word, or check or fix the definition in Practice. */
  fix: 'F',
  /** Listen to the word. */
  listen: 'L',
  /** Open the word in Vocabulary. */
  vocabulary: 'V',
  /** Show the whole phrase the word is part of. */
  wholePhrase: 'W',
  /** Add the word to the reader's lists. */
  lists: '+',
  /** Not sure yet, did not know (Sort's Not sure, Practice's Did not know). */
  notKnown: 'ArrowLeft',
  /** Know it (Sort's Know it, Practice's Knew it). */
  known: 'ArrowRight',
  /** Switch Next and Previous between every word and only the highlighted words (word-mode.ts highlightedOnly). */
  highlightedOnly: 'M',
  /** Show what is hidden on a card: the definition in Sort, the answer in Practice. */
  show: 'Space',
  /** Close the word panel or a phrase's sheet. */
  close: 'Escape',
} as const;

export type Action = keyof typeof ACTION_KEYS;

/** The name a button carries in data-key for Sort's keys: letters in lower case, as keyName gives them. */
export function dataKey(action: Action): string {
  const key = ACTION_KEYS[action];
  return key.length === 1 ? key.toLowerCase() : key;
}

/** Whether a keydown's key is the key of `action` (a letter in either case). */
export function isActionKey(key: string, action: Action): boolean {
  const own = ACTION_KEYS[action];
  if (own === 'Space') return key === ' ';
  return own.length === 1 ? key.toLowerCase() === own.toLowerCase() : key === own;
}

/** The key as a button's hint shows it: ← and → for the arrows, esc for Escape, as a Mac's keyboard prints it. */
export function keyLabel(action: Action): string {
  const key = ACTION_KEYS[action];
  return key === 'ArrowLeft' ? '←' : key === 'ArrowRight' ? '→' : key === 'Escape' ? 'esc' : key;
}
