/**
 * The test files every pull request runs on GitHub (run.mjs --most-used): the actions readers use most, one entry per
 * action. All the other files run after a merge into dev. A pull request waits for this set, so it stays short: a new
 * test belongs here only when it covers an action below that nothing here covers.
 */
export const MOST_USED = {
  'opening a book, and opening it again': ['start-screen.e2e.mjs', 'storage.e2e.mjs'],
  'reading, turning pages and changing chapter': ['reading.e2e.mjs', 'contents-parts.e2e.mjs', 'chapter-end.e2e.mjs'],
  'going on with the last book from the start page': ['continue-reading.e2e.mjs'],
  'keeping the reading place': ['place.e2e.mjs'],
  'tapping a word and reading its definition': ['low-sheet.e2e.mjs', 'popup.e2e.mjs', 'laptop-word-card.e2e.mjs'],
  'giving a word a level': ['levels.e2e.mjs', 'level-change-shown.e2e.mjs'],
  'going from word to word': ['wordmode.e2e.mjs'],
  'choosing a phrase': ['phrases.e2e.mjs'],
  'practising words': ['practice.e2e.mjs'],
  'sorting words': ['sort.e2e.mjs'],
  'looking through Vocabulary': ['vocab-search.e2e.mjs', 'open-in-vocabulary.e2e.mjs'],
  // In each language with a pack: words looked up there without end once passed every check of a pull request (23 Dec 2026).
  'looking words up with a language pack': ['pack-work-ends.e2e.mjs'],
  'going back from any place': ['back-steps.e2e.mjs'],
  // Each of them watched in every picture from the press to rest.
  'nothing jumps or flashes': ['every-picture.e2e.mjs'],
};

export const mostUsedFiles = () => Object.values(MOST_USED).flat();
