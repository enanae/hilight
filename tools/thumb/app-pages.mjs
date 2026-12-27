/**
 * Every page and card of the app, with the task a reader usually does there: what `node tools/thumb-ranking.mjs` ranks.
 *
 * A task starts with the page or card open, and ends when the reader has done what they came for. A press names the
 * button as it is called in the app and the picture it was measured in; without a picture it is the page's own. Pages
 * of the same kind end in the same way, so that they can be compared: where a reader has to close a page to read on,
 * closing is part of the task.
 *
 * How often a reader does each task is a judgement. HiLight counts nothing of the kind.
 */

/** How often a task is done, with the number each stands for: times on a day with half an hour of reading. */
export const HOW_OFTEN = {
  all: { name: 'All the time', times: 30 },
  many: { name: 'Many times a day', times: 10 },
  few: { name: 'A few times a day', times: 3 },
  day: { name: 'About once a day', times: 1 },
  week: { name: 'About once a week', times: 1 / 7 },
  seldom: { name: 'Seldom', times: 1 / 60 },
};

const from = (picture, button) => ({ picture, button });
const CLOSE = 'Close';
const BACK_TO_SETTINGS = 'Settings';

/** A word pressed and held, and the finger moved along the line to the end of the phrase. */
const SELECT_PHRASE = { name: 'hold a word and slide to the end of the phrase', at: [75, 262], to: [160, 262], w: 60, h: 28, holdMs: 500 };
const WORD_IN_LIST = (y) => ({ name: 'a word in the list', at: [120, y], w: 361, h: 50 });

const settingsPage = (id, name, task, picture, presses, often = 'seldom') => ({ id, name, group: 'Settings', often, task, picture, presses });

