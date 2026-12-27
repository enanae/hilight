# What HiLight keeps track of

Made by `node tools/app-state/build.mjs`. Don’t edit it by hand: the questions are in `tools/app-state/questions.mjs`.

HiLight keeps 390 things: 228 values in memory that screens follow, and 162 names on the device. They answer 24 questions.

The rule: each question has one place that answers it. A screen asks that place, and does not work the answer out again.

Not in the table: a value one file keeps to itself and no screen follows, such as a result kept to save work. A value that is changed only through a function shows as changed in no file but its own.

## Can differ, and is not settled yet

### Which script are Chinese words saved in, and which Japanese language pack is used?

- **Kept in:** 2 values in memory and 2 names on the device.
- **Changed in:** 2 files. **Read in:** 4 files.
- **Can two places disagree?** The script is followed by every tab since 26 Dec 2026, and one tab at a time moves the saved words. The Japanese pack is not followed yet: a change downloads one pack and deletes the other, which two tabs would do at once.
- **What a reader would notice:** After the Japanese pack is changed in one tab, words marked in the other are saved as the pack before divides them, until that tab is opened again.
- **The home it is to have:** src/kept-setting.ts. The Japanese pack too, once its download is done by one tab only.

<details><summary>Everything that holds it</summary>

- `app/reading-settings.ts#chineseVariant`: changed in 2 files, read in 4 files
- `app/reading-settings.ts#japaneseWordData`: changed in 1 file, read in 3 files
- `hilight-chinese-variant` on the device: named in `app/reading-settings.ts`
- `hilight-japanese-word-data` on the device: named in `app/left-out-of-backup.ts`, `app/reading-settings.ts`

</details>

### Which panel, sheet or dialog is open?

- **Kept in:** 27 values in memory and 1 name on the device.
- **Changed in:** 45 files. **Read in:** 66 files.
- **Can two places disagree?** Eight separate values say that something is open. src/app/what-is-open.ts keeps the panel and the dialog from being open together; the sheets are closed one by one by each place that opens something else.
- **What a reader would notice:** No fault found so far. A new screen that forgets to close one of the others would lie over it.
- **The home it is to have:** src/app/what-is-open.ts: one list of what is open, with one way to open and one way to close. The thread "Make the reading page’s code easier to change" makes this move.

<details><summary>Everything that holds it</summary>

- `app/analyser-state.ts#analyserQuestion`: changed in 2 files, read in 3 files
- `app/analysers.ts#wordListQuestion`: changed in 1 file, read in 2 files
- `app/book-as-read.ts#choosingEdge`: changed in 2 files, read in 3 files
- `app/components/InkPill.tsx#openPill`: changed in 2 files, read in 3 files
- `app/components/frame/frame-place.ts#columnPlace`: changed in 1 file, read in 5 files
- `app/components/frame/frame-place.ts#frameCloseIsMain`: changed in 1 file, read in 3 files
- `app/components/practice/PracticeFrame.tsx#frameIsDialog`: changed in 1 file, read in 2 files
- `app/components/vocab/PanelTapHint.tsx#closed`: changed in 1 file, read in 1 file
- `app/copies.ts#copyQuestion`: changed in 1 file, read in 2 files
- `app/copies.ts#changeShown`: changed in 2 files, read in 2 files
- `app/definition-card.ts#vocabularySeek`: changed in 2 files, read in 4 files
- `app/diary.ts#diarySitting`: changed in 2 files, read in 2 files
- `app/light-surfaces.ts#deskOpen`: changed in 2 files, read in 5 files
- `app/light-surfaces.ts#shelfOpen`: changed in 2 files, read in 5 files
- `app/light-surfaces.ts#textSheetOpen`: changed in 5 files, read in 7 files
- `app/light-surfaces.ts#bookAsReadOpen`: changed in 3 files, read in 4 files
- `app/light-surfaces.ts#homeScreenHowOpen`: changed in 3 files, read in 5 files
- `app/toasts.ts#changedList`: changed in 2 files, read in 3 files
- `app/what-is-open.ts#panel`: changed in 14 files, read in 23 files
- `app/what-is-open.ts#modal`: changed in 18 files, read in 29 files
- `app/what-is-open.ts#referenceOpen`: changed in 3 files, read in 6 files
- `app/what-is-open.ts#practiceAnswerHidden`: changed in 1 file, read in 3 files
- `app/what-is-open.ts#dialogStepBack`: changed in 1 file, read in 2 files
- `app/what-is-open.ts#practiceSource`: changed in 2 files, read in 2 files
- `app/what-is-open.ts#practiceRoundWords`: changed in 2 files, read in 2 files
- `app/what-is-open.ts#settingsReturn`: changed in 1 file, read in 1 file
- `app/what-is-open.ts#vocabFilter`: changed in 2 files, read in 2 files
- `hilight-open` on the device: named in `app/back-closes.ts`, `app/left-out-of-backup.ts`

</details>

### Which word or phrase card is open, and on which page?

- **Kept in:** 15 values in memory and 1 name on the device.
- **Changed in:** 23 files. **Read in:** 48 files.
- **Can two places disagree?** The word card and the phrase card are two values, and the page of the word card is five more that are put back one by one.
- **What a reader would notice:** No fault found so far.
- **The home it is to have:** src/app/panel-state.ts: one value for the card and its page. The thread "Make the reading page’s code easier to change" makes this move.

<details><summary>Everything that holds it</summary>

- `app/components/word-panel/own/opened-part.ts#opened`: changed in 1 file, read in 1 file
- `app/context-word.ts#followedHere`: changed in 1 file, read in 1 file
- `app/definition-card.ts#definition`: changed in 7 files, read in 27 files
- `app/definition-card.ts#lastLooked`: changed in 5 files, read in 6 files
- `app/foot-margin.ts#lowPanelHeight`: changed in 1 file, read in 1 file
- `app/level-ring.ts#levelRing`: changed in 1 file, read in 4 files
- `app/panel-state.ts#wordTab`: changed in 9 files, read in 13 files
- `app/panel-state.ts#panelStepBack`: changed in 1 file, read in 3 files
- `app/panel-state.ts#fixStep`: changed in 3 files, read in 4 files
- `app/panel-state.ts#definitionsFromFix`: changed in 3 files, read in 5 files
- `app/panel-state.ts#fixOpensOn`: changed in 2 files, read in 3 files
- `app/panel-state.ts#headerNote`: changed in 1 file, read in 2 files
- `app/panel-state.ts#recall`: changed in 1 file, read in 3 files
- `app/side-panel.ts#cardBeside`: changed in 2 files, read in 4 files
- `app/word-mode.ts#wordModeNote`: changed in 1 file, read in 3 files
- `hilight-low-panel-height` on the device: named in `app/foot-margin.ts`, `app/left-out-of-backup.ts`

