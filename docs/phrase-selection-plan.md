# Plan: select several words, translate them, save phrases

Asked for by the owner on 2026-11-26, in a side session that built sentence translation. To be scheduled by the main session when its current work is committed. Three sprints; points as elsewhere (1 = an hour or two, 3 = about a day, 5 = two to three days).

## What the owner asked for

1. Drag across several words in the book and get them translated, the same way "Translate sentence" translates a sentence.
2. Under the translation, each word of the selection with its definition, in order, like the normal definition popup.
3. Save a phrase, in a category of its own, apart from words.

A sketch was shown and accepted: the selected words tinted on the page; a sheet with the phrase, its translation, one compact line per word (printed form, dictionary form where it differs, first meanings, grammar note), and two actions, "Whole sentence" and "Join as one word". All wording in this plan is placeholder text for the owner's writer.

## What exists to build on

- `src/translate/translator.ts`: `translationSupport`, `translate`, `translationLink`, `targetLanguage`. Routes: the browser's own translator (desktop Chrome and Edge); an on-device engine (Mozilla's, for Safari, Firefox and phones) when the build names a model host (`.env.production`, `VITE_TRANSLATION_MODELS`, `VITE_TRANSLATION_PAIRS`); else a link.
- `src/app/sentence.ts`: `sentenceAround(span, language)` returns the sentence's text and its word spans; `markSentence` tints them (`.hl-sentence` in `book-words.css`).
- `src/app/components/SentenceTranslation.tsx`: the button and its states in the definition popup.
- `src/reader/gestures.ts`: tap, long-press, right-click, edge taps; a long-press near a word counts as on it.
- Corrections: `joinWords` in `src/app/corrections.ts`; "Join with next two" in `WordFix.tsx`.
- Words' dictionary forms, grammar words and names: `Token` in `src/text/tokenizer.ts`.

## Sprint A: select and translate (11 points)

| Story | Points | Done when |
|---|---|---|
| A.1 Selecting by gesture. Touch: a long-press opens the word as today; dragging without lifting grows the selection word by word. Mouse: press on a word and drag; a plain click still changes the word's status. The selection snaps to whole words, stays inside one block of text, may cross a sentence end, and scrolls the page when the finger nears the top or bottom edge. Escape or a tap elsewhere clears it. | 5 | Browser tests (`e2e/`) for touch and mouse: a drag over three words selects exactly those; a long-press without movement is still a single-word lookup; a scroll gesture that starts on a word still scrolls; vertical Japanese and right-to-left Arabic select in reading order. |
| A.2 The phrase sheet. The popup shows the phrase as printed, its translation, and the source of the translation. A short phrase is translated in the context of its sentence where the translator allows it (translate the sentence, then the phrase alone; show the phrase's own translation, and the sentence's on request), since a phrase alone often translates worse. | 3 | "no mostraba señales" shows "showed no signs"; with no translator available the sheet shows the link, as the sentence button does. |
| A.3 The words in order. One compact line per word of the selection: printed form, dictionary form where it differs, the first one or two meanings, the grammar note for an inflected form. At most eight lines, the rest on request. Grammar words (Japanese particles) are left out; words the reader has marked known are collapsed. A tap on a line opens that word's full definition. Lookups run a few at a time and are cancelled when the selection changes. Chinese and Japanese lines come from the local dictionary at once. | 3 | A five-word Spanish selection shows five lines within the time of a normal lookup; a 20-word selection does not send 20 requests at once. |
| A.4 Actions: "Whole sentence" widens the selection to the sentence; "Join as one word" stores the existing join correction for the selected run (any length), replacing "Join with next two". | 1 | |

Open in sprint A: which element the selection is drawn with (the `.hl-sentence` tint works for a start), and how the sheet behaves when the selection is longer than the screen.

### Sprint A: done (2026-11-28)

What was built differs from the stories above where the owner's later request (the level ring, below in the test report) needed it. Details and measurements are in `docs/real-book-test-report.md`, "Phrase selection, sprint A: result".

