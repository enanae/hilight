/**
 * What the places in the app are called: in the menu, over the place itself, on the button back to it, and on Home. A
 * sentence writes the name out, so that it can be read as a sentence; tests/place-names.test.ts holds Help to the menu.
 */
export const PLACE_NAMES = {
  vocabulary: 'Vocabulary',
  practice: 'Practice',
  sort: 'Sort words',
  text: 'Text',
  contents: 'Contents',
  diary: 'Reading log',
  copies: 'Backups',
  paste: 'Paste a text',
  settings: 'Settings',
  help: 'Help',
  home: 'Home',
} as const;