</details>

## Went wrong, and is put right

### Which book does Continue reading open?

- **Kept in:** 3 values in memory and 1 name on the device.
- **Changed in:** 3 files. **Read in:** 16 files.
- **Can two places disagree?** Until 25 Dec 2026. The start page looked for the last book in the language it was about, and that language did not change for a book left on its first page. The list of books was also not in the order they were last open.
- **What a reader noticed:** Continue reading opened another book than the one just closed.
- **Its one home:** src/app/last-book.ts: the book open last, unless the reader picked another language after it.

<details><summary>Everything that holds it</summary>

- `app/language-settings.ts#learningChosenAt`: changed in 1 file, read in 3 files
- `app/shelf.ts#shelf`: changed in 2 files, read in 15 files
- `app/shelf.ts#removedFromShelf`: changed in 1 file, read in 2 files
- `hilight-learning-chosen` on the device: named in `app/language-settings.ts`, `app/left-out-of-backup.ts`

</details>

### Which language is the open book read in?

- **Kept in:** 4 values in memory and 3 names on the device.
- **Changed in:** 3 files. **Read in:** 86 files.
- **Can two places disagree?** Until 25 Dec 2026. The language in use was stored on its own, apart from the book. When HiLight was closed while a second book was opening, the first book came back in the second one’s language.
- **What a reader noticed:** A Spanish book came back as Japanese, with a question about the Japanese language pack.
- **Its one home:** The book on the shelf says its language, or the reader’s own choice for that book does; the language in use follows them.

<details><summary>Everything that holds it</summary>

- `app/book-words-move.ts#bookWordsQuestion`: changed in 1 file, read in 2 files
- `app/book-words-move.ts#bookWordsAnswer`: changed in 1 file, read in 2 files
- `app/language-settings.ts#language`: changed in 1 file, read in 85 files
- `app/language-settings.ts#defaultBookLanguage`: changed in 1 file, read in 3 files
- `hilight-book-languages` on the device: named in `app/backed-up-settings.ts`, `app/remembered-language.ts`
- `hilight-default-lang` on the device: named in `app/language-settings.ts`
- `hilight-lang` on the device: named in `app/backed-up-settings.ts`, `app/language-settings.ts`, `app/start-book-fonts.ts`

</details>

### What has the reader chosen in Settings?

- **Kept in:** 42 values in memory and 44 names on the device.
- **Changed in:** 25 files. **Read in:** 119 files.
- **Can two places disagree?** Until 25 Dec 2026. Each tab read the settings once, as it opened, and stored its own afterwards. With HiLight open in two tabs, a change in one was not seen in the other.
- **What a reader noticed:** A level added in one tab was gone after a level was renamed in the other.
- **Its one home:** src/kept-setting.ts reads, stores and follows every setting; the file of each setting says what it is at first.

<details><summary>Everything that holds it</summary>