| Story | State | What was decided |
|---|---|---|
| A.1 | Done, with a different start | A phrase starts with a drag along the line that begins before the hold time is up, not with a long press followed by a drag: "hold, then slide" is kept for the level ring. The selection snaps to whole words, stays in one block, and stops at 12 words; the sheet says which limit was hit. A tap elsewhere or Escape clears it. No scrolling while dragging near the screen's edge: with 12 words in one block it was not needed. Browser tests: touch and mouse over three words, scrolling, tap, long press, Arabic right to left, vertical Japanese. |
| A.2 | Done in part | The sheet shows the phrase and translates it at once by the sentence route (`SentenceTranslation` with a `phrase` text: browser translator, then the on-device engine with its download question, then the link). The phrase is translated on its own; translating it inside its sentence was not tried. |
| A.3 | Done | One line per word in order: the word in its level's mark, the dictionary form where it differs, the first meaning. Eight lines, the rest under "N more words". Names and grammar words have no line; words marked known show the word alone and are not looked up; Chinese and Japanese lines use the analyser's gloss at once. Lookups go two at a time, from the cache first, and stop when the sheet closes. A line opens that word's definition, which has "Back to the phrase". |
| A.4 | Not done | "Whole sentence" and "Join as one word" were left for later: the sheet of this sprint has no actions. |

