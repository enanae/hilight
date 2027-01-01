/**
 * Every name HiLight keeps something under that a backup does not hold as a setting, with the reason (launch
 * checklist 1.7). A backup holds the keys in BACKED_UP_KEYS (backed-up-settings.ts); tests/backup-every-key.test.ts fails for a
 * name in the code that is in neither list, so that a new setting cannot be left out of backups by accident.
 *
 * A name ending in "-" stands for every name that starts with it.
 */
export const LEFT_OUT_OF_BACKUP: Readonly<Record<string, string>> = {
  // Held in a backup, but in its own fields rather than as a setting.
  'hilight-vocab': 'the words database: a backup holds its words in `words`',
  'hilight-phrases': 'the phrases database: a backup holds them in `phrases`',
  'hilight-notes': 'the notes database: a backup holds them in `notes`',
  'hilight-library': 'the books database: a backup made for moving holds the books in `books`',

  // About this device or this screen, not about the reader.
  'hilight-analyser-timings': 'how long this device took to start a language pack',
  'hilight-japanese-word-data': 'which Japanese language pack this device downloaded; each device downloads its own',
  'hilight-ref-split': 'the width of the reference pane: the layout of this screen',
  'hilight-vocab-width': 'the width of the Vocabulary column: the layout of this screen',
  'hilight-column-width-': 'the width of a column: the layout of this screen',
  'hilight-low-panel-height': 'the height of the low word panel, measured on this screen',
  'hilight-page-measure': 'how much text fits on this screen, measured again on each device',
  'hilight-book-text-lengths': 'measured again from the book (see text-lengths.ts)',
  'hilight-last-title': 'the book this browser reopens at start: what this device holds',
  'hilight-note-left': 'a note typed as this device’s page was left, until it is stored; a backup holds every stored note',
  'hilight-place-left': 'the place in a book this device’s page was left at, until it is on the shelf; a backup holds every book’s place',
  'hilight-use-record': 'the record of this device’s use, which is about the device (use-record.ts)',
  'hilight-backup-reminder': 'changes counted since this device’s last backup',
  'hilight-in-use': 'whether HiLight is open on this device, to tell when it closed unexpectedly (crash-guard.ts)',
  'hilight-tab-': 'the name of a Web Lock each open tab holds (crash-guard.ts): nothing is stored under it',
  'hilight-practice-copied': 'which old practice records this device’s database holds already (practice/store.ts)',
  'hilight-practice-last': 'the row Practice’s start screen opens on in each language, on this device (TP4)',
  'hilight-practice-size-picked': 'when the size was last picked on this device; the size itself is backed up',
  'hilight-version-seen': 'the version of HiLight that last started on this device (update-copy.ts)',
  'hilight-copies': 'copies of this device’s data from before each update, kept on this device (update-copy.ts)',
  'hilight-backup-under-way': 'a backup being added on this device, kept until all of it is in (backup-under-way.ts)',
  'hilight-practice-paused': 'a practice paused on this device, which goes on there',
  'hilight-sort': 'a sort under way on this device, which goes on there',
  'hilight-read-since-end': 'lookups counted on this device since the last chapter end',
  'hilight-learning-asked': 'whether this device’s start page has asked which language the reader is learning',
  'hilight-learning-chosen': 'when this device’s start page was last answered',
  'hilight-switches': 'the switches last read from the site (remote-switches.ts)',
  'hilight-delete-everything': 'kept for one reload while this device deletes everything',

  // Notes and hints shown once on this device: a new device may show them again.
  'hilight-first-hint': 'whether this device has shown the first-visit hint',
  'hilight-tips': 'the tips this device has shown',
  'hilight-home-screen-note': 'whether this device’s reader put away the note about the Home Screen',
  'hilight-home-screen-invite': 'whether this device has offered adding HiLight to the Home Screen',
  'hilight-keep-data-note': 'whether this device has said that the browser may clear its words',
  'hilight-translation-invite': 'whether this device has offered the translation download',
  'hilight-kept-voices': 'the languages whose newer voice this device’s reader did not want to download; each device downloads its own',
  'hilight-beginner-slip-shown': 'the languages this device has shown the note for beginners in',
  'hilight-new-to': 'the languages whose reader said on this device that they were new to them, which only hides that note',
  'hilight-chapter-end-seen': 'the chapter ends this device has opened, so that a reload shows them as they were',
  'hilight-panel-tap-hint': 'whether this device has shown the hint in the word panel',
  'hilight-told-kept-here': 'whether this device has said where words are kept',
  'hilight-told-known-hidden': 'whether this device has said that Known words were hidden',
  'hilight-told-quieter-screen': 'whether this device has said that the screen changed',
  'hilight-vertical-order-seen': 'whether this device has shown the reading order of vertical text',
  'hilight-next-page-used': 'whether this device’s reader has used the next page button',
  'hilight-hanja-asked': 'the words HiLight asked about on this device, whether to show hanja; the answer is backed up',
  'hilight-last-visit': 'when HiLight was last opened on this device',
  'hilight-title-page': 'turned off only by browser tests written before the title page',

  // One-time moves of this device's own words: each device runs them on the words it holds.
  'hilight-words-before-forms': 'the safety copy (one per language) of words kept before levels moved to dictionary forms',
  'hilight-book-reading-kept': 'whether this device gave its books read before story RK1 their old ticks',
  'hilight-apostrophes-joined': 'the languages whose words this device joined by the first same-word rule',
  'hilight-words-joined': 'the version of the same-word rule this device’s words were last joined by',
  'hilight-levels-given-back': 'the languages whose levels this device gave back',
  'hilight-names-given-back': 'the languages whose names this device gave back',
  'hilight-joined-given-back': 'the languages whose joined words this device gave back',
  'hilight-moved-on-reopening': 'the languages whose levels moved on reopening this device gave back',
  'hilight-thai-words-apart': 'when HiLight split your Thai words in two on this device',
  'hilight-noun-readings': 'the languages whose words this device has checked',
  'hilight-left-on-another-form': 'the languages whose levels left on another form this device has moved',
  'hilight-phrases-in-patterns': 'the list of grammar patterns this device’s saved phrases were last folded into, and the phrases kept apart with Undo, per language',
  'hilight-stronger-marks': 'the earlier key of thicker underlines, read only when hilight-marks-choice is missing',
  'hilight-font-size': 'the size as earlier versions kept it, read only when hilight-text-size is missing',

  // Kept to save asking the dictionary again: each device fills its own.
  'hilight-deleted-definition-sources': 'housekeeping for this device’s definition cache',
  'hilight-fetch-ahead-missed': 'words fetch-ahead found no entry for lately (missed-words.ts)',
  'hilight-particle-verbs': 'verbs with a particle, learned from the dictionary as words are opened',
  'hilight-head-facts-3': 'facts read from the dictionary about each word',
  'hilight-word-histories': 'word histories read from the dictionary (older version)',
  'hilight-word-histories-2': 'word histories read from the dictionary (older version)',
  'hilight-word-histories-3': 'word histories read from the dictionary (older version)',
  'hilight-word-histories-4': 'word histories read from the dictionary',
  'hilight-word-data': 'downloaded language packs, in the browser’s file cache',
  'hilight-dictionaries': 'dictionaries downloaded for looking up words offline, in the browser’s file cache',
  'hilight-data-files': 'word families, grammar tables and word lists kept for offline use, in the browser’s file cache',
  'hilight-book-splits': 'books as a language pack split them, so they open without it, in the browser’s file cache',
  'hilight-translation-data': 'downloaded translation files, in the browser’s file cache',
  'hilight-voice-data': 'downloaded voices for reading aloud, in the browser’s file cache',
  'hilight-app-': 'the app’s own files, in the browser’s file cache',
  'hilight-versions': 'which versions of the app started well on this device, and the languages read here, kept by the service worker',
  'hilight-repaired-': 'a note that this device repaired a damaged database',

  // Changes kept for 30 days so that each can be undone (story KW4). Undo works on this device's words as they were
  // before the change; a restored backup brings the levels themselves, and the restore is itself a change that can be undone.
  'hilight-changes': 'the list of changes that can be undone, about this device’s words',

  // Names that are not storage at all.
  'hilight-words': 'the channel open tabs tell each other about changed words on',
  'hilight-open': 'a mark in the browser’s history while a panel is open',
  'hilight-book': 'the id of the book’s text on the page',
  'hilight-use-record-': 'the name of a downloaded file of this device’s use',
};

/** Whether `name` is left out of backups on purpose, as itself or by a prefix ending in "-". */
export function isLeftOutOfBackup(name: string): boolean {
  if (name in LEFT_OUT_OF_BACKUP) return true;
  return Object.keys(LEFT_OUT_OF_BACKUP).some((prefix) => /-$/u.test(prefix) && name.startsWith(prefix));
}
