/**
 * Every place where a reader types, and the way there, as data, for text-fields.e2e.mjs. tests/text-fields.test.ts
 * fails when a component has a text field that is not named here, so a new one is walked from the day it is written.
 *
 * `component` is the file in src/app that draws the field, `book` the test book opened (the Spanish one when left out),
 * `bookWords` says that words of the book's language are typed there, which the phone must leave as they are typed,
 * and `way` the steps from the reading screen:
 *   { word }                     tap this word of the text
 *   { place }                    open a place from the menu
 *   { press, within, partial }   press the button with this name
 *   { tap }                      press the element with this selector
 *   { inBook }                   press this element of the chapter's first row, which has a shadow root of its own
 */
const LOW_PANEL = '.hl-popup';
const VOCABULARY = '#vocab-panel';
const PRACTICE = '.practice-content';

export const TEXT_FIELDS = [
  { name: 'search in Vocabulary', bookWords: true, component: 'components/SearchField.tsx', field: `${VOCABULARY} .vocab-search`, way: [{ place: 'Vocabulary' }] },
  {
    name: "a list's name",
    component: 'components/vocab/ListFilter.tsx',
    field: '.vt-list-edit input',
    way: [{ place: 'Vocabulary' }, { press: 'Show a list', within: VOCABULARY, partial: true }, { press: 'Animals', within: '.action-menu', partial: true }, { tap: `${VOCABULARY} .vt-more` }, { press: 'Rename this list', within: '.action-menu' }],
  },
  { name: "a new list's name", component: 'components/ListsPicker.tsx', field: '.lists-picker-new input', way: [{ word: 'casa' }, { tap: `${LOW_PANEL} .word-panel-low-lists` }, { press: '+ New list', within: LOW_PANEL }] },
  {
    name: 'a note on a word',
    component: 'components/word-panel/NoteTab.tsx',
    field: `${VOCABULARY} .note-tab-field`,
    way: [{ word: 'casa' }, { press: 'Open in Vocabulary', within: LOW_PANEL }, { press: 'Add a note', within: VOCABULARY }],
  },
  {
    name: 'another word to look up', bookWords: true,
    component: 'components/word-panel/FixTab.tsx',
    field: `${LOW_PANEL} .word-fix-input`,
    way: [{ word: 'casa' }, { press: 'Fix', within: LOW_PANEL }, { press: 'Definition', within: LOW_PANEL, partial: true }, { press: 'If no definition fits, look it up as another word', within: LOW_PANEL, partial: true }],
  },
  {
    name: 'a definition of a phrase',
    component: 'components/word-panel/PhraseDefinition.tsx',
    field: `${VOCABULARY} .definition-box input`,
    way: [{ place: 'Vocabulary' }, { press: 'Phrases', within: `${VOCABULARY} .vt-kind` }, { press: 'No definition (1)', within: VOCABULARY }, { press: 'Add a definition', within: VOCABULARY }],
  },
  {
    name: 'a note in Practice',
    component: 'components/NoteField.tsx',
    field: '.practice-definitions-sheet textarea',
    way: [
      { word: 'casa' },
      { press: 'Learning', within: LOW_PANEL },
      { place: 'Practice' },
      { press: 'Animals', within: PRACTICE, partial: true },
      { tap: '.practice-start' },
      { tap: '.practice-show, .practice-choice' },
      { press: 'Check or fix the definition', within: PRACTICE },
      { press: 'Add a note', within: '.practice-definitions-sheet' },
    ],
  },
  { name: 'search in the reading log', bookWords: true, component: 'components/SearchField.tsx', field: '.diary-search', way: [{ word: 'casa' }, { press: 'Learning', within: LOW_PANEL }, { place: 'Reading log' }] },
  { name: "a book's title", bookWords: true, component: 'components/BookAsRead.tsx', field: '.as-read-field', book: 'messy', way: [{ inBook: '.hl-assumed-change' }] },
  {
    name: "a level's name",
    component: 'components/settings/MarksTab.tsx',
    field: '.level-editor .level-name',
    way: [{ place: 'Settings' }, { press: 'Levels and how they look', within: '.modal', partial: true }, { press: 'Change Learning', within: '.modal' }],
  },
  {
    name: 'a dictionary link',
    component: 'components/settings/DictionaryChoices.tsx',
    field: '.dictionary-link input',
    way: [{ place: 'Settings' }, { press: 'Language', within: '.book-tabs' }, { press: 'Dictionary: Wiktionary', within: '.modal', partial: true }, { press: 'your own dictionary service (one that returns JSON)', within: '.ink-menu', partial: true }],
  },
  {
    name: 'the name of a word panel',
    component: 'components/word-panel/own/PanelName.tsx',
    field: '.panel-name input',
    way: [{ place: 'Word panel' }, { press: 'Panel and text size', within: '.edit-panel-bar' }, { press: 'Next panel', within: '.edit-panel-choices', partial: true }, { press: 'Next panel: Evening', within: '.edit-panel-choices' }, { press: 'Change the name', within: '.edit-panel-choices', partial: true }],
  },
  { name: 'a text to paste', bookWords: true, component: 'components/PastePlace.tsx', field: '.paste-field', way: [{ place: 'Home' }, { press: 'Paste a text' }] },
];

/**
 * What the walks start with, put on a new device before the app is loaded again: a list with a word, a word
 * panel with a name, and a phrase without a definition. Runs in the page.
 */
export async function storeSomethingToRename() {
  localStorage.setItem('hilight-word-lists', JSON.stringify({ es: [{ id: 'animals', name: 'Animals', items: ['casa'], at: 1 }] }));
  const evening = { letters: 1, line: [{ id: 'word', look: 'line' }, { id: 'definition', look: 'line' }], shown: [], rows: [[{ id: 'levels', look: 'name' }]], more: { line: [], shown: [], rows: [] } };
  localStorage.setItem('hilight-word-panel', JSON.stringify({ saved: [{ name: 'Evening', panel: evening }] }));
  await new Promise((resolve, reject) => {
    const open = indexedDB.open('hilight-phrases', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('phrases', { keyPath: ['language', 'id'] }).createIndex('by_language', 'language');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const change = open.result.transaction('phrases', 'readwrite');
      const text = 'la sal del mar';
      change.objectStore('phrases').put({ language: 'es', id: text, text, words: text.split(' '), translation: null, sentence: 'Y la sal del mar en la piel.', book: null, level: 1, saved: '2026-11-30T09:00:00.000Z' });
      change.oncomplete = () => {
        open.result.close();
        resolve();
      };
    };
  });
}
