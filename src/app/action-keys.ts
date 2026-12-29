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
  /** Not sure yet, did not know (Sort's Unknown, Practice's Did not know and I don’t know). */
  notKnown: 'ArrowLeft',
  /** Know it (Sort's Known, Practice's Knew it). */
  known: 'ArrowRight',
  /** Switch Next and Previous between every word and the Unknown and highlighted words (word-mode.ts stopAtKnown). */
  everyWord: 'M',
  /** Show what is hidden on a card: the definition in Sort, the answer in Practice. */
  show: 'Space',
  /** Close the word panel or a phrase's sheet. */
  close: 'Escape',
} as const;

export type Action = keyof typeof ACTION_KEYS;

/**
 * A second key that does the same. A and D stand for ← and → wherever a left hand on the letters would have to reach
 * for them (Ane, 27 Dec): Unknown and Known in Sort, and the words beside the open one (arrowKeyOf). + has no key of its own on a Czech, Hungarian or Hindi keyboard, nor on a Japanese one
 * that types kana (27 Dec), and a browser does not tell which keyboard it is: C, as in collect, is there on all of them.
 */
export const SECOND_KEYS = { lists: 'C', notKnown: 'A', known: 'D' } as const;

type TwoKeyAction = keyof typeof SECOND_KEYS;

/** Both keys of an action that has two, as aria-keyshortcuts lists them: "ArrowLeft A". */
export const bothShortcuts = (action: TwoKeyAction): string => `${ACTION_KEYS[action]} ${SECOND_KEYS[action]}`;

/** Both keys of an action that has two, to read: "← or A". */
export const bothKeys = (action: TwoKeyAction, between = ' or '): string => `${keyLabel(action)}${between}${SECOND_KEYS[action]}`;

/** The name a button carries in data-key for Sort's keys: letters in lower case, as keyName gives them. */
export function dataKey(action: Action): string {
  const key = ACTION_KEYS[action];
  return key.length === 1 ? key.toLowerCase() : key;
}

/**
 * Whether a key belongs to typing with an input method (Japanese, Chinese, Korean): Enter that picks the characters,
 * arrows that move through the candidates, Escape that cancels them. No shortcut, list key or Done acts on it (red team
 * 21 Dec: ↓ to pick a candidate in Vocabulary's search went into the list). Safari ends the typing just before its
 * Enter's keydown and reports keyCode 229 for it.
 */
export function isComposing(event: { isComposing?: boolean; keyCode?: number }): boolean {
  return event.isComposing === true || event.keyCode === 229;
}

/**
 * The signs that a keyboard without Latin letters has where a US keyboard has a letter, by the place of the key. A Hebrew
 * keyboard has ' on the key of W. Not every sign can be taken so: Dvorak has , there, and its W is on another key.
 */
const SIGN_FOR_LETTER: Readonly<Record<string, string>> = { KeyW: "'" };

/** Whether a key types something of another alphabet: a letter, or a vowel sign of its own (Thai ื, Hindi ू). */
function isOtherAlphabet(key: string, code: string): boolean {
  if (/[a-z]/iu.test(key)) return false;
  return /[\p{L}\p{M}]/u.test(key) || SIGN_FOR_LETTER[code] === key;
}

/**
 * The key pressed, as the shortcuts name it: a letter or a vowel sign of another alphabet (Russian т, Greek, Turkish ı,
 * Thai ื) stands for the Latin letter on the same key, so that N, P, Z and the rest work on any keyboard (red team 21
 * Dec, L5; Thai, Hindi and Hebrew, 27 Dec). A Latin letter is taken as typed, so that a French or Dvorak keyboard keeps
 * its own layout. A key of an input method's typing is "Process", as browsers name it, which no shortcut uses.
 */
export function keyOf(event: Pick<KeyboardEvent, 'key'> & { code?: string; isComposing?: boolean; keyCode?: number }): string {
  if (isComposing(event)) return 'Process';
  const { key, code = '' } = event;
  if (key.length !== 1 || !isOtherAlphabet(key, code)) return key;
  const latin = /^Key([A-Z])$/u.exec(code)?.[1];
  return latin ? (key === key.toLocaleUpperCase() && key !== key.toLocaleLowerCase() ? latin : latin.toLowerCase()) : key;
}

/** Whether a keydown's key is the key of `action`, or its second one (a letter in either case). */
export function isActionKey(key: string, action: Action): boolean {
  const own = ACTION_KEYS[action];
  const second = action in SECOND_KEYS ? SECOND_KEYS[action as TwoKeyAction] : null;
  if (second !== null && key.toUpperCase() === second) return true;
  if (own === 'Space') return key === ' ';
  return own.length === 1 ? key.toLowerCase() === own.toLowerCase() : key === own;
}

/** The key pressed, as keyOf gives it, with A as the left arrow and D as the right one. */
export function arrowKeyOf(event: Parameters<typeof keyOf>[0]): string {
  const key = keyOf(event);
  if (isActionKey(key, 'notKnown')) return ACTION_KEYS.notKnown;
  return isActionKey(key, 'known') ? ACTION_KEYS.known : key;
}

/** The key as a button's hint shows it: ← and → for the arrows, esc for Escape, as a Mac's keyboard prints it. */
export function keyLabel(action: Action): string {
  const key = ACTION_KEYS[action];
  return key === 'ArrowLeft' ? '←' : key === 'ArrowRight' ? '→' : key === 'Escape' ? 'esc' : key;
}
