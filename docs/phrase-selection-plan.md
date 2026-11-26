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

## Sprint B: save phrases (10 points)

| Story | Points | Done when |
|---|---|---|
| B.1 A store for phrases, apart from words: language, the phrase as printed, its words' dictionary forms in order, the translation at the time of saving, the sentence and book it came from, a status, the date. Storage failures behave as for words (`src/storage.ts`, the vocabulary's in-memory fallback). | 3 | Saving, changing and removing a phrase survive a reload; tests with storage made to fail. |
| B.2 Saving from the sheet: a status control like the word popup's. Saving a phrase does not change the status of its words; each word's line has its own status control. Undo as for words. | 2 | |
| B.3 The vocabulary panel gets a switch between Words and Phrases. A phrase row shows the phrase, its translation and its sentence; a tap opens the sheet. Phrases never count towards the word counts. Filters and search work for phrases. | 3 | |
| B.4 Backup and import include phrases (merge on restore, as for corrections). | 1 | A round trip keeps them. |
| B.5 The interface text added in sprints A and B goes into `docs/interface-text.md` for the writer. | 1 | |

Decided with the owner: phrases are a category of their own; saving a phrase does not save its words.

## Sprint C: phrases in the book (9 points)

| Story | Points | Done when |
|---|---|---|
| C.1 A saved phrase is recognised where it occurs again: the same dictionary forms, in the same order, adjacent, within one block. It gets a mark that can be told apart from the word marks without colour alone (a thin bracket under the whole phrase; the words inside keep their own marks). A long-press on a word inside it offers the phrase first. | 5 | "no mostraban señales" is marked after "no mostraba señales" was saved; a 30,000-word section still shows in well under a second (the browser tests print this). |
| C.2 Phrases in review and in the practice cards, after words or mixed, as a setting. | 2 | |
| C.3 A reader test of the whole feature at phone size in Spanish, Japanese and Arabic, and fixes. | 2 | Results in the test report. |

Left for later: phrases whose words are not adjacent ("no ... ni"), and suggested phrases.

## Notes on words and phrases (asked for later the same day)

The owner: "it would be nice if in the definition menu you could add a short note to the word or phrase you're looking up as well".

| Story | Points | Done when |
|---|---|---|
| N.1 A note on a word: a short text the reader writes in the definition popup, kept per language and dictionary form, shown in the popup whenever that word is opened and in the word's detail in the vocabulary panel. Adding a note does not change the word's status. Empty text removes the note. The field must not close the popup or trigger shortcuts while typing, and must stay above the phone keyboard (the dictionary-form field already solves both). | 3 | A note typed on "mostraba" shows again on "mostró"; it survives a reload; storage failures behave as for words. |
| N.2 The same on a phrase, stored with the phrase (sprint B's store). | 1 | |
| N.3 Notes in the backup file, in search in the vocabulary panel, and marked in the list (a small icon on rows that have one). | 2 | |

N.1 does not depend on phrase selection and can be done first.

## Risks

- The gesture. Long-press-then-drag must not fight scrolling or the browser's own text selection; this is why A.1 is five points and has browser tests first.
- Translating a phrase out of context. Measured on sentences only so far; A.2 should compare a few phrases with and without their sentence before choosing.
- Request volume. A.3 needs the lookups' existing cancellation and a low concurrency; Wiktionary refuses bursts.