The gestures on a word, as one table (A.1 and the ring's R.1):

| Gesture | Touch | Mouse | Keyboard |
|---|---|---|---|
| Tap / click | The word moves one level along | The same | (Review's digits, the popup's digits) |
| Hold still 500 ms | The definition | The same, and right-click | Enter in review, D |
| Hold, then slide | Kept free for the level ring (R.1); today a slide after the hold does nothing more | Not used | |
| Drag starting on a word, past 10 px before 500 ms | Mostly along the line: selects a phrase. Mostly across the line: scrolls (the browser's own scrolling) | Any direction: selects a phrase | Shift with the forward / back arrow, with a definition or phrase open |
| Shift+click | | Extends the open word or phrase to the clicked word | |

Two ways to start a phrase were tried in the browser tests' touch emulation: (a) the drag along the line above, and (b) with a word's definition open, a tap on another word extends to it. Both selected the phrase. (a) is one motion; (b) took a long press and a second tap, and it changes what a tap on the page means while the popup is open (today it closes the popup). (a) needs `touch-action: pan-y` on the text (`pan-x` in vertical text): with the browser's default the sideways drag was taken by the browser and cancelled. (a) was chosen; Shift+click and Shift+arrow come from (b) for a mouse and the keyboard.

## Sprint B: save phrases (10 points)

| Story | Points | Done when |
|---|---|---|
| B.1 A store for phrases, apart from words: language, the phrase as printed, its words' dictionary forms in order, the translation at the time of saving, the sentence and book it came from, a status, the date. Storage failures behave as for words (`src/storage.ts`, the vocabulary's in-memory fallback). | 3 | Saving, changing and removing a phrase survive a reload; tests with storage made to fail. |
| B.2 Saving from the sheet: a status control like the word popup's. Saving a phrase does not change the status of its words; each word's line has its own status control. Undo as for words. | 2 | |
| B.3 The vocabulary panel gets a switch between Words and Phrases. A phrase row shows the phrase, its translation and its sentence; a tap opens the sheet. Phrases never count towards the word counts. Filters and search work for phrases. | 3 | |
| B.4 Backup and import include phrases (merge on restore, as for corrections). | 1 | A round trip keeps them. |
| B.5 The interface text added in sprints A and B goes into `docs/interface-text.md` for the writer. | 1 | |

Decided with the owner: phrases are a category of their own; saving a phrase does not save its words.

### Sprint B: done (2026-11-30), except B.5

| Story | State | What was decided |
|---|---|---|
| B.1 | Done | `src/phrases/store.ts` (in-memory per language, written through, same failure behaviour as `vocabulary.ts`) over a new database `hilight-phrases` v1 (`src/phrases/db.ts`); `hilight-vocab` and `hilight-library` are untouched. A row holds language, id (the words' saved forms joined by a space, so the same words in the same order are one phrase), the phrase as printed, its words, translation, sentence, book title, level and date. A failed write is reported once as the new storage problem `phrases-not-saved` and written with the next change. Tests: `tests/phrase-store.test.ts`, `tests/phrase-store-failure.test.ts`. |
| B.2 | Done | The sheet has the status control of the word popup (Unknown, then the reader's levels, Known). A level other than Unknown saves the phrase with the translation shown at that moment; Unknown forgets it. Words' statuses are never touched. Undo: an inline line in the sheet ("Phrase saved as learning", Undo) and the usual undo toast, which sits under the sheet (the popup's z-index is above the toast's), so the inline line is the one a reader sees. The word popup itself has no undo for a status change; this one does. |
| B.3 | Done | Words / Phrases switch at the top of the vocabulary panel. A phrase row: phrase in its level's mark, status name, translation, sentence; a tap opens the sheet (`openSavedPhrase`: no words on the page, so the sheet shows what was saved, not the word lines). Search covers phrase, translation and sentence; the status filters count phrases. The book row, names row, Practice and Mark-known buttons are hidden under Phrases. Phrases are not in `savedCount`, the bottom bar or the word list. |
| B.4 | Done | The backup has a `phrases` array; a file without it restores as before. A restored phrase replaces the stored one with the same words; other phrases stay. The restore notice adds "N phrases". |
| B.5 | Not done | Left for the writer's pass after sprint C and the other session's popup work. |

Not done in B: a saved phrase opened from the panel has no word lines and no live translation; the book's own page is not scrolled to it.

## Sprint C: phrases in the book (9 points)

| Story | Points | Done when |
|---|---|---|
| C.1 A saved phrase is recognised where it occurs again: the same dictionary forms, in the same order, adjacent, within one block. It gets a mark that can be told apart from the word marks without colour alone (a thin bracket under the whole phrase; the words inside keep their own marks). A long-press on a word inside it offers the phrase first. | 5 | "no mostraban señales" is marked after "no mostraba señales" was saved; a 30,000-word section still shows in well under a second (the browser tests print this). |
| C.2 Phrases in review and in the practice cards, after words or mixed, as a setting. | 2 | |
| C.3 A reader test of the whole feature at phone size in Spanish, Japanese and Arabic, and fixes. | 2 | Results in the test report. |

Changed by the owner on 2026-11-30, and these replace what C.1 says about the mark:

- A saved phrase is shown as one chunk wherever it occurs: one highlight in the phrase's level across all its words and the spaces between them, in place of the words' own marks. This holds also when some of its words are known. The purpose is to see at a glance which whole chunks have been met before. The words keep their own levels in storage; only the drawing changes. Still to decide when built: how a chunk at a level whose mark is an underline differs from a row of underlined words (the mark must run under the spaces too), and what is drawn where two saved phrases overlap.
- The selection itself (while choosing words, and while the sheet is open) is drawn as the dark outline used for the word whose definition is open, as one outline around the whole phrase, also over a line break. The tint of sprint A goes.
- Fault on the owner's phone: when a selection reaches the end of a line and the finger moves down to continue on the next line, the page scrolls instead. Once a selection has started, the page must not scroll until the finger lifts. Sprint A allowed vertical movement to the browser for the whole touch (`touch-action: pan-y`); the test browser did not scroll here, the phone's does. To check in the iOS simulator's Safari as well as in the browser tests.

Left for later: phrases whose words are not adjacent ("no ... ni"), and suggested phrases.

### Sprint C: done (2026-11-30), except C.3

| Story | State | What was decided |
|---|---|---|
| Phone fault | Fixed in Chrome; not checked in Safari | While a finger selects, every `touchmove` is cancelled by a non-passive listener on the text (`gestures.ts`); the pointermove of the same movement comes first, so the move that starts the selection is cancelled too. `touch-action: pan-y` stays, so a swipe across the lines that starts on a word still scrolls. The selection follows the finger onto other lines of the paragraph. Browser test: `phrases.e2e.mjs`, a finger along the end of a line and down onto the next (every touchmove of the drag cancelled, the page still). The iOS simulator could not be started on this Mac (no full Xcode), so Safari is not verified. |
| Outline | Done | The tint is gone. One outline in the focused word's line (2 px, `--text`, rounded corners) is drawn as an SVG over the text (`src/phrases/outline.ts`): no element of the text changes, so nothing moves. Line fragments that overlap along the line are joined into one shape; a short phrase over a line break (end of one line, start of the next) gives two boxes, since those fragments do not overlap. Works from the boxes the browser gives, so horizontal, right-to-left and vertical text are drawn alike; light and dark through `--text`. |
| C.1 | Done | A saved phrase is found where its words' dictionary forms follow each other in order within one block (`src/phrases/chunks.ts`). Forms come from the lemma cache and from every entry this session reads or looks up (`src/phrases/forms.ts`); a form learned from an inflected entry is added to the lemma cache, so a chunk found through it is there after a reload. Each block is matched as its words are marked (also in slices); a phrase saved, changed or forgotten, or a form arriving that could make a new occurrence, matches the shown section again (`src/phrases/recognise.ts`, forms gathered for 150 ms). The chunk is a `<span class="hl-chunk">` around the words and spaces, with the phrase's level; the words inside draw no mark of their own, known ones included; storage is unchanged. Decided: a level with a line draws one unbroken line under the whole phrase, spaces included (a row of words has a gap at each space); a level with no mark draws nothing, and the words inside lose their marks too. Where two occurrences overlap, the one with more words wins, then the one that starts earlier; of two saved phrases on the same words, the one saved with the printed words, then the older. A long press on a word in a chunk opens the phrase's sheet with "Only “word” →" at the top, which opens the word with "Back to the phrase". A tap still moves the word itself along. Times for the 30,000-word section are in `large.e2e.mjs` (with 20 saved phrases, about 2,000 chunks). |
| C.2 | Done | The word-by-word mode stops on a chunk once: its sheet, with Previous / Next and the keys N, P and the arrows; the next step leaves from the chunk's end. A chunk whose words the mode would all pass over (known, with "Stop on every word" off) is passed over too. Practice: Settings → Practice → "Saved phrases": After words (the default), Mixed (a word and a phrase in turn), Off (`hilight-practice-phrases`). A phrase card shows the phrase, and on the back the translation saved with it (or the other way round with "Meaning first"); the sentence it came from when sentences are on. Answers go to their own records (`hilight-practice-phrase-records`) and never change a level. |
| C.3 | Not done | |

## Notes on words and phrases (asked for later the same day)

The owner: "it would be nice if in the definition menu you could add a short note to the word or phrase you're looking up as well".

| Story | Points | Done when |
|---|---|---|
| N.1 A note on a word: a short text the reader writes in the definition popup, kept per language and dictionary form, shown in the popup whenever that word is opened and in the word's detail in the vocabulary panel. Adding a note does not change the word's status. Empty text removes the note. The field must not close the popup or trigger shortcuts while typing, and must stay above the phone keyboard (the dictionary-form field already solves both). | 3 | A note typed on "mostraba" shows again on "mostró"; it survives a reload; storage failures behave as for words. |
| N.2 The same on a phrase, stored with the phrase (sprint B's store). | 1 | |
| N.3 Notes in the backup file, in search in the vocabulary panel, and marked in the list (a small icon on rows that have one). | 2 | |

N.1 does not depend on phrase selection and can be done first.

### Notes: done (2026-11-30)

| Story | State | What was decided |
|---|---|---|
| N.1 | Done | A new database `hilight-notes` v1 (`src/notes/db.ts`, one store keyed by language and word); `hilight-vocab` is untouched. `src/notes/store.ts` is built as the phrase store (in memory per language, written through, a failed write kept and reported once as the new storage problem `notes-not-saved`, with the words' and phrases' "download a backup" notice). A note is kept under the word a level follows (`levelForms.formOf`, `src/notes/notes.ts`), so a note written on "mostraba" is kept under "mostrar" and shows on "mostraban". When a word's dictionary form becomes known or changes (the forms' own notice, as for levels in F1, and when a language is read), its note moves to the new form; a note meeting another note there is joined to it on a new line (a text inside the other is kept once). A dictionary form typed in Fix this word moves the note kept under the printed word to that form, and the correction's undo moves it back (`src/app/note-corrections.ts`); a note kept under a form other forms share stays. In the popup (`NoteField.tsx`) the note is in the scrolling part, under the definition and above "Last looked up": "Add a note" when there is none, else "Note", the text and "Edit note"; writing shows a field with Save and Cancel. Enter saves, Shift+Enter is a new line, Escape cancels (and does not close the popup); other keys reach only the field. Leaving the word while writing (Next, a tap on the page) saves what was written. Saving it empty removes the note, with "Note removed" and Undo in the state line. The menu keeps its four rows. On a phone the sheet grows upwards from its bottom edge, so the level row and Previous / Next keep their place while the field opens (browser test); the field is inside the form the popup already scrolls into view when the keyboard takes part of the screen. A note changes no level; a word without a level can have one. The vocabulary panel shows the note at the top of a word's detail. |
| N.2 | Done | The phrase row's optional `note` (no version change; `cleanPhrase` keeps it, older rows read as before). The sheet shows it under the translation, for a saved phrase only: a phrase not saved has no row to keep it in, so the note appears once a status is chosen. |
| N.3 | Done | The backup has a `notes` array (word notes; phrase notes are in their rows). A file without it restores as before. Restore merges: a restored note on a word or phrase that has a different note here keeps both texts, joined. The restore notice adds "N notes". The panel's search finds words and phrases by their note's text; a row with a note has a small note icon (words and phrases); a phrase row also shows the note's text. Words that have a note but no level are listed with the saved words. Tests: `tests/notes-store.test.ts`, `tests/notes-store-failure.test.ts`, `tests/notes-backup.test.ts`, browser tests in `e2e/notes.e2e.mjs`. |

Not done in N: the note on a word is not shown on the word in the book (no mark on the page), and the dictionary-form undo moves a note back only within the session that made the correction. On a long entry "Add a note" is below the sheet's default height and is reached by scrolling the definition, as the story places it in the scrolling part.

## Practising a word inside its phrases (asked for 2026-11-30)

The owner: use the saved phrases that contain a word as their own kind of practice session, so a word that occurs in several saved phrases is practised for what it means in each of them, and not only for what it means in general.

What this resembles in language teaching, from memory and not checked against sources for this note: cloze deletion cards (Anki's cloze type; Clozemaster is built on them), "sentence mining" among immersion learners (one unknown item per saved sentence), the lexical approach (Michael Lewis: vocabulary is learned as chunks and collocations), and concordance lines in data-driven learning (several real occurrences of one word side by side, the learner works out what differs).

| Story | Points | Done when |
|---|---|---|
| P.1 An index from a dictionary form to the saved phrases that contain it, kept up to date as phrases are saved and removed | 1 | |
| P.2 A card with a gap: the saved phrase (or its sentence) with one word blanked, the phrase's translation as the hint; the reader recalls the word, turns the card, grades it. Scheduled per phrase and gap, apart from the word's own schedule | 3 | A word in three phrases gives three cards, each with its own due date. |
| P.3 A card for meaning in place: the phrase with the word marked; the reader recalls what the word means here; the back shows the phrase's translation and the word's general dictionary meaning beside it | 2 | |
| P.4 A side-by-side card for a word in two or more saved phrases: all its phrases listed, translations hidden until turned | 2 | Only offered when a word has at least two phrases. |
| P.5 A session type "Phrases" in practice, with a setting for which of the three cards it uses; the word's own level is not changed by these cards | 2 | |

10 points. Depends on sprint B's store and on C.2 (phrases in practice). Open: which word is blanked when a phrase has several words not yet known (one card per such word, or the reader chooses when saving).

### Practising a word inside its phrases: done (2026-11-30)

| Story | State | What was decided |
|---|---|---|
| P.1 | Done | `src/phrases/word-index.ts` builds the index from a dictionary form (the form a level follows) to its places in the saved phrases and their variants; `word-index-live.ts` keeps one per language and builds it again after a phrase is saved, changed, removed or read, or a dictionary form becomes known. |
| P.2 | Done | `src/practice/phrase-words.ts`. One gap card per phrase and word, for the phrase's content words (not grammar words, `grammar-words.ts`, nor words set aside) that are not known, the less known first (the reader's order of levels), at most three per phrase. The front asks "Which word is missing?" over the phrase with the word blanked, or its sentence when sentences are on and the phrase is found in it; the hint is the translation, or for a phrase saved without one its sentence (blanked too). The back fills the word in and gives its dictionary form where it differs. |
| P.3 | Done | Only for a phrase saved with a translation. "What does “word” mean here?" over the phrase with the word marked (and its sentence when sentences are on); the back shows "The phrase" with the translation and "word in the dictionary" with its first meanings, beside each other on a wide screen and one under the other on a phone. |
| P.4 | Done | One card per word found in two or more saved phrases (a variant counts for its phrase), not a grammar word and not known: "What does “word” mean in each?" over every phrase with the word marked; the translations appear under each when turned. |
| P.5 | Done | The practice start screen has "Saved words" / "Words in phrases" when the language has saved phrases. Settings → Practice has three switches for the kinds (default: gap and side by side; `hilight-practice-phrase-word-cards`). Records under the new key `hilight-practice-phrase-words` (by card: kind, form and phrase id), in the backup as `phraseWordPractice` (merged card by card, the later review wins) with the setting as `practicePhraseWordCards`. These cards change no level and no other record. The session's end now names what was practised: "3 words", "2 phrases", "3 words and 2 phrases", or "5 cards" for words in phrases. Tests: `tests/phrase-words.test.tsx`, the browser test `notes:wordsInPhrasesSessionWithAGapCardAndASideBySideCard`. |

Not done in P: a card's key holds the word's dictionary form, so a word whose form becomes known after its cards were answered gets new cards (the old records stay until their phrase is removed). The level chips of the start screen do not filter these cards. The records of whole-phrase cards (`hilight-practice-phrase-records`) and the "Saved phrases" setting are still not in the backup (from sprint C, unchanged here).

## A saved expression met again in another shape (asked 2026-11-30)

The owner saved "sin darse cuenta" and later read "no se dio cuenta". Nothing on the page says the expression has been met before; only "cuenta" carries its own word level. Sprint C's rule (the same dictionary forms, in the same order, adjacent) does not match: "sin" is absent, and "darse" is one word in the saved phrase while the page has "se" and "dio" apart and in the other order.

What the reader recognises is the core of the expression ("dar(se) cuenta"), not the words saved around it. Proposed, in three parts:

| Story | Points | Done when |
|---|---|---|
| V.1 A partial match: two or more content words of a saved phrase (not grammar words) with the same dictionary forms, in the saved order, adjacent or with only grammar words between them. A verb saved with an attached pronoun ("darse") counts as its verb ("dar"), taken from the dictionary's own "reflexive of" link, not from a rule per language | 3 | "dio cuenta" is found from "sin darse cuenta"; "la cuenta" alone is not; the 30,000-word section's timing is printed and stays close to the full-match figure. |
| V.2 It is drawn more weakly than a full match and differently in shape, since it is a guess: a dotted line in the phrase's level under the matched words, the words keeping their own marks. The popup of either word, and the sheet when the words are selected, says "Like your phrase: sin darse cuenta" with a way to open it | 2 | A reader can tell at a glance: full chunk = the phrase as saved; dotted = part of a saved phrase. |
| V.3 The reader settles it once: "Same expression" stores this shape as a variant of the saved phrase (its own words and sentence kept with the phrase; from then on it is a full chunk, and it appears under the phrase in the vocabulary panel and in practice as a second example); "Not the same" stops the suggestion for that pair of words | 3 | After "Same expression" on "dio cuenta", "se dieron cuenta" is a full chunk too. Variants are in the backup. |

| V.4 To try out (owner, 2026-11-30): when saving a phrase, the reader can tap a word in the sheet to set it aside as surroundings ("sin"). The expression is then the remaining words, and it matches in full wherever they occur. Built so that it can be removed again if it adds little | 2 | The owner has tried it on their own book and said keep or drop. |

10 points. After the forms sprints, since the matching uses dictionary forms. The owner agreed to the dotted line (V.2) on 2026-11-30.

### Saved expression in another shape: done (2026-11-30)

| Story | State | What was decided |
|---|---|---|
| V.1 | Done | `findMarks` in `src/phrases/chunks.ts`. A partial match is two or more of a saved phrase's content words with its dictionary forms, in its order (any of them may be left out, the order kept), with at most three grammar words in a row between them and no other word, within one block. A full match is looked for first and always wins: words taken by a chunk are never part of a partial match. No partial match when every word matched is among the language's commonest words, nor for a run of forms the reader declined. A verb saved with an attached pronoun counts as its verb through the table of forms ("darse" → dar); the dictionary's "reflexive of" link was not used. Grammar words (`src/phrases/grammar-words.ts`): the analyser's own mark where there is one (Japanese, `data-grammar`); hand-written lists of articles, pronouns, prepositions, conjunctions, auxiliaries and the most frequent adverbs for Spanish, Norwegian (nb, nn, no), Arabic, English, French, German, Italian and Portuguese, plus every word of one letter; any other language takes words of one or two letters, except Chinese, Japanese and Korean (none). The tables of forms carry no frequencies, so "the commonest words" is a short hand-written list per language (Spanish, Norwegian, Arabic, English, French, German) plus the grammar words. Times for the 30,000-word section with 20 saved phrases (`large.e2e.mjs`, same machine): shown in 399 ms before and 399 ms after; CPU slowed 4×, first screen 248 → 280 ms, all of it marked 1,886 → 2,030 ms. Tests: `tests/phrase-partial.test.ts`. |
| V.2 | Done | `<span class="hl-partial">` around the words matched and the grammar words between them, with the phrase's level, id and forms; the words keep their own marks. Drawn as a dotted text decoration, 2 px, in the level's colour (`--level-text`), 0.42 em under the baseline (a word's own line is at 0.22 em, a name's dots are 1 px at 0.22 em), so the shape differs from a chunk (solid line or tint) and from an underlined word (solid line under one word) without colour; in vertical text on the column's left, outside the word's line; forced colours: CanvasText. Screenshots looked at: light, sepia and dark at 375 px and desktop, Arabic (right to left) and vertical Japanese. The state line of either word's popup says "Like your phrase: {phrase}", the phrase a link that opens the saved phrase, above "Status of …" where that shows. Selecting exactly the matched words (grammar words between them allowed) shows the same line in the sheet. |
| V.3 | Done | "Same expression" and "Not the same" in that line (`LikePhrase.tsx`, `src/phrases/variants.ts`), each with Undo in the state line. A variant is kept in the phrase's row (`variants`: printed text from the first to the last word matched, the words, their dictionary forms, the sentence, the date) and is a full chunk wherever those forms follow each other with only grammar words between them. "Not the same" stores the run of forms in `notSame`; it stops the suggestion wherever those forms occur. Both fields are optional: older rows and backups read as before (`cleanPhrase`), the backup carries them, no database version change. The vocabulary panel shows each variant under its phrase ("Also as …" with its sentence); a practice card shows the last variant as a second example (its sentence with it marked when sentences are on, else "Also as …"; blanked while the meaning is the question). Browser tests: `e2e/phrases-partial.e2e.mjs`. |
| V.4 | Built as a trial | `src/phrases/aside.ts` and the row's field `aside` (places of the words set aside). In the sheet each word's line has "Set aside" / "Bring back" beside it (a tap on the line itself still opens the word's definition, as in sprint A); a word set aside is struck through and dimmed; at least two words stay. Before saving the choice is the sheet's and is saved with the phrase; after saving it changes the stored row. The expression is then the other words, a full chunk wherever they occur in order with grammar words, or in a set-aside word's place any one word, between them. Offered only for a phrase of three or more words whose saved row has the page's words (not for a chunk of another inflection or a variant, nor in a saved phrase opened from the panel). To remove: delete `aside.ts`, the `aside` field in `db.ts`, its lines in `cleanPhrase` (store.ts), the `expressionOf` call in `chunkPatterns` (chunks.ts), and `useAside`, the `aside` props and the "Set aside" button in `PhraseSheet.tsx`, with their styles (`.phrase-word-set-aside`, `.phrase-word-aside` in style.css). Waiting for the owner's try on their own book. |

## Risks

- The gesture. Long-press-then-drag must not fight scrolling or the browser's own text selection; this is why A.1 is five points and has browser tests first.
- Translating a phrase out of context. Measured on sentences only so far; A.2 should compare a few phrases with and without their sentence before choosing.
- Request volume. A.3 needs the lookups' existing cancellation and a low concurrency; Wiktionary refuses bursts.
