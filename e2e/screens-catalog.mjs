/**
 * The screen states that e2e/screens.mjs captures, shared with tools/screen-library.mjs, which keeps the project's
 * library of current screenshots. [key, file stem, sizes, what it shows]
 */
export const BOTH = ['phone', 'desktop'];

/**
 * Every capture, in order; the number in the file name is the position here, so a
 * state has the same number at both sizes and in every run.
 * [key, file stem, sizes, what it shows]
 */
export const CATALOG = [
  ['upload', 'upload', BOTH, 'The start screen with no book open.'],
  ['reading-top', 'reading-top', BOTH, 'A chapter of running prose at its top, with the chapter banner; about a third of the words on screen known, a few learning.'],
  ['reading-mid', 'reading-mid', BOTH, 'The same chapter further down, mid-chapter, with the same mix of statuses.'],
  ['popup-senses', 'popup-senses', BOTH, 'The definition popup for a word with several senses.'],
  ['popup-inflected', 'popup-inflected', BOTH, 'The popup for an inflected form, showing its dictionary form.'],
  ['popup-name', 'popup-name', BOTH, 'The popup for a word with no entry: "No definition found" and "This is a name".'],
  ['popup-ignored', 'popup-ignored', BOTH, 'The popup after Ignore: what was ignored, and Undo in the place of Ignore.'],
  ['popup-fix', 'popup-fix', BOTH, 'The same word panel on its Fix tab.'],
  ['desk', 'desk', BOTH, "The desk open over the page, from the footline's ⋯."],
  ['shelf', 'shelf', BOTH, "The shelf open under the book's name."],
  ['tip-slip', 'tip-slip', BOTH, 'A tip above the open panel, shown after the reader did something the long way (round A, MA8).'],
  ['what-changed', 'what-changed', BOTH, 'The one card a reader from the old screen sees, once (round 6, 1G).'],
  ['contents', 'contents', BOTH, 'The contents panel.'],
  ['contents-scrolled', 'contents-scrolled', BOTH, 'Contents of the full-size book (17 chapters under the book\'s title) scrolled down its list.'],
  ['vocab-list', 'vocab-list', BOTH, 'The vocabulary panel: the word list.'],
  ['vocab-menu', 'vocab-menu', BOTH, 'The vocabulary panel with its ⋯ menu open (SP4).'],
  ['vocab-frequent', 'vocab-frequent', BOTH, 'The vocabulary panel in Most frequent: how often each word comes up, Known left out.'],
  ['vocab-detail', 'vocab-detail', BOTH, "The vocabulary panel showing a word, opened from its row."],
  ['vocab-filter', 'vocab-filter', BOTH, 'The vocabulary panel with only Learning shown.'],
  ['vocab-bottom', 'vocab-bottom', BOTH, 'The well-used reader\'s Vocabulary scrolled halfway down: the top bar and the level row stay put.'],
  ['settings', 'settings', BOTH, 'Settings, each tab and each page one step in, from its top to its end, one capture per screenful.'],
  ['help', 'help', BOTH, 'Help, from the top to the end, one capture per screenful.'],
  ['word-data-question', 'word-data-question', BOTH, 'The question whether to download the Japanese language pack, on opening the Japanese book.'],
  ['review', 'review', BOTH, 'The word-by-word mode, started from Review and moved on four words with Next: the word in focus and its definition with the moves.'],
  ['review-marked', 'review-marked', BOTH, 'The word-by-word mode after 2 (desktop) or the Learning button (phone): the word marked, the definition still on it.'],
  ['toast-undo', 'toast-undo', BOTH, 'The message line after "Mark known" (the K key): the first word and the count, with "See N".'],
  ['toast-backup', 'toast-backup', BOTH, 'The backup reminder, a card at the chapter\'s end: 260 words changed and no backup for over a week (stories KW14, MA6).'],
  ['toast-notice', 'toast-notice', BOTH, 'A notice: the word-by-word mode went back into the previous chapter.'],
  ['toast-error', 'toast-error', BOTH, 'An error, shown in place in Backups: a file that is not a backup was chosen.'],
  ['ja-horizontal', 'ja-horizontal', BOTH, 'Japanese, read horizontally.'],
  ['ja-vertical', 'ja-vertical', BOTH, 'Japanese with vertical text on.'],
  ['ja-vertical-popup', 'ja-vertical-popup', BOTH, 'A definition popup in vertical text.'],
  ['zh-downloading', 'zh-downloading', BOTH, 'Chinese: the loading page while the language pack downloads.'],
  ['zh-reading', 'zh-reading', BOTH, 'Chinese reading, with the word data in use.'],
  ['zh-popup', 'zh-popup', BOTH, "A Chinese popup with pinyin and the local dictionary's lines."],
  ['ar-reading', 'ar-reading', BOTH, 'Arabic reading, right to left.'],
  ['ar-contents', 'ar-contents', BOTH, 'The contents panel of the Arabic book.'],
  ['reference-empty', 'reference-empty', ['desktop'], 'The reference pane open beside the book, no file in it.'],
  ['reference-book', 'reference-book', ['desktop'], 'The reference pane with an epub open in it.'],
  ['footline-320', 'footline-320', ['phone'], 'Reading at 320 × 640, to see the footline at its narrowest.'],
  ['focus-footline', 'focus-footline', ['desktop'], 'The footline focused from the keyboard (focus ring).'],
  ['focus-dialog', 'focus-dialog', ['desktop'], 'A dialog (Help) opened from the keyboard, with the focus inside it.'],
  ['ar-vocab', 'ar-vocab', BOTH, 'The vocabulary panel of the Arabic book: the words run right to left.'],
  ['levels-settings', 'levels-settings', BOTH, 'Settings → Try on your book → Marks with the default levels.'],
  ['levels-settings-four', 'levels-settings-four', BOTH, 'Marks with four levels: unknown underlined, Learning tinted, "Useful nouns" in a custom colour as coloured text, known plain.'],
  ['levels-reading', 'levels-reading', BOTH, 'Reading with those four levels, words at each of them.'],
  ['levels-popup', 'levels-popup', BOTH, 'The popup\'s status control with four levels.'],
  ['levels-review', 'levels-review', BOTH, 'The word-by-word mode with four levels: the level buttons and the counts.'],
  ['levels-vocab', 'levels-vocab', BOTH, 'The vocabulary panel\'s filters with four levels (chips).'],
  ['levels-six-reading', 'levels-six-reading', BOTH, 'Reading with six levels (the most): underline, tint, coloured text in several colours.'],
  ['levels-six-review', 'levels-six-review', BOTH, 'The word-by-word mode with six levels: the level buttons and the counts on one screen.'],
  ['levels-six-settings', 'levels-six-settings', BOTH, 'Marks with six levels.'],
  ['levels-ja', 'levels-ja', BOTH, 'Japanese, horizontal, with six levels.'],
  ['levels-ja-vertical', 'levels-ja-vertical', BOTH, 'Japanese, vertical text, with six levels.'],
  ['practice-start', 'practice-start', BOTH, 'Practice: the start screen, from the vocabulary panel, with "casa", "hablaba" and "era" saved as learning, "era" missed twice lately.'],
  ['practice-front', 'practice-front', BOTH, 'Practice: a card that asks to pick the definition, with three to pick from.'],
  ['practice-revealed', 'practice-revealed', BOTH, 'Practice: the same card with a wrong definition picked.'],
  ['practice-remember', 'practice-remember', BOTH, 'Practice: a card that asks to remember the definition, hidden until a tap.'],
  ['practice-remember-shown', 'practice-remember-shown', BOTH, 'Practice: the same card with its definition shown.'],
  ['practice-definitions', 'practice-definitions', BOTH, 'Practice: the Definitions sheet open over that card, from its Check or fix the definition button.'],
  ['practice-reverse', 'practice-reverse', BOTH, 'Practice: a card that asks to remember the word, the definition above the sentence with the word blanked.'],
  ['practice-end', 'practice-end', BOTH, "Practice: the session's end."],
  ['practice-moves-end', 'practice-moves-end', BOTH, 'Practice: the end of a session that moved levels, with Learning, Familiar and Known: casa up to Familiar, hablar down to Learning, era up to Known.'],
  ['practice-moves-end-2', 'practice-moves-end-2', BOTH, 'The same end screen scrolled to its end: era up to Known.'],
  ['practice-moves-setting', 'practice-moves-setting', BOTH, 'Settings, Practice: the Practice tick boxes, with "Let Practice move words between levels" ticked.'],
  ['aa-sheet', 'aa-sheet', BOTH, "The Text sheet open from the desk: text size, colour scheme, line spacing, the page behind it."],
  ['aa-sheet-changed', 'aa-sheet-changed', BOTH, 'The same after two steps larger and Sepia: the page behind changed while the sheet is open.'],
  ['start-returning', 'start-returning', BOTH, 'The start page of a reader with a book: Your books, Vocabulary and Practice, Go on reading (SP4).'],
  ['start-links', 'start-links', BOTH, "The start screen's Vocabulary and Practice links."],
  ['start-vocab', 'start-vocab', BOTH, 'The vocabulary panel opened from the start screen, no book open.'],
  ['start-practice', 'start-practice', BOTH, 'Practice opened from the start screen, no book open.'],
  ['start-paste', 'start-paste', BOTH, 'Paste a text, opened from the start screen: the empty box, Paste and Start reading.'],
  ['popup-keys', 'popup-keys', BOTH, 'The word-by-word mode at the first word of chapter 2 after P: the line saying the chapter starts, and on desktop the key hint.'],
  ['panel-recall', 'panel-recall', BOTH, 'Story R7: a Learning word met again opens on Recall: a few words from where it was met before, and Show definition.'],
  ['panel-recall-shown', 'panel-recall-shown', BOTH, 'The same after Show definition, in the low line.'],
  ['panel-meanings', 'panel-meanings', BOTH, "The word panel's Fix step, Definition: the definitions to pick from, the one shown marked."],
  ['popup-loading', 'popup-loading', BOTH, 'The definition popup while its lookup runs: grey bars in the room of a typical entry.'],
  ['phrase-sheet', 'phrase-sheet', BOTH, 'Three words selected by sliding a finger along the line (desktop: a mouse drag): tinted on the page, and their low panel with the translation.'],
  ['panel-low', 'panel-low', BOTH, 'The low word panel, the only word panel since 10 Dec: one line (the word, its dictionary form, the definition), its buttons, the levels and ‹ Close ›; on a laptop, the card beside the word.'],
  ['panel-low-marked', 'panel-low-marked', BOTH, "The low panel after a mark has moved it on, the panel's height unchanged."],
  ['layers-reading', 'layers-reading', ['desktop'], 'Laptop layers: the page with nothing open, a paper card on the desk.'],
  ['layers-menu', 'layers-menu', ['desktop'], 'Laptop layers: the menu open from the footline.'],
  ['layers-text', 'layers-text', ['desktop'], 'Laptop layers: Text open.'],
  ['layers-contents', 'layers-contents', ['desktop'], 'Laptop layers: Contents open, a card beside the book.'],
  ['layers-sort', 'layers-sort', ['desktop'], 'Laptop layers: Sort open.'],
  ['layers-vocab', 'layers-vocab', ['desktop'], 'Laptop layers: Vocabulary open on its list.'],
  ['layers-vocab-word', 'layers-vocab-word', ['desktop'], 'Laptop layers: a word opened from the Vocabulary list, two cards in the column.'],
  ['layers-settings', 'layers-settings', ['desktop'], 'Laptop layers: Settings open.'],
  ['layers-settings-inner', 'layers-settings-inner', ['desktop'], 'Laptop layers: one step into Settings (Text).'],
  ['layers-practice', 'layers-practice', ['desktop'], 'Laptop layers: Practice open.'],
  ['layers-word', 'layers-word', ['desktop'], 'Laptop layers: the word card at a word.'],
  // The well-used reader with the full-size book (fixtures/full-book.mjs): how places look with real amounts of data.
  ['full-start', 'full-start', BOTH, 'The start page of a well-used reader, just restored from a backup: the full-size book and its progress.'],
  ['full-reading', 'full-reading', BOTH, 'The full-size book open where the reader left it, in chapter 9, words in five levels.'],
  ['full-contents', 'full-contents', BOTH, 'Contents of the full-size book at its top.'],
  ['full-vocab', 'full-vocab', BOTH, "Vocabulary of a reader with 4,000 words, 120 phrases and notes, as it opens."],
  ['full-word-page', 'full-word-page', BOTH, "A word's page, opened from its row in that Vocabulary."],
  ['full-practice', 'full-practice', BOTH, 'Practice as it opens for that reader, with words due.'],
  ['full-sort', 'full-sort', BOTH, "Sort as it opens in the full-size book."],
  ['sort-card', 'sort-card', BOTH, "Sort's first word card in the full-size book."],
  ['full-history', 'full-history', BOTH, 'The Reading log with two months of reading: an earlier page to read again, the chapters compared, and the days.'],
  ['earlier-page', 'earlier-page', BOTH, 'One of the hardest pages, read again from the Reading log, with nothing marked.'],
  ['earlier-page-shown', 'earlier-page-shown', BOTH, 'The same page after Show what I looked up, with a word pressed.'],
  ['starter-sort', 'starter-sort', ['phone'], "Sort's first word card in the Spanish starter book, a real story (for the GitHub page)."],
  ['phrase-marked', 'phrase-marked', BOTH, 'A phrase the reader has marked, opened again from the page: the phrase in its level, its definition or a definition under each word, and its buttons.'],
  // The ends of a chapter and a book, and the places one step inside (lib/steps-scenes.mjs).
  ['title-page', 'title-page', ['phone'], 'The title page of a starter book, before its first paragraph.'],
  ['chapter-end', 'chapter-end', ['phone'], 'The end of a chapter: the words still unknown, and the next chapter.'],
  ['chapter-end-asking', 'chapter-end-asking', ['phone'], 'The same after Mark them Known: the question whether to do it.'],
  ['book-end', 'book-end', ['phone'], 'The end of the book.'],
  ['word-lists', 'word-lists', ['phone'], 'The word panel with Add to your lists open.'],
  ['word-splits', 'word-splits', ['phone'], 'The word panel at Fix, Word splits: where the word starts and ends.'],
  ['word-define', 'word-define', ['phone'], 'The page of a word opened from the book, at Define.'],
  ['word-context', 'word-context', ['phone'], 'The page of a word at Context: its sentences in the book.'],
  ['word-forms', 'word-forms', ['phone'], 'The page of a word at Forms.'],
  ['word-family', 'word-family', ['phone'], 'The page of a word at Family.'],
  ['vocab-select', 'vocab-select', ['phone'], 'Vocabulary while words are being selected.'],
  ['vocab-select-level', 'vocab-select-level', ['phone'], 'The choice of a level for the selected words.'],
];

/** The file a state is saved as: its place in the catalog, its stem, and the part for a state taken in several screenfuls. */
export function catalogFileName(key, part) {
  const i = CATALOG.findIndex(([k]) => k === key);
  if (i < 0) throw new Error(`no catalog entry ${key}`);
  return `${String(i + 1).padStart(2, '0')}-${CATALOG[i][1]}${part ? `-${part}` : ''}.png`;
}

/**
 * The states among `keys` that the catalog takes at `size` (phone or desktop) and that `results` says nothing about:
 * neither a picture nor a reason for having none. A scene that ends early without an error leaves these behind.
 */
export function statesUnaccountedFor(keys, size, results) {
  const accounted = new Set(results.map((r) => r.key));
  return CATALOG.filter(([key, , sizes]) => keys.includes(key) && sizes.includes(size) && !accounted.has(key)).map(([key]) => key);
}