export const PAGES = [
  // ── Reading ──
  { id: 'reading', name: 'The page of the book', group: 'Reading', often: 'all', task: 'Scroll on through one screen of text', picture: 'full-reading', presses: ['scroll', 'scroll'] },
  { id: 'word-panel', name: 'Word panel', group: 'Reading', often: 'all', task: 'Choose Learning, then Next word', picture: 'panel-low', presses: ['Learning', 'Next word'] },
  { id: 'phrase-panel', name: 'Phrase panel', group: 'Reading', often: 'few', task: 'Select a phrase, choose Learning, close', picture: 'phrase-sheet', presses: [SELECT_PHRASE, 'Learning', CLOSE] },
  { id: 'fix', name: 'Fix, with the list of definitions', group: 'Reading', often: 'day', task: 'Choose another definition for a word, close', picture: 'popup-senses', presses: [from('panel-low', 'Fix'), from('popup-fix', 'Definition'), 'household', CLOSE] },
  { id: 'splits', name: 'Fix, with where the word starts and ends', group: 'Reading', often: 'week', task: 'Split a word in two, close', picture: 'word-splits', presses: [from('panel-low', 'Fix'), from('popup-fix', 'Word splits'), 'Split between c', { button: 'Split', exact: true }, CLOSE] },
  { id: 'lists', name: 'Add to your lists', group: 'Reading', often: 'week', task: 'Put a word on a list, go on to the next word', picture: 'word-lists', presses: [from('panel-low', 'Add to your lists'), '+ New list', 'Next word'] },
  { id: 'menu', name: 'Menu', group: 'Reading', often: 'few', task: 'Open the menu and choose Vocabulary', picture: 'desk', presses: [from('full-reading', 'Menu'), 'Vocabulary'] },
  { id: 'books', name: 'Your books, behind the name of the book', group: 'Reading', often: 'week', task: 'Change to another book', picture: 'shelf', presses: [from('full-reading', 'La casa'), 'Cuentos'] },
  { id: 'contents', name: 'Contents', group: 'Reading', often: 'week', task: 'Go to another chapter', picture: 'full-contents', presses: ['X. La escalera'] },
  { id: 'text', name: 'Text', group: 'Reading', often: 'week', task: 'Make the text two steps larger, close', picture: 'aa-sheet', presses: ['Larger text', 'Larger text', CLOSE] },
  { id: 'chapter-end', name: 'End of a chapter', group: 'Reading', often: 'day', task: 'Mark the rest Known, go on to the next chapter', picture: 'chapter-end', presses: ['Mark them Known', 'Mark them Known', 'Go on to'] },
  { id: 'book-end', name: 'End of the book', group: 'Reading', often: 'seldom', task: 'Go on to choose the next book', picture: 'book-end', presses: ['Choose your next book'] },
  { id: 'title-page', name: 'Title page of a book', group: 'Reading', often: 'seldom', task: 'Start reading', picture: 'title-page', presses: ['Start reading'] },

  // ── Home ──
  { id: 'first-visit', name: 'Home, on the first visit', group: 'Home', often: 'seldom', task: 'Start with a free book', picture: 'upload', presses: ['Start with a free book'] },
  { id: 'home', name: 'Home', group: 'Home', often: 'day', task: 'Continue reading', picture: 'full-start', presses: ['Continue reading'] },
  { id: 'paste', name: 'Paste a text', group: 'Home', often: 'week', task: 'Paste a text and start reading it', picture: 'start-paste', presses: ['Paste', 'Start reading'] },

  // ── Vocabulary ──
  { id: 'vocabulary', name: 'Vocabulary, the list of words', group: 'Vocabulary', often: 'day', task: 'Scroll once and open a word', picture: 'full-vocab', presses: ['scroll', WORD_IN_LIST(470)] },
  { id: 'vocabulary-select', name: 'Vocabulary, with several words selected', group: 'Vocabulary', often: 'week', task: 'Select three words and change their level', picture: 'vocab-select', presses: [from('vocab-menu', 'More'), from('vocab-menu', 'Select'), 'donde', 'tenía', 'vivía', 'Give them a level', from('vocab-select-level', 'Learning'), from('vocab-select-level', 'Save')] },
  { id: 'word-definition', name: 'Page of a word, Define', group: 'Vocabulary', often: 'day', task: 'Change the level, go back to the book', picture: 'word-define', presses: ['Known', 'Back to'] },
  { id: 'word-context', name: 'Page of a word, Context', group: 'Vocabulary', often: 'week', task: 'Go to a sentence in the book', picture: 'word-context', presses: ['Context', 'Open in book'] },
  { id: 'word-forms', name: 'Page of a word, Forms', group: 'Vocabulary', often: 'week', task: 'Look at the forms, go back to the book', picture: 'word-forms', presses: ['Forms', 'Back to'] },
  { id: 'word-family', name: 'Page of a word, Family', group: 'Vocabulary', often: 'week', task: 'Open a related word', picture: 'word-family', presses: ['Family', 'contigo'] },
  { id: 'word-note', name: 'Page of a word, with a note', group: 'Vocabulary', often: 'week', task: 'Open the note to write in it (the typing is not counted)', picture: 'word-define', presses: ['Add a note'] },
  { id: 'reading-log', name: 'Reading log', group: 'Vocabulary', often: 'week', task: 'Scroll once, sort the words from a day', picture: 'full-history', presses: ['scroll', 'Sort these words'] },

  // ── Practice and Sort ──
  { id: 'practice-start', name: 'Practice, first page', group: 'Practice and Sort', often: 'day', task: 'Start a round', picture: 'full-practice', presses: ['Warm up with'] },
  {
    id: 'practice-recognise', name: 'Practice card, choose the definition', group: 'Practice and Sort', often: 'many', task: 'Choose a definition, then Next', picture: 'practice-front',
    ways: [['1 pocket', 'Next Enter'], ['2 kitchen', 'Next Enter'], ['3 house', 'Next Enter']],
  },
  {
    id: 'practice-remember', name: 'Practice card, remember the definition', group: 'Practice and Sort', often: 'many', task: 'Show the definition, then Knew it (Did not know one time in four)', picture: 'practice-remember-shown',
    ways: ['Knew it', 'Knew it', 'Did not know', 'Knew it'].map((answer) => [from('practice-remember', 'Show the definition'), answer]),
  },
  {
    id: 'practice-produce', name: 'Practice card, remember the word', group: 'Practice and Sort', often: 'few', task: 'Show the word, then Knew it (Did not know one time in four)', picture: 'practice-reverse',
    ways: ['Knew it', 'Knew it', 'Did not know', 'Knew it'].map((answer) => ['Show the word', from('practice-remember-shown', answer)]),
  },
  { id: 'practice-definitions', name: 'Practice, change the definition', group: 'Practice and Sort', often: 'week', task: 'Choose another definition, close', picture: 'practice-definitions', presses: [from('practice-remember-shown', 'Check or fix'), 'household', CLOSE] },
  { id: 'practice-end', name: 'Practice, end of a round', group: 'Practice and Sort', often: 'day', task: 'Close', picture: 'practice-end', presses: [CLOSE] },
  { id: 'sort-start', name: 'Sort words, first page', group: 'Practice and Sort', often: 'week', task: 'Start a round', picture: 'full-sort', presses: ['Sort 5 words'] },
  {
    id: 'sort-card', name: 'Sort card', group: 'Practice and Sort', often: 'few', task: 'Know it, or Not sure one time in three', picture: 'sort-card',
    ways: [['Know it→'], ['←Not sure'], ['Know it→']],
  },

  // ── Settings ──
  settingsPage('settings', 'Settings, first page (Reading)', 'Choose Left hand, close', 'settings-1', ['Left hand', CLOSE]),
  settingsPage('settings-page', 'Page and text', 'Choose dark colours, close', 'settings-3', ['AaDark', CLOSE]),
  settingsPage('settings-opening', 'Opening a word', 'Turn one choice on, close', 'settings-6', ['After I tap', CLOSE]),
  settingsPage('settings-marking', 'Marking words', 'Choose Go to the next word, close', 'settings-8', ['Go to the next word', CLOSE]),
  settingsPage('settings-levels', 'Levels and how they look', 'Scroll down and add a level', 'settings-11', ['scroll', '+ Add a level']),
  settingsPage('settings-practice', 'Practice settings', 'Choose 10 new words a day, close', 'settings-12', ['10', CLOSE]),
  settingsPage('settings-language', 'Language settings', 'Open the list of languages for this book', 'settings-14', ['Book language']),
  settingsPage('settings-data', 'Data settings', 'Back up, close', 'settings-15', ['Back up now', CLOSE], 'week'),
  settingsPage('settings-move', 'Move to another device', 'Back up, close', 'settings-17', ['Back up now', CLOSE]),
  settingsPage('settings-restore', 'Restore from backup', 'Choose a backup file', 'settings-18', ['Choose a backup file']),
  settingsPage('settings-backup-options', 'Backup options', 'Turn the reminder off, close', 'settings-19', [{ button: 'INPUT', exact: true }, CLOSE]),
  settingsPage('settings-storage', 'Storage on this phone', 'Remove a book, close', 'settings-20', ['Remove', CLOSE]),
  settingsPage('settings-privacy', 'Privacy', 'Scroll through it, go back', 'settings-24', ['scroll', 'scroll', 'scroll', BACK_TO_SETTINGS]),
  settingsPage('settings-reset', 'Reset or delete', 'Open Words in this book', 'settings-28', ['Words in this book']),

  // ── Help ──
  { id: 'help', name: 'Help', group: 'Help', often: 'seldom', task: 'Open What the marks mean', picture: 'help-1', presses: ['What the marks mean'] },
  { id: 'help-keyboard', name: 'Help, the other tabs', group: 'Help', often: 'seldom', task: 'Open Your words, scroll twice, close', picture: 'help-1', presses: ['Your words', 'scroll', 'scroll', CLOSE] },
];

/** What a press is called for people, where the button's own words belong to the test book or say too little. */
export const PRESS_NAMES = {
  scroll: 'scroll once',
  'La casa': 'the name of the book, at the top',
  Cuentos: 'the other book',
  'X. La escalera': 'the chapter',
  household: 'the definition',
  '1 pocket': 'the first definition',
  '2 kitchen': 'the second definition',
  '3 house': 'the third definition',
  'Next Enter': 'Next',
  'Split between c': 'between two letters',
  'Mark them Known': 'Mark them Known, and once more to confirm',
  donde: 'the first word',
  tenía: 'the second word',
  vivía: 'the third word',
  contigo: 'the related word',
  'Warm up with': 'Warm up with 5 words',
  'Check or fix': 'Check or fix the definition',
  'Back to': 'Back to the book',
  'Know it→': 'Know it',
  '←Not sure': 'Not sure',
  AaDark: 'Dark',
  'After I tap': 'After I tap Show definition',
  'Book language': 'the language of the book',
  INPUT: 'the tick box',
  Settings: 'Back to Settings',
  Remove: 'Remove the book',
  '+ Add a level': 'Add a level before Known',
  'Go on to': 'Go on to the next chapter',
};