- `app/backup-settings.ts#backupRemind`: changed in 1 file, read in 4 files
- `app/backup-settings.ts#backupNotes`: changed in 1 file, read in 7 files
- `app/backup-settings.ts#backupTimes`: changed in 1 file, read in 3 files
- `app/bottom-bar.ts#bottomBarShows`: changed in 1 file, read in 5 files
- `app/bottom-bar.ts#bottomBarKnown`: changed in 1 file, read in 4 files
- `app/gesture-scheme.ts#gestureScheme`: changed in 1 file, read in 9 files
- `app/level-names.ts#kept`: changed in 1 file, read in 1 file
- `app/level-ring.ts#clickChangesLevel`: changed in 2 files, read in 12 files
- `app/mark-strength.ts#chosenStrongerMarks`: changed in 1 file, read in 2 files
- `app/mark-strength.ts#deviceWantsMoreContrast`: changed in 1 file, read in 1 file
- `app/own-word-panel.ts#arrangements`: changed in 1 file, read in 1 file
- `app/own-word-panel.ts#changingFrom`: changed in 1 file, read in 1 file
- `app/read-past.ts#readPastKnown`: changed in 1 file, read in 2 files
- `app/reading-settings.ts#fontSize`: changed in 1 file, read in 8 files
- `app/reading-settings.ts#lineSpacing`: changed in 1 file, read in 6 files
- `app/reading-settings.ts#justify`: changed in 1 file, read in 6 files
- `app/reading-settings.ts#levels`: changed in 4 files, read in 62 files
- `app/reading-settings.ts#showLastSeen`: changed in 0 files, read in 1 file
- `app/reading-settings.ts#coverLearning`: changed in 1 file, read in 4 files
- `app/reading-settings.ts#chineseReadingStyle`: changed in 1 file, read in 3 files
- `app/reading-settings.ts#showsWordParts`: changed in 1 file, read in 3 files
- `app/reading-settings.ts#showsHanja`: changed in 3 files, read in 11 files
- `app/reading-settings.ts#theme`: changed in 1 file, read in 3 files
- `app/sort.ts#sortSize`: changed in 1 file, read in 3 files
- `app/tips.ts#state`: changed in 1 file, read in 1 file
- `app/top-strip.ts#topStrip`: changed in 1 file, read in 4 files
- `app/word-mode.ts#stopAtKnown`: changed in 2 files, read in 5 files
- `app/word-mode.ts#moveAfterMark`: changed in 1 file, read in 4 files
- `app/word-sheet.ts#definitionShown`: changed in 1 file, read in 5 files
- `app/word-sheet.ts#readingHand`: changed in 1 file, read in 7 files
- `dictionary/settings.ts#fetchAheadSetting`: changed in 1 file, read in 3 files
- `practice/new-words.ts#newADay`: changed in 0 files, read in 2 files
- `practice/new-words.ts#pauseAbove`: changed in 0 files, read in 2 files
- `practice/settings.ts#practicePhrases`: changed in 1 file, read in 6 files
- `practice/settings.ts#sessionSize`: changed in 1 file, read in 5 files
- `practice/settings.ts#sizePickedAt`: changed in 1 file, read in 2 files
- `practice/settings.ts#chosenStartSteps`: changed in 1 file, read in 8 files
- `practice/settings.ts#practiceMovesLevels`: changed in 1 file, read in 6 files
- `sound/settings.ts#soundsOn`: changed in 2 files, read in 3 files
- `sound/settings.ts#vibrationOn`: changed in 1 file, read in 3 files
- `sound/settings.ts#readsAloud`: changed in 1 file, read in 3 files
- `sound/settings.ts#listenVoiceChoice`: changed in 2 files, read in 3 files
- `hilight-backup-notes` on the device: named in `app/backup-settings.ts`
- `hilight-backup-remind` on the device: named in `app/backup-settings.ts`
- `hilight-backup-times` on the device: named in `app/backup-settings.ts`
- `hilight-bottom-bar` on the device: named in `app/bottom-bar.ts`
- `hilight-bottom-bar-known` on the device: named in `app/bottom-bar.ts`
- `hilight-chinese-reading` on the device: named in `app/reading-settings.ts`
- `hilight-fetch-ahead` on the device: named in `dictionary/settings.ts`
- `hilight-first-hint` on the device: named in `app/left-out-of-backup.ts`, `app/tips.ts`
- `hilight-font-size` on the device: named in `app/left-out-of-backup.ts`, `app/reading-settings.ts`
- `hilight-justify` on the device: named in `app/backed-up-settings.ts`, `app/reading-settings.ts`
- `hilight-last-seen` on the device: named in `app/backed-up-settings.ts`, `app/reading-settings.ts`
- `hilight-level-names` on the device: named in `app/level-names.ts`
- `hilight-levels` on the device: named in `app/word-levels.ts`, `levels/config.ts`
- `hilight-line-spacing` on the device: named in `app/backed-up-settings.ts`, `app/reading-settings.ts`
- `hilight-listen-voice` on the device: named in `sound/settings.ts`
- `hilight-mark-unknown` on the device: named in `levels/config.ts`
- `hilight-marks-choice` on the device: named in `app/mark-strength.ts`
- `hilight-new-words-a-day` on the device: named in `practice/new-words.ts`
- `hilight-new-words-pause-above` on the device: named in `practice/new-words.ts`
- `hilight-practice-moves-levels` on the device: named in `practice/settings.ts`
- `hilight-practice-phrases` on the device: named in `practice/settings.ts`
- `hilight-practice-size` on the device: named in `practice/settings.ts`
- `hilight-practice-size-picked` on the device: named in `app/left-out-of-backup.ts`, `practice/settings.ts`
- `hilight-practice-start-steps` on the device: named in `practice/settings.ts`
- `hilight-read-aloud` on the device: named in `sound/settings.ts`
- `hilight-read-past-known` on the device: named in `app/read-past.ts`
- `hilight-reading-hand` on the device: named in `app/word-sheet.ts`
- `hilight-show-hanja` on the device: named in `app/reading-settings.ts`
- `hilight-sort-size` on the device: named in `app/sort.ts`
- `hilight-sounds` on the device: named in `sound/settings.ts`
- `hilight-stronger-marks` on the device: named in `app/left-out-of-backup.ts`, `app/mark-strength.ts`
- `hilight-tap-changes-level` on the device: named in `app/level-ring.ts`
- `hilight-test-learning-words` on the device: named in `app/reading-settings.ts`
- `hilight-text-size` on the device: named in `app/reading-settings.ts`
- `hilight-theme` on the device: named in `app/reading-settings.ts`
- `hilight-tips` on the device: named in `app/left-out-of-backup.ts`, `app/tips.ts`
- `hilight-top-strip` on the device: named in `app/top-strip.ts`
- `hilight-touch-gestures` on the device: named in `app/gesture-scheme.ts`
- `hilight-vibration` on the device: named in `sound/settings.ts`
- `hilight-word-mode-all-words` on the device: named in `app/word-mode.ts`
- `hilight-word-mode-move-on` on the device: named in `app/word-mode.ts`
- `hilight-word-panel` on the device: named in `app/own-word-panel.ts`
- `hilight-word-parts` on the device: named in `app/reading-settings.ts`
- `hilight-word-sheet-definition` on the device: named in `app/word-sheet.ts`

</details>

### Which chapters has the reader read, and which way is a book in columns read?

- **Kept in:** 2 values in memory and 2 names on the device.
- **Changed in:** 2 files. **Read in:** 5 files.
- **Can two places disagree?** Until 25 Dec 2026. Every book’s chapters are stored in one piece. A tab that had not seen what another tab stored put its own piece in its place.
- **What a reader noticed:** With two books open in two tabs, chapters read in one lost their ticks in Contents.
- **Its one home:** src/kept-setting.ts reads, stores and follows every setting; the file of each setting says what it is at first.

<details><summary>Everything that holds it</summary>

- `app/book-direction.ts#bookDirections`: changed in 1 file, read in 1 file
- `app/book-reading.ts#bookReading`: changed in 1 file, read in 4 files
- `hilight-book-directions` on the device: named in `app/book-direction.ts`
- `hilight-book-reading` on the device: named in `app/book-reading.ts`

</details>

### What has the reader written about a word, and which phrases are saved?

- **Kept in:** 2 values in memory and 3 names on the device.
- **Changed in:** 6 files. **Read in:** 12 files.
- **Can two places disagree?** Until 25 Dec 2026. Each tab held the notes and phrases it had read as it opened. Words and practice answers were already told to the other tabs; notes and phrases were not.
- **What a reader noticed:** A note written in one tab was written over from the other, and a backup saved there left out the newest phrases.
- **Its one home:** The database holds them; src/other-tabs.ts tells the other tabs what was stored.

<details><summary>Everything that holds it</summary>

