/**
 * What each thing HiLight keeps track of tells the app, sorted by hand. scan.mjs finds them in the code; this file
 * says which question of a reader's each one answers. build.mjs puts the two together into docs/app-state.md.
 *
 * A question has:
 * - `ask`: the question in plain words.
 * - `kept`: what holds the answer: a value in memory ("app/shelf.ts#shelf"), or a name on the device ("hilight-book").
 *   A name that ends in "*" stands for every name that starts so.
 * - `agree`: whether two of them can give different answers: 'fault' (they can, and a reader is given the wrong one),
 *   'fixed' (they could until the date in `since`), 'open' (they can, and nobody has decided whether that is right),
 *   'meant' (they can, and that is right) or 'one' (there is one answer).
 * - `how`: how the answers can differ, or why they can't.
 * - `notices`: what a reader would notice when they do.
 * - `home`: the one place that is to give the answer. `done`: it does already.
 */

/** @typedef {{ ask: string, kept: string[], agree: 'fault' | 'fixed' | 'open' | 'meant' | 'one', since?: string, how: string, notices?: string, home: string, done?: true }} Question */

const SETTINGS_HOME = 'src/kept-setting.ts reads, stores and follows every setting; the file of each setting says what it is at first.';

/** @type {Question[]} */
export const QUESTIONS = [
  {
    ask: 'Which book does Continue reading open?',
    kept: ['app/shelf.ts#shelf', 'app/shelf.ts#removedFromShelf', 'app/language-settings.ts#learningChosenAt', 'hilight-learning-chosen'],
    agree: 'fixed',
    since: '25 Dec 2026',
    how: 'The start page looked for the last book in the language it was about, and that language did not change for a book left on its first page. The list of books was also not in the order they were last open.',
    notices: 'Continue reading opened another book than the one just closed.',
    home: 'src/app/last-book.ts: the book open last, unless the reader picked another language after it.',
    done: true,
  },
  {
    ask: 'Which language is the open book read in?',
    kept: ['app/language-settings.ts#language', 'app/language-settings.ts#defaultBookLanguage', 'app/book-words-move.ts#bookWordsQuestion', 'app/book-words-move.ts#bookWordsAnswer', 'hilight-lang', 'hilight-book-languages', 'hilight-default-lang'],
    agree: 'fixed',
    since: '25 Dec 2026',
    how: 'The language in use was stored on its own, apart from the book. When HiLight was closed while a second book was opening, the first book came back in the second one’s language.',
    notices: 'A Spanish book came back as Japanese, with a question about the Japanese language pack.',
    home: 'The book on the shelf says its language, or the reader’s own choice for that book does; the language in use follows them.',
    done: true,
  },
  {
    ask: 'What has the reader chosen in Settings?',
    kept: [
      'app/reading-settings.ts#fontSize', 'app/reading-settings.ts#lineSpacing', 'app/reading-settings.ts#justify', 'app/reading-settings.ts#levels', 'app/reading-settings.ts#showLastSeen',
      'app/reading-settings.ts#coverLearning', 'app/reading-settings.ts#chineseReadingStyle', 'app/reading-settings.ts#showsWordParts', 'app/reading-settings.ts#showsHanja', 'app/reading-settings.ts#theme',
      'app/bottom-bar.ts#bottomBarShows', 'app/bottom-bar.ts#bottomBarKnown', 'app/top-strip.ts#topStrip', 'app/gesture-scheme.ts#gestureScheme', 'app/level-ring.ts#clickChangesLevel', 'app/mark-strength.ts#chosenStrongerMarks',
      'app/mark-strength.ts#deviceWantsMoreContrast', 'app/read-past.ts#readPastKnown', 'app/word-mode.ts#stopAtKnown', 'app/word-mode.ts#moveAfterMark', 'app/word-sheet.ts#definitionShown', 'app/word-sheet.ts#readingHand',
      'app/backup-settings.ts#backupRemind', 'app/backup-settings.ts#backupNotes', 'app/backup-settings.ts#backupTimes', 'app/level-names.ts#kept', 'dictionary/settings.ts#fetchAheadSetting', 'app/sort.ts#sortSize',
      'practice/settings.ts#practicePhrases', 'practice/settings.ts#sessionSize', 'practice/settings.ts#sizePickedAt', 'practice/settings.ts#chosenStartSteps', 'practice/settings.ts#practiceMovesLevels',
      'sound/settings.ts#soundsOn', 'sound/settings.ts#vibrationOn', 'sound/settings.ts#readsAloud', 'sound/settings.ts#listenVoiceChoice', 'app/tips.ts#state',
      'hilight-text-size', 'hilight-font-size', 'hilight-line-spacing', 'hilight-justify', 'hilight-levels', 'hilight-mark-unknown', 'hilight-last-seen', 'hilight-test-learning-words', 'hilight-chinese-reading', 'hilight-word-parts',
      'hilight-show-hanja', 'hilight-theme', 'hilight-bottom-bar', 'hilight-bottom-bar-known', 'hilight-top-strip', 'hilight-touch-gestures', 'hilight-tap-changes-level', 'hilight-marks-choice', 'hilight-stronger-marks',
      'hilight-read-past-known', 'hilight-word-mode-all-words', 'hilight-word-mode-move-on', 'hilight-word-sheet-definition', 'hilight-reading-hand', 'hilight-backup-remind', 'hilight-backup-notes', 'hilight-backup-times',
      'hilight-level-names', 'hilight-fetch-ahead', 'hilight-sort-size', 'hilight-practice-phrases', 'hilight-practice-size', 'hilight-practice-size-picked', 'hilight-practice-start-steps', 'hilight-practice-moves-levels',
      'hilight-sounds', 'hilight-vibration', 'hilight-read-aloud', 'hilight-listen-voice', 'hilight-tips', 'hilight-first-hint',
    ],
    agree: 'fixed',
    since: '25 Dec 2026',
    how: 'Each tab read the settings once, as it opened, and stored its own afterwards. With HiLight open in two tabs, a change in one was not seen in the other.',
    notices: 'A level added in one tab was gone after a level was renamed in the other.',
    home: SETTINGS_HOME,
    done: true,
  },
  {
    ask: 'Which chapters has the reader read, and which way is a book in columns read?',
    kept: ['app/book-reading.ts#bookReading', 'app/book-direction.ts#bookDirections', 'hilight-book-reading', 'hilight-book-directions'],
    agree: 'fixed',
    since: '25 Dec 2026',
    how: 'Every book’s chapters are stored in one piece. A tab that had not seen what another tab stored put its own piece in its place.',
    notices: 'With two books open in two tabs, chapters read in one lost their ticks in Contents.',
    home: SETTINGS_HOME,
    done: true,
  },
  {
    ask: 'What has the reader written about a word, and which phrases are saved?',
    kept: ['notes/store.ts#notesVersion', 'phrases/store.ts#phrasesVersion', 'hilight-notes', 'hilight-phrases'],
    agree: 'fixed',
    since: '25 Dec 2026',
    how: 'Each tab held the notes and phrases it had read as it opened. Words and practice answers were already told to the other tabs; notes and phrases were not.',
    notices: 'A note written in one tab was written over from the other, and a backup saved there left out the newest phrases.',
    home: 'The database holds them; src/other-tabs.ts tells the other tabs what was stored.',
    done: true,
  },
  {
    ask: 'Is a second tab’s copy of the reading log, a half-done sort or a paused practice up to date?',
    kept: ['app/diary.ts#sittings', 'app/diary.ts#currentSitting', 'app/sort.ts#sort', 'hilight-diary', 'hilight-sort', 'hilight-sorted', 'hilight-practice-paused'],
    agree: 'open',
    how: 'Each tab reads the log and the half-done sort once, as it opens. A tab writes only its own sittings, so none is lost, but it shows the others only when it is opened again. There is one half-done sort on the device: the tab that sorted last keeps its own.',
    notices: 'The reading log in one tab lacks what was just read in another; a sort left half done in one tab can be replaced by one in the other.',
    home: 'The log: told to the other tabs as notes are. The half-done sort: not decided.',
  },
  {
    ask: 'Which script are Chinese words saved in, and which Japanese language pack is used?',
    kept: ['app/reading-settings.ts#chineseVariant', 'app/reading-settings.ts#japaneseWordData', 'hilight-chinese-variant', 'hilight-japanese-word-data'],
    agree: 'open',
    how: 'These two are not followed by the other tabs, because a change moves every saved Chinese word, or downloads a pack, and two tabs would do it at once.',
    notices: 'After a change in one tab, words marked in the other are saved in the script chosen before, until that tab is opened again.',
    home: 'src/kept-setting.ts, once the work that follows a change is done by one tab only.',
  },
  {
    ask: 'Where in the book is the reader?',
    kept: ['app/kept-place.ts#keptPlace', 'app/back-to-place.ts#chosenEntry', 'reader/page-turns.ts#pageTurns', 'hilight-book-positions', 'hilight-library', 'hilight-book-text-lengths', 'hilight-page-measure'],
    agree: 'fixed',
    since: '25 Dec 2026',
    how: 'The place is stored twice: at once in a small list of places, and a moment later with the book on the shelf. src/app/edition-places.ts prefers the list. While a chapter was loading, no place was stored, and closing the book stopped the loading.',
    notices: 'A reader who picked a chapter in Contents and went Home before it was shown came back to the place before.',
    home: 'src/app/edition-places.ts for reading it and src/app/reading-place.ts for storing it, the chapter picked included (savePlaceOnLeaving).',
    done: true,
  },
  {
    ask: 'Which book is open?',
    kept: ['app/what-is-open.ts#shownBook', 'app/what-is-open.ts#verticalShown', 'app/what-is-open.ts#rtlShown', 'app/what-is-open.ts#readingScreen', 'app/shelf.ts#openOnShelf', 'app/opening.ts#opening', 'app/open-failure.ts#openFailure', 'hilight-last-title', 'hilight-book', 'hilight-vocab'],
    agree: 'open',
    how: 'The reader knows which book is on screen, the shelf which one it keeps it as, and the device which one to open again. The device has one answer for all tabs, so going Home in one tab changes what a reload opens in the other. The shelf’s answer stays on the closed book until another is opened, and each place that asks compares the two itself.',
    notices: 'A tab with a book open shows the start page after a reload, when Home was pressed in another tab.',
    home: 'One answer in src/app/shelf.ts, "the open book and what it is kept as", that is empty when no book is open.',
  },
  {
    ask: 'Which panel, sheet or dialog is open?',
    kept: [
      'app/what-is-open.ts#panel', 'app/what-is-open.ts#modal', 'app/what-is-open.ts#referenceOpen', 'app/what-is-open.ts#dialogStepBack', 'app/what-is-open.ts#settingsReturn', 'app/what-is-open.ts#vocabFilter',
      'app/what-is-open.ts#practiceSource', 'app/what-is-open.ts#practiceRoundWords', 'app/what-is-open.ts#practiceAnswerHidden', 'app/light-surfaces.ts#deskOpen', 'app/light-surfaces.ts#shelfOpen', 'app/light-surfaces.ts#textSheetOpen',
      'app/light-surfaces.ts#bookAsReadOpen', 'app/light-surfaces.ts#homeScreenHowOpen', 'app/diary.ts#diarySitting', 'app/definition-card.ts#vocabularySeek', 'app/copies.ts#copyQuestion', 'app/copies.ts#changeShown', 'app/toasts.ts#changedList',
      'app/book-as-read.ts#choosingEdge', 'app/analyser-state.ts#analyserQuestion', 'app/analysers.ts#wordListQuestion', 'app/components/InkPill.tsx#openPill', 'app/components/practice/PracticeFrame.tsx#frameIsDialog',
      'app/components/frame/frame-place.ts#columnPlace', 'app/components/frame/frame-place.ts#frameCloseIsMain', 'app/components/vocab/PanelTapHint.tsx#closed', 'hilight-open',
    ],
    agree: 'open',
    how: 'Eight separate values say that something is open. src/app/what-is-open.ts keeps the panel and the dialog from being open together; the sheets are closed one by one by each place that opens something else.',
    notices: 'No fault found so far. A new screen that forgets to close one of the others would lie over it.',
    home: 'src/app/what-is-open.ts: one list of what is open, with one way to open and one way to close. The thread "Make the reading page’s code easier to change" makes this move.',
  },
  {
    ask: 'Which word or phrase card is open, and on which page?',
    kept: [
      'app/definition-card.ts#definition', 'app/definition-card.ts#lastLooked', 'app/phrase-selection.ts#phrase', 'app/panel-state.ts#wordTab', 'app/panel-state.ts#panelStepBack', 'app/panel-state.ts#fixStep', 'app/panel-state.ts#definitionsFromFix',
      'app/panel-state.ts#fixOpensOn', 'app/panel-state.ts#headerNote', 'app/panel-state.ts#recall', 'app/word-mode.ts#wordModeNote', 'app/context-word.ts#followedHere', 'app/level-ring.ts#levelRing', 'app/side-panel.ts#cardBeside', 'app/foot-margin.ts#lowPanelHeight', 'hilight-low-panel-height',
    ],
    agree: 'open',
    how: 'The word card and the phrase card are two values, and the page of the word card is five more that are put back one by one.',
    notices: 'No fault found so far.',
    home: 'src/app/panel-state.ts: one value for the card and its page. The thread "Make the reading page’s code easier to change" makes this move.',
  },
  {
    ask: 'Which language is the reader learning?',
    kept: ['app/language-settings.ts#learningLanguage', 'app/language-settings.ts#learningAsked', 'hilight-learning', 'hilight-learning-asked'],
    agree: 'meant',
    how: 'It is kept apart from the open book’s language, so that opening one book in another language does not change what the start page is about. The start page follows the last book when no other language was picked after it.',
    home: 'src/app/last-book.ts (languageInProgress) for the start page.',
    done: true,
  },
  {
    ask: 'Which level does a word have, and who gave it?',
    kept: [
      'app/vocabulary-version.ts#vocabularyVersion', 'app/vocabulary-version.ts#settledVocabularyVersion', 'app/word-levels.ts#removedLevelAt', 'vocab/changes.ts#changesVersion', 'vocab/marked-by.ts#markedByVersion', 'vocab/quick-marks.ts#quickMarksVersion',
      'app/chapter-end.tsx#markedHere', 'hilight-changes', 'hilight-quick-marks', 'hilight-words', 'hilight-shown-forms', 'hilight-forms-left',
    ],
    agree: 'one',
    how: 'The database holds the words. Every tab is told what another tab stored.',
    home: 'src/vocab/vocabulary.ts.',
    done: true,
  },
  {
    ask: 'What has the reader corrected about a word or a book?',
    kept: ['app/corrections.ts#corrections', 'app/sense-picks.ts#picks', 'app/book-titles.ts#titles', 'app/form-tables.ts#formTablesOff', 'app/forms-apart.ts#formsLeftVersion', 'vocab/not-for-me.ts#notForMeVersion', 'hilight-corrections', 'hilight-sense-picks', 'hilight-book-titles', 'hilight-form-tables', 'hilight-not-for-me', 'hilight-read-as', 'hilight-dict-settings', 'hilight-analysers'],
    agree: 'fixed',
    since: '25 Dec 2026',
    how: 'Each is read again just before it is stored, so nothing is lost. Corrections and phrase readings were followed by the other tabs already; the definition picked for a word and the title given to a book were shown there only when the tab was opened again.',
    notices: 'A book renamed in one tab kept its old title in the other until it was reloaded.',
    home: SETTINGS_HOME,
    done: true,
  },
  {
    ask: 'Which word lists and practice sessions has the reader made?',
    kept: ['vocab/word-lists.ts#listsVersion', 'practice/sessions.ts#sessionsVersion', 'hilight-word-lists', 'hilight-practice-sessions', 'hilight-practice-last'],
    agree: 'one',
    how: 'They are read from the device each time.',
    home: 'src/vocab/word-lists.ts and src/practice/sessions.ts.',
    done: true,
  },
  {
    ask: 'What is due for practice, and what is being practised or sorted?',
    kept: [
      'practice/store.ts#practiceLoaded', 'practice/store.ts#practiceVersion', 'app/warm-up.ts#warmUpRequest', 'app/sort.ts#sortOnly', 'app/sort.ts#sortSitting', 'app/sort.ts#sortOnlyNote', 'app/sort.ts#roundAtEnd', 'app/sort.ts#sortStraight', 'app/sort.ts#sortedEarlier', 'app/sort.ts#readingStarted', 'app/sort.ts#sortTitle',
      'app/sort-first.tsx#titlePageShown', 'app/components/sort/SortBar.tsx#pickedPlace', 'app/components/practice/DefinitionsSheet.tsx#checking', 'app/components/practice/PhraseDefinitionSheet.tsx#checking', 'app/components/settings/PracticeStart.tsx#sampleLevel',
      'hilight-practice', 'hilight-practice-phrase-records', 'hilight-practice-copied', 'hilight-title-page',
    ],
    agree: 'one',
    how: 'The database holds each word’s record, and the tabs tell each other. What is chosen for one round lives in memory until the round is closed.',
    home: 'src/practice/store.ts, src/app/warm-up.ts and src/app/sort.ts.',
    done: true,
  },
  {
    ask: 'What is on its way, and what is stored for use offline?',
    kept: [
      'app/analyser-state.ts#analyserStates', 'app/analyser-state.ts#analyserDownloaded', 'app/analyser-state.ts#analyserTimes', 'app/analyser-state.ts#analyserHeld', 'app/form-tables.ts#formTableLoads', 'app/form-tables.ts#formTableBytes', 'app/form-tables.ts#formTablesManifest',
      'app/offline-dictionaries.ts#dictionaryBytes', 'app/offline-dictionaries.ts#dictionaryLoads', 'app/listen.ts#voiceWorking', 'app/both-japanese-packs.ts#bothPacksFromBackup', 'translate/translator.ts#translationsVersion', 'app/reading-part-loader.ts#readingPart', 'app/lazy.tsx#tryAgain',
      'app/components/settings/storage-use.ts#deviceSpace', 'app/components/settings/storage-use.ts#kept', 'app/components/settings/storage-use.ts#unmeasured', 'app/components/settings/storage-use.ts#translationBytes', 'app/components/settings/storage-use.ts#voiceBytes',
      'app/components/settings/DictionaryChoices.tsx#dictionaryVersion', 'app/components/settings/DictionaryChoices.tsx#ownChosen',
      'hilight-analyser-timings', 'hilight-both-japanese-packs', 'hilight-word-data', 'hilight-voice-data', 'hilight-voice', 'hilight-translation-data', 'hilight-dictionaries', 'hilight-data-files', 'hilight-word-histories*', 'hilight-head-facts-3', 'hilight-fetch-ahead-missed',
      'hilight-noun-readings', 'hilight-particle-verbs', 'hilight-switches', 'hilight-deleted-definition-sources', 'hilight-app-', 'hilight-versions', 'hilight-book-splits',
    ],
    agree: 'one',
    how: 'Each download has one file that starts it and says how far it is. The sizes in Settings are measured from what is stored.',
    home: 'As now: one file for each kind of download.',
    done: true,
  },
  {
    ask: 'Is something not stored yet, and is there a copy of the reader’s words?',
    kept: ['app/storage-warnings.ts#unsavedWarning', 'app/backup-risk.ts#dataKeptByBrowser', 'app/backup-reminder.ts#copySavedVersion', 'app/update-copy.ts#updateCopies', 'hilight-backup-reminder', 'hilight-copies', 'hilight-repaired', 'hilight-repaired-', 'hilight-delete-everything'],
    agree: 'one',
    how: 'Every store reports a failed write to src/storage.ts, which tries again and warns the reader.',
    home: 'src/storage.ts and src/app/backup-reminder.ts.',
    done: true,
  },
  {
    ask: 'What does the page tell the reader now?',
    kept: [
      'app/toasts.ts#toasts', 'app/toasts.ts#actionToast', 'app/placed-message.ts#placedMessage', 'app/popup-undo.ts#popupUndo', 'app/announce.ts#pageSaid', 'app/announce.ts#sheetSaid', 'app/tips.ts#shownTip', 'app/slip.ts#tipInSlip', 'app/offers.ts#sheetOverSlip', 'app/offers.ts#updateOffer', 'app/requests.ts#waitingRequests',
      'app/assumed-line.tsx#assumedLine', 'app/diary.ts#lastTime', 'app/cover.ts#cover', 'app/cover.ts#coverLong', 'app/crash-guard.ts#unexpectedClose', 'app/crash-guard.ts#lightVisit', 'app/update-changes.ts#updateChanges', 'app/update-changes.ts#updateWork', 'app/update-changes.ts#updateChangesSettled', 'app/update-changes.ts#whatChangedOnScreen',
      'app/what-changed.ts#due', 'app/what-changed.ts#knownHiddenDue', 'app/components/settings/ResetPages.tsx#asked', 'hilight-in-use', 'hilight-tab-',
    ],
    agree: 'one',
    how: 'Questions and offers wait their turn in src/app/requests.ts, and there is at most one message of each kind.',
    home: 'src/app/requests.ts, src/app/toasts.ts and src/app/placed-message.ts.',
    done: true,
  },
  {
    ask: 'What has this reader been told or asked once?',
    kept: [
      'app/vertical-foot.ts#readingOrderSeen', 'app/vertical-foot.ts#pageButtonUsed', 'app/components/HomeScreenMove.tsx#welcomePutAway', 'app/requests.ts#readSinceEnd', 'app/requests.ts#readThisVisit',
      'hilight-beginner-slip-shown', 'hilight-chapter-end-seen', 'hilight-hanja-asked', 'hilight-home-screen-invite', 'hilight-home-screen-note', 'hilight-keep-data-note', 'hilight-new-to', 'hilight-next-page-used', 'hilight-panel-tap-hint', 'hilight-read-since-end', 'hilight-sort-first-shown', 'hilight-told-kept-here',
      'hilight-told-known-hidden', 'hilight-told-quieter-screen', 'hilight-translation-invite', 'hilight-version-seen', 'hilight-vertical-order-seen', 'hilight-last-visit',
    ],
    agree: 'one',
    how: 'Each is a note of its own that something was shown. A second tab can at worst show it once more.',
    home: 'As now.',
    done: true,
  },
  {
    ask: 'Which one-time work on older saved words has been done?',
    kept: [
      'hilight-analysers-converted', 'hilight-apostrophes-joined', 'hilight-words-joined', 'hilight-book-reading-kept', 'hilight-encounters', 'hilight-joined-given-back', 'hilight-left-on-another-form', 'hilight-levels-given-back', 'hilight-levels-kept-shown', 'hilight-marked-without-pack', 'hilight-moved-on-reopening', 'hilight-names-given-back',
      'hilight-phrases-in-patterns', 'hilight-words-before-forms', 'hilight-made',
    ],
    agree: 'one',
    how: 'Each piece of work notes for each language that it is done, and is written so that doing it twice changes nothing more.',
    home: 'As now.',
    done: true,
  },
  {
    ask: 'How do the book’s words look right now, and how are they counted?',
    kept: [
      'app/analyser-state.ts#shownBookSplitting', 'app/analyser-state.ts#wordSplitting', 'app/analyser-state.ts#bookSplitting', 'app/book-as-read.ts#asRead', 'app/book-coverage.ts#tallied', 'app/book-coverage.ts#stripTallied', 'app/book-coverage.ts#phrasesFound', 'app/book-words.ts#scan', 'app/compare-books.ts#comparisonsWanted', 'app/compare-books.ts#words', 'app/compare-books.ts#bookWords',
      'app/name-search.ts#nameSearch', 'app/pronominal-senses.ts#foundVersion', 'phrases/recognise.ts#chunksDrawn',
    ],
    agree: 'one',
    how: 'These are worked out from the book and the saved words, and worked out again when either changes. Other browser tests compare the counts on different screens.',
    home: 'As now.',
    done: true,
  },
  {
    ask: 'How is this screen laid out, and what is the reader pointing with?',
    kept: ['app/reading-settings.ts#referenceSplit', 'app/input-modality.ts#mouseInUse', 'app/unasked.ts#handsAtRest', 'app/components/Toasts.tsx#footersMoved', 'hilight-ref-split', 'hilight-vocab-width', 'hilight-column-width', 'hilight-column-width-'],
    agree: 'one',
    how: 'Each belongs to this screen and has one file that sets it.',
    home: 'As now.',
    done: true,
  },
  {
    ask: 'What does HiLight count about its use?',
    kept: ['app/use-record.ts#useRecordOn', 'app/use-record.ts#useRecordVersion', 'app/visit-count.ts#on', 'hilight-use-record', 'hilight-use-record-', 'hilight-visit-count'],
    agree: 'one',
    how: 'Both are choices of the reader’s, each with one file.',
    home: 'src/app/use-record.ts and src/app/visit-count.ts.',
    done: true,
  },
];
