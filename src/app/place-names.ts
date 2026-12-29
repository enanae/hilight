/**
 * What the places in the app are called: in the menu, over the place itself, on the button back to it, and on Home. A
 * sentence writes the name out, so that it can be read as a sentence; tests/place-names.test.ts holds Help to the menu.
 */
export const PLACE_NAMES = {
  vocabulary: 'Vocabulary',
  practice: 'Practice',
  sort: 'Sort words',
  text: 'Text',
  wordPanel: 'Word panel',
  contents: 'Contents',
  diary: 'Reading log',
  copies: 'Backups',
  settings: 'Settings',
  help: 'Help',
  home: 'Home',
} as const;

/** Opened from the list of recent books on Home, and not in the menu: the text a reader pastes is opened as a book. */
export const PASTE_PLACE_NAME = 'Paste a text';