- `notes/store.ts#notesVersion`: changed in 2 files, read in 5 files
- `phrases/store.ts#phrasesVersion`: changed in 4 files, read in 7 files
- `hilight-note-left` on the device: named in `app/left-out-of-backup.ts`, `notes/note-left.ts`
- `hilight-notes` on the device: named in `app/left-out-of-backup.ts`, `app/update-copy.ts`, `delete-everything.ts`, `notes/db.ts`, `notes/notes.ts`
- `hilight-phrases` on the device: named in `app/left-out-of-backup.ts`, `app/space.ts`, `app/update-copy.ts`, `delete-everything.ts`, `phrases/db.ts`, `phrases/store.ts`

</details>

### Is a second tab’s copy of the reading log, a half-done sort or a paused practice up to date?

- **Kept in:** 3 values in memory and 4 names on the device.
- **Changed in:** 4 files. **Read in:** 15 files.
- **Can two places disagree?** Until 26 Dec 2026. Each was read once, as a tab opened. The other tabs did not hear what was read, nor that a sort was finished.
- **What a reader noticed:** A tab offered to carry on with a sort that was already finished in another.
- **Its one home:** The log: src/diary/sittings.ts. The half-done sort: sort in src/app/sort.ts, one for the device; a tab in the middle of a sort keeps its own until it is closed.

<details><summary>Everything that holds it</summary>

- `app/diary.ts#sittings`: changed in 2 files, read in 12 files
- `app/diary.ts#currentSitting`: changed in 1 file, read in 3 files
- `app/sort.ts#sort`: changed in 2 files, read in 3 files
- `hilight-diary` on the device: named in `delete-everything.ts`, `diary/db.ts`, `diary/sittings.ts`, `storage.ts`
- `hilight-practice-paused` on the device: named in `app/left-out-of-backup.ts`, `practice/paused.ts`
- `hilight-sort` on the device: named in `app/left-out-of-backup.ts`, `app/sort.ts`
- `hilight-sorted` on the device: named in `app/sort.ts`

</details>

### Where in the book is the reader?

- **Kept in:** 3 values in memory and 5 names on the device.
- **Changed in:** 4 files. **Read in:** 9 files.
- **Can two places disagree?** Until 25 Dec 2026. The place is stored twice: at once in a small list of places, and a moment later with the book on the shelf. src/app/edition-places.ts prefers the list. While a chapter was loading, no place was stored, and closing the book stopped the loading.
- **What a reader noticed:** A reader who picked a chapter in Contents and went Home before it was shown came back to the place before.
- **Its one home:** src/app/edition-places.ts for reading it and src/app/reading-place.ts for storing it, the chapter picked included (savePlaceOnLeaving).

<details><summary>Everything that holds it</summary>

- `app/back-to-place.ts#chosenEntry`: changed in 2 files, read in 2 files
- `app/kept-place.ts#keptPlace`: changed in 2 files, read in 6 files
- `reader/page-turns.ts#pageTurns`: changed in 1 file, read in 3 files
- `hilight-book-positions` on the device: named in `app/language-settings.ts`, `app/remembered-places.ts`, `storage.ts`
- `hilight-book-text-lengths` on the device: named in `app/left-out-of-backup.ts`, `app/remembered-text-lengths.ts`
- `hilight-library` on the device: named in `app/left-out-of-backup.ts`, `delete-everything.ts`, `vocab/db.ts`
- `hilight-page-measure` on the device: named in `app/left-out-of-backup.ts`, `reader/page-measure.ts`
- `hilight-place-left` on the device: named in `app/left-out-of-backup.ts`, `vocab/db.ts`

</details>

### Which book is open?

- **Kept in:** 7 values in memory and 4 names on the device.
- **Changed in:** 7 files. **Read in:** 27 files.
- **Can two places disagree?** Until 26 Dec 2026. The device had one answer for all tabs. The shelf’s answer stayed on a closed book, and nine places compared it with the book in the reader themselves.
- **What a reader noticed:** A tab with a book open showed the start page after a reload, when Home was pressed in another tab.
- **Its one home:** shownBook in src/app/what-is-open.ts; its entry on the shelf by shelfIdOf in src/app/shelf.ts; what a tab opens again in src/tab-book.ts.

<details><summary>Everything that holds it</summary>

- `app/open-failure.ts#openFailure`: changed in 2 files, read in 7 files
- `app/opening.ts#opening`: changed in 4 files, read in 12 files
- `app/shelf.ts#keptAs`: changed in 1 file, read in 1 file
- `app/what-is-open.ts#readingScreen`: changed in 1 file, read in 4 files
- `app/what-is-open.ts#shownBook`: changed in 0 files, read in 8 files
- `app/what-is-open.ts#verticalShown`: changed in 0 files, read in 4 files
- `app/what-is-open.ts#rtlShown`: changed in 0 files, read in 3 files
- `hilight-book` on the device: named in `app/components/settings/BookCard.tsx`, `app/components/settings/MarkingPage.tsx`, `app/left-out-of-backup.ts`, `reader/section-view.ts`
- `hilight-last-title` on the device: named in `app/left-out-of-backup.ts`, `app/opening.ts`
- `hilight-tab-book` on the device: named in `tab-book.ts`
- `hilight-vocab` on the device: named in `app/left-out-of-backup.ts`, `app/space.ts`, `app/update-copy.ts`, `delete-everything.ts`, `vocab/db.ts`

</details>

### What has the reader corrected about a word or a book?

- **Kept in:** 6 values in memory and 8 names on the device.
- **Changed in:** 7 files. **Read in:** 9 files.
- **Can two places disagree?** Until 25 Dec 2026. Each is read again just before it is stored, so nothing is lost. Corrections and phrase readings were followed by the other tabs already; the definition picked for a word and the title given to a book were shown there only when the tab was opened again.
- **What a reader noticed:** A book renamed in one tab kept its old title in the other until it was reloaded.
- **Its one home:** src/kept-setting.ts reads, stores and follows every setting; the file of each setting says what it is at first.

<details><summary>Everything that holds it</summary>

- `app/book-titles.ts#titles`: changed in 1 file, read in 1 file
- `app/corrections.ts#corrections`: changed in 1 file, read in 2 files
- `app/form-tables.ts#formTablesOff`: changed in 2 files, read in 2 files
- `app/forms-apart.ts#formsLeftVersion`: changed in 1 file, read in 1 file
- `app/sense-picks.ts#picks`: changed in 1 file, read in 1 file
- `vocab/not-for-me.ts#notForMeVersion`: changed in 1 file, read in 3 files
- `hilight-analysers` on the device: named in `app/analysers.ts`, `app/backed-up-settings.ts`
- `hilight-book-titles` on the device: named in `app/book-titles.ts`
- `hilight-corrections` on the device: named in `app/backed-up-settings.ts`, `app/corrections.ts`
- `hilight-dict-settings` on the device: named in `app/backed-up-settings.ts`, `dictionary/settings.ts`
- `hilight-form-tables` on the device: named in `app/form-tables.ts`, `forms/download.ts`
- `hilight-not-for-me` on the device: named in `vocab/not-for-me.ts`
- `hilight-read-as` on the device: named in `phrases/forms.ts`
- `hilight-sense-picks` on the device: named in `app/sense-picks.ts`

</details>

## Can differ, and should

### Which language is the reader learning?

- **Kept in:** 2 values in memory and 2 names on the device.
- **Changed in:** 3 files. **Read in:** 5 files.
- **Can two places disagree?** It is kept apart from the open book’s language, so that opening one book in another language does not change what the start page is about. The start page follows the last book when no other language was picked after it.
- **Its one home:** src/app/last-book.ts (languageInProgress) for the start page.

<details><summary>Everything that holds it</summary>

- `app/language-settings.ts#learningLanguage`: changed in 2 files, read in 5 files
- `app/language-settings.ts#learningAsked`: changed in 1 file, read in 1 file
- `hilight-learning` on the device: named in `app/backed-up-settings.ts`, `app/language-settings.ts`
- `hilight-learning-asked` on the device: named in `app/language-settings.ts`, `app/left-out-of-backup.ts`

</details>

## Has one answer

### Which level does a word have, and who gave it?

- **Kept in:** 7 values in memory and 5 names on the device.
- **Changed in:** 10 files. **Read in:** 32 files.
- **Can two places disagree?** The database holds the words. Every tab is told what another tab stored.
- **Its one home:** src/vocab/vocabulary.ts.

<details><summary>Everything that holds it</summary>

- `app/chapter-end.tsx#markedHere`: changed in 1 file, read in 1 file
- `app/vocabulary-version.ts#vocabularyVersion`: changed in 4 files, read in 25 files
- `app/vocabulary-version.ts#settledVocabularyVersion`: changed in 1 file, read in 2 files
- `app/word-levels.ts#removedLevelAt`: changed in 1 file, read in 2 files
- `vocab/changes.ts#changesVersion`: changed in 1 file, read in 3 files
- `vocab/marked-by.ts#markedByVersion`: changed in 2 files, read in 3 files
- `vocab/quick-marks.ts#quickMarksVersion`: changed in 1 file, read in 1 file
- `hilight-changes` on the device: named in `app/left-out-of-backup.ts`, `app/space.ts`, `delete-everything.ts`, `vocab/changes.ts`
- `hilight-forms-left` on the device: named in `vocab/forms-left.ts`
- `hilight-quick-marks` on the device: named in `vocab/quick-marks.ts`
- `hilight-shown-forms` on the device: named in `vocab/shown-forms.ts`
- `hilight-words` on the device: named in `app/left-out-of-backup.ts`, `vocab/vocabulary.ts`

</details>

### Which word lists and practice sessions has the reader made?

- **Kept in:** 2 values in memory and 3 names on the device.
- **Changed in:** 2 files. **Read in:** 6 files.
- **Can two places disagree?** They are read from the device each time.
- **Its one home:** src/vocab/word-lists.ts and src/practice/sessions.ts.

<details><summary>Everything that holds it</summary>

- `practice/sessions.ts#sessionsVersion`: changed in 1 file, read in 2 files
- `vocab/word-lists.ts#listsVersion`: changed in 1 file, read in 5 files
- `hilight-practice-last` on the device: named in `app/left-out-of-backup.ts`, `practice/sessions.ts`
- `hilight-practice-sessions` on the device: named in `practice/sessions.ts`
- `hilight-word-lists` on the device: named in `vocab/word-lists.ts`

</details>

### What is due for practice, and what is being practised or sorted?

- **Kept in:** 16 values in memory and 4 names on the device.
- **Changed in:** 10 files. **Read in:** 18 files.
- **Can two places disagree?** The database holds each word’s record, and the tabs tell each other. What is chosen for one round lives in memory until the round is closed.
- **Its one home:** src/practice/store.ts, src/app/warm-up.ts and src/app/sort.ts.

<details><summary>Everything that holds it</summary>

- `app/components/practice/DefinitionsSheet.tsx#checking`: changed in 1 file, read in 1 file
- `app/components/practice/PhraseDefinitionSheet.tsx#checking`: changed in 1 file, read in 1 file
- `app/components/settings/PracticeStart.tsx#sampleLevel`: changed in 1 file, read in 2 files
- `app/components/sort/SortBar.tsx#pickedPlace`: changed in 1 file, read in 1 file
- `app/sort-first.tsx#titlePageShown`: changed in 1 file, read in 2 files
- `app/sort.ts#sortOnly`: changed in 1 file, read in 1 file
- `app/sort.ts#sortSitting`: changed in 1 file, read in 2 files
- `app/sort.ts#sortOnlyNote`: changed in 1 file, read in 2 files
- `app/sort.ts#roundAtEnd`: changed in 1 file, read in 2 files
- `app/sort.ts#sortStraight`: changed in 1 file, read in 2 files
- `app/sort.ts#sortedEarlier`: changed in 2 files, read in 2 files
- `app/sort.ts#readingStarted`: changed in 1 file, read in 2 files
- `app/sort.ts#sortTitle`: changed in 1 file, read in 2 files
- `app/warm-up.ts#warmUpRequest`: changed in 2 files, read in 3 files
- `practice/store.ts#practiceLoaded`: changed in 1 file, read in 5 files
- `practice/store.ts#practiceVersion`: changed in 1 file, read in 1 file
- `hilight-practice` on the device: named in `app/space.ts`, `app/update-copy.ts`, `delete-everything.ts`, `practice/db.ts`, `practice/store.ts`, `storage.ts`
- `hilight-practice-copied` on the device: named in `app/left-out-of-backup.ts`, `practice/store.ts`
- `hilight-practice-phrase-records` on the device: named in `practice/store.ts`
- `hilight-title-page` on the device: named in `app/left-out-of-backup.ts`, `app/sort-first.tsx`

</details>

### What is on its way, and what is stored for use offline?

- **Kept in:** 23 values in memory and 21 names on the device.
- **Changed in:** 11 files. **Read in:** 28 files.
- **Can two places disagree?** Every download is fetched, checked and stored in src/downloads/, and src/app/download-state.ts says how far it is and why it failed. The sizes in Settings are measured from what is stored.
- **Its one home:** src/downloads/ and src/app/download-state.ts (docs/downloads.md).

<details><summary>Everything that holds it</summary>

- `app/analyser-state.ts#analyserStates`: changed in 2 files, read in 9 files
- `app/analyser-state.ts#analyserDownloaded`: changed in 1 file, read in 9 files
- `app/analyser-state.ts#analyserLeftovers`: changed in 1 file, read in 3 files
- `app/analyser-state.ts#analyserTimes`: changed in 1 file, read in 2 files
- `app/analyser-state.ts#analyserHeld`: changed in 1 file, read in 2 files
- `app/both-japanese-packs.ts#bothPacksFromBackup`: changed in 1 file, read in 3 files
- `app/components/settings/DictionaryChoices.tsx#dictionaryVersion`: changed in 1 file, read in 1 file
- `app/components/settings/DictionaryChoices.tsx#ownChosen`: changed in 1 file, read in 1 file
- `app/components/settings/storage-use.ts#deviceSpace`: changed in 1 file, read in 1 file
- `app/components/settings/storage-use.ts#kept`: changed in 1 file, read in 1 file
- `app/components/settings/storage-use.ts#unmeasured`: changed in 1 file, read in 3 files
- `app/components/settings/storage-use.ts#translationBytes`: changed in 1 file, read in 1 file
- `app/components/settings/storage-use.ts#voiceBytes`: changed in 1 file, read in 1 file
- `app/form-tables.ts#formTableLoads`: changed in 1 file, read in 2 files
- `app/form-tables.ts#formTableBytes`: changed in 1 file, read in 2 files
- `app/form-tables.ts#formTablesManifest`: changed in 1 file, read in 3 files
- `app/lazy.tsx#tryAgain`: changed in 1 file, read in 1 file
- `app/offline-dictionaries.ts#dictionaryBytes`: changed in 1 file, read in 2 files
- `app/offline-dictionaries.ts#dictionaryLoads`: changed in 1 file, read in 2 files
- `app/offline-dictionaries.ts#dictionaryLeftovers`: changed in 1 file, read in 2 files
- `app/reading-part-loader.ts#readingPart`: changed in 1 file, read in 3 files
- `downloads/no-room.ts#notKept`: changed in 1 file, read in 2 files
- `translate/translator.ts#translationsVersion`: changed in 1 file, read in 1 file
- `hilight-analyser-timings` on the device: named in `app/analyser-state.ts`, `app/left-out-of-backup.ts`
- `hilight-app-` on the device: named in `app/left-out-of-backup.ts`, `app/space.ts`, `delete-everything.ts`
- `hilight-book-splits` on the device: named in `app/left-out-of-backup.ts`, `text/analysers/kept-splits.ts`
- `hilight-both-japanese-packs` on the device: named in `app/both-japanese-packs.ts`
- `hilight-data-files` on the device: named in `app/left-out-of-backup.ts`, `app/space.ts`
- `hilight-deleted-definition-sources` on the device: named in `app/left-out-of-backup.ts`, `vocab/db.ts`
- `hilight-dictionaries` on the device: named in `app/left-out-of-backup.ts`, `dictionary/offline-dictionary.ts`
- `hilight-fetch-ahead-missed` on the device: named in `app/left-out-of-backup.ts`, `dictionary/missed-words.ts`
- `hilight-head-facts-3` on the device: named in `app/left-out-of-backup.ts`, `dictionary/word-history.ts`
- `hilight-noun-readings` on the device: named in `app/left-out-of-backup.ts`, `app/noun-readings.ts`
- `hilight-particle-verbs` on the device: named in `app/left-out-of-backup.ts`, `app/particle-verbs.ts`
- `hilight-switches` on the device: named in `app/left-out-of-backup.ts`, `dictionary/remote-switches.ts`
- `hilight-translation-data` on the device: named in `app/left-out-of-backup.ts`, `translate/files.ts`
- `hilight-versions` on the device: named in `app/left-out-of-backup.ts`, `app/space.ts`
- `hilight-voice` on the device: named in `voice/built-in-voice.ts`
- `hilight-voice-data` on the device: named in `app/left-out-of-backup.ts`, `voice/built-in-voice.ts`
- `hilight-word-data` on the device: named in `app/left-out-of-backup.ts`, `text/analysers/download.ts`
- `hilight-word-histories` on the device: named in `app/left-out-of-backup.ts`, `dictionary/word-history.ts`
- `hilight-word-histories-2` on the device: named in `app/left-out-of-backup.ts`, `dictionary/word-history.ts`
- `hilight-word-histories-3` on the device: named in `app/left-out-of-backup.ts`, `dictionary/word-history.ts`
- `hilight-word-histories-4` on the device: named in `app/left-out-of-backup.ts`, `dictionary/word-history.ts`

</details>

### Is something not stored yet, and is there a copy of the reader’s words?

- **Kept in:** 4 values in memory and 6 names on the device.
- **Changed in:** 4 files. **Read in:** 13 files.
- **Can two places disagree?** Every store reports a failed write to src/storage.ts, which tries again and warns the reader.
- **Its one home:** src/storage.ts and src/app/backup-reminder.ts.

<details><summary>Everything that holds it</summary>

- `app/backup-reminder.ts#copySavedVersion`: changed in 1 file, read in 5 files
- `app/backup-risk.ts#dataKeptByBrowser`: changed in 1 file, read in 2 files
- `app/storage-warnings.ts#unsavedWarning`: changed in 1 file, read in 4 files
- `app/update-copy.ts#updateCopies`: changed in 1 file, read in 2 files
- `hilight-backup-reminder` on the device: named in `app/backup-reminder.ts`, `app/left-out-of-backup.ts`
- `hilight-backup-under-way` on the device: named in `app/backup-under-way.ts`, `app/left-out-of-backup.ts`, `app/space.ts`, `delete-everything.ts`
- `hilight-copies` on the device: named in `app/left-out-of-backup.ts`, `app/space.ts`, `app/update-copy.ts`, `delete-everything.ts`
- `hilight-delete-everything` on the device: named in `app/left-out-of-backup.ts`, `delete-everything.ts`
- `hilight-repaired` on the device: named in `vocab/db.ts`
- `hilight-repaired-` on the device: named in `app/left-out-of-backup.ts`

</details>

### What does the page tell the reader now?

- **Kept in:** 24 values in memory and 2 names on the device.
- **Changed in:** 32 files. **Read in:** 50 files.
- **Can two places disagree?** Questions and offers wait their turn in src/app/requests.ts, and there is at most one message of each kind.
- **Its one home:** src/app/requests.ts, src/app/toasts.ts and src/app/placed-message.ts.

<details><summary>Everything that holds it</summary>

- `app/announce.ts#pageSaid`: changed in 1 file, read in 2 files
- `app/announce.ts#sheetSaid`: changed in 1 file, read in 3 files
- `app/assumed-line.tsx#assumedLine`: changed in 2 files, read in 2 files
- `app/components/settings/ResetPages.tsx#asked`: changed in 1 file, read in 1 file
- `app/cover.ts#cover`: changed in 1 file, read in 4 files
- `app/cover.ts#coverLong`: changed in 1 file, read in 3 files
- `app/crash-guard.ts#unexpectedClose`: changed in 1 file, read in 3 files
- `app/crash-guard.ts#lightVisit`: changed in 2 files, read in 5 files
- `app/diary.ts#lastTime`: changed in 2 files, read in 2 files
- `app/offers.ts#sheetOverSlip`: changed in 1 file, read in 4 files
- `app/offers.ts#updateOffer`: changed in 1 file, read in 3 files
- `app/placed-message.ts#placedMessage`: changed in 3 files, read in 4 files
- `app/popup-undo.ts#popupUndo`: changed in 1 file, read in 5 files
- `app/requests.ts#waitingRequests`: changed in 1 file, read in 2 files
- `app/slip.ts#tipInSlip`: changed in 1 file, read in 3 files
- `app/tips.ts#shownTip`: changed in 1 file, read in 2 files
- `app/toasts.ts#toasts`: changed in 5 files, read in 13 files
- `app/toasts.ts#actionToast`: changed in 9 files, read in 13 files
- `app/update-changes.ts#updateChanges`: changed in 1 file, read in 2 files
- `app/update-changes.ts#updateWork`: changed in 1 file, read in 1 file
- `app/update-changes.ts#updateChangesSettled`: changed in 1 file, read in 1 file
- `app/update-changes.ts#whatChangedOnScreen`: changed in 1 file, read in 4 files
- `app/what-changed.ts#due`: changed in 1 file, read in 1 file
- `app/what-changed.ts#knownHiddenDue`: changed in 1 file, read in 1 file
- `hilight-in-use` on the device: named in `app/crash-guard.ts`, `app/left-out-of-backup.ts`
- `hilight-tab-` on the device: named in `app/crash-guard.ts`, `app/left-out-of-backup.ts`

</details>

### What has this reader been told or asked once?

- **Kept in:** 5 values in memory and 18 names on the device.
- **Changed in:** 3 files. **Read in:** 5 files.
- **Can two places disagree?** Each is a note of its own that something was shown. A second tab can at worst show it once more.
- **Its one home:** As now.

<details><summary>Everything that holds it</summary>

- `app/components/HomeScreenMove.tsx#welcomePutAway`: changed in 1 file, read in 1 file
- `app/requests.ts#readSinceEnd`: changed in 1 file, read in 1 file
- `app/requests.ts#readThisVisit`: changed in 1 file, read in 1 file
- `app/vertical-foot.ts#readingOrderSeen`: changed in 1 file, read in 2 files
- `app/vertical-foot.ts#pageButtonUsed`: changed in 1 file, read in 2 files
- `hilight-beginner-slip-shown` on the device: named in `app/beginner-slip.ts`, `app/left-out-of-backup.ts`
- `hilight-chapter-end-seen` on the device: named in `app/chapter-end.tsx`, `app/left-out-of-backup.ts`
- `hilight-hanja-asked` on the device: named in `app/hanja-question.ts`, `app/left-out-of-backup.ts`
- `hilight-home-screen-invite` on the device: named in `app/home-screen-invite.ts`, `app/left-out-of-backup.ts`
- `hilight-home-screen-note` on the device: named in `app/left-out-of-backup.ts`, `home-screen.ts`
- `hilight-keep-data-note` on the device: named in `app/left-out-of-backup.ts`, `app/persist.ts`
- `hilight-last-visit` on the device: named in `app/left-out-of-backup.ts`, `app/level-names.ts`
- `hilight-new-to` on the device: named in `app/left-out-of-backup.ts`
- `hilight-next-page-used` on the device: named in `app/left-out-of-backup.ts`, `app/vertical-foot.ts`
- `hilight-panel-tap-hint` on the device: named in `app/components/vocab/PanelTapHint.tsx`, `app/left-out-of-backup.ts`
- `hilight-read-since-end` on the device: named in `app/left-out-of-backup.ts`, `app/requests.ts`
- `hilight-sort-first-shown` on the device: named in `app/sort-first.tsx`
- `hilight-told-kept-here` on the device: named in `app/kept-here.ts`, `app/left-out-of-backup.ts`
- `hilight-told-known-hidden` on the device: named in `app/left-out-of-backup.ts`, `app/what-changed.ts`
- `hilight-told-quieter-screen` on the device: named in `app/left-out-of-backup.ts`, `app/what-changed.ts`
- `hilight-translation-invite` on the device: named in `app/left-out-of-backup.ts`, `app/translation-invite.ts`
- `hilight-version-seen` on the device: named in `app/left-out-of-backup.ts`, `app/update-copy.ts`
- `hilight-vertical-order-seen` on the device: named in `app/left-out-of-backup.ts`, `app/vertical-foot.ts`

</details>

### Which one-time work on older saved words has been done?

- **Kept in:** 0 values in memory and 16 names on the device.
- **Changed in:** none found. **Read in:** none found.
- **Can two places disagree?** Each piece of work notes for each language that it is done, and is written so that doing it twice changes nothing more.
- **Its one home:** As now.

<details><summary>Everything that holds it</summary>

- `hilight-analysers-converted` on the device: named in `app/marked-without-pack.ts`
- `hilight-apostrophes-joined` on the device: named in `app/join-words.ts`, `app/left-out-of-backup.ts`
- `hilight-book-reading-kept` on the device: named in `app/book-reading.ts`, `app/left-out-of-backup.ts`
- `hilight-encounters` on the device: named in `app/backup-records.ts`, `app/encounters.ts`
- `hilight-joined-given-back` on the device: named in `app/joined-back.ts`, `app/left-out-of-backup.ts`
- `hilight-left-on-another-form` on the device: named in `app/left-out-of-backup.ts`, `app/noun-readings.ts`
- `hilight-levels-given-back` on the device: named in `app/give-back-levels.ts`, `app/left-out-of-backup.ts`
- `hilight-levels-kept-shown` on the device: named in `app/keep-shown-levels.ts`
- `hilight-made` on the device: named in `import/book-file.ts`
- `hilight-marked-without-pack` on the device: named in `app/marked-without-pack.ts`
- `hilight-moved-on-reopening` on the device: named in `app/left-out-of-backup.ts`, `app/moved-on-reopening.ts`
- `hilight-names-given-back` on the device: named in `app/left-out-of-backup.ts`, `app/names-given-back.ts`
- `hilight-phrases-in-patterns` on the device: named in `app/fold-patterns.ts`, `app/left-out-of-backup.ts`
- `hilight-thai-words-apart` on the device: named in `app/left-out-of-backup.ts`, `app/thai-words-apart.ts`
- `hilight-words-before-forms` on the device: named in `app/left-out-of-backup.ts`, `vocab/before-forms.ts`
- `hilight-words-joined` on the device: named in `app/join-words.ts`, `app/left-out-of-backup.ts`

</details>

### How do the book’s words look right now, and how are they counted?

- **Kept in:** 14 values in memory and 0 names on the device.
- **Changed in:** 13 files. **Read in:** 25 files.
- **Can two places disagree?** These are worked out from the book and the saved words, and worked out again when either changes. Other browser tests compare the counts on different screens.
- **Its one home:** As now.

<details><summary>Everything that holds it</summary>

- `app/analyser-state.ts#shownBookSplitting`: changed in 1 file, read in 3 files
- `app/analyser-state.ts#wordSplitting`: changed in 5 files, read in 7 files
- `app/analyser-state.ts#bookSplitting`: changed in 1 file, read in 9 files
- `app/book-as-read.ts#asRead`: changed in 1 file, read in 4 files
- `app/book-coverage.ts#tallied`: changed in 1 file, read in 1 file
- `app/book-coverage.ts#stripTallied`: changed in 1 file, read in 1 file
- `app/book-coverage.ts#phrasesFound`: changed in 1 file, read in 1 file
- `app/book-words.ts#scan`: changed in 1 file, read in 1 file
- `app/compare-books.ts#comparisonsWanted`: changed in 1 file, read in 3 files
- `app/compare-books.ts#words`: changed in 1 file, read in 1 file
- `app/compare-books.ts#bookWords`: changed in 1 file, read in 2 files
- `app/name-search.ts#nameSearch`: changed in 1 file, read in 1 file
- `app/pronominal-senses.ts#foundVersion`: changed in 1 file, read in 1 file
- `phrases/recognise.ts#chunksDrawn`: changed in 1 file, read in 1 file

</details>

### How is this screen laid out, and what is the reader pointing with?

- **Kept in:** 4 values in memory and 4 names on the device.
- **Changed in:** 5 files. **Read in:** 9 files.
- **Can two places disagree?** Each belongs to this screen and has one file that sets it.
- **Its one home:** As now.

<details><summary>Everything that holds it</summary>

- `app/components/Toasts.tsx#footersMoved`: changed in 2 files, read in 3 files
- `app/input-modality.ts#mouseInUse`: changed in 1 file, read in 1 file
- `app/reading-settings.ts#referenceSplit`: changed in 1 file, read in 4 files
- `app/unasked.ts#handsAtRest`: changed in 1 file, read in 1 file
- `hilight-column-width` on the device: named in `app/panel-width.ts`
- `hilight-column-width-` on the device: named in `app/left-out-of-backup.ts`
- `hilight-ref-split` on the device: named in `app/left-out-of-backup.ts`, `app/reading-settings.ts`
- `hilight-vocab-width` on the device: named in `app/left-out-of-backup.ts`, `app/panel-width.ts`

</details>

### What does HiLight count about its use?

- **Kept in:** 3 values in memory and 3 names on the device.
- **Changed in:** 2 files. **Read in:** 3 files.
- **Can two places disagree?** Both are choices of the reader’s, each with one file.
- **Its one home:** src/app/use-record.ts and src/app/visit-count.ts.

<details><summary>Everything that holds it</summary>

- `app/use-record.ts#useRecordOn`: changed in 1 file, read in 2 files
- `app/use-record.ts#useRecordVersion`: changed in 1 file, read in 2 files
- `app/visit-count.ts#on`: changed in 1 file, read in 1 file
- `hilight-use-record` on the device: named in `app/left-out-of-backup.ts`, `app/use-record.ts`
- `hilight-use-record-` on the device: named in `app/left-out-of-backup.ts`
- `hilight-visit-count` on the device: named in `app/visit-count.ts`

</details>
