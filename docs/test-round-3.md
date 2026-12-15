# Test round 3: using the app as a reader would (2026-11-24)

State under test: the working tree after sprints 1 to 4. Earlier rounds asked "does every book load and is every word right"; this one asks what it is like to use. The findings and plans of rounds 1 and 2 are in `real-book-test-report.md`.

## How it was done

One long session at 1024 × 768 with The Ultimate Hitchhiker's Guide to the Galaxy (183 sections, five novels, no language tag), using real clicks and key presses and looking at screenshots: first run, opening, covers, contents panel, reading, cycling words, definitions, review mode, vocabulary panel, export and import, menu, settings. Then the same book at phone size (375 × 812) with a simulated long-press. Then scripted checks of wrong and damaged files and of switching between three books (English, Spanish, Korean).

Not covered this round: hands-on reading in the non-English books, the reference pane, tablet width, a real touch screen. While testing, the page reloaded itself twice because source files were being edited in another session; those reloads are not counted as findings.

## What held up

- Opening a 2.6 MB book through the file chooser takes about 0.15 s. Wrong and damaged files give a clear message and leave the open book untouched ("Could not open this file…", "That file is not an epub…").
- Clicking, right-click definitions, review mode with arrows, grades and Space, search in the vocabulary panel, grouping ("said" joins "say" once its dictionary form is known), export, import of a mixed file (valid rows stored, invalid rows skipped), the settings dialog and the font-size slider all do what they say.
- A simulated long-press on a phone shows the definition and does not change the word's level.
- Body text contrast is high (14:1).

## Findings

Severity: **high** = wrong result or a dead end; **medium** = friction met in normal use; **low** = polish.

### Behaviour

| # | Finding | Evidence | Severity |
|---|---|---|---|
| B1 | **An untagged book in a Latin-script language is read in whatever language was used last.** Script detection cannot tell English from Spanish, and nothing is said to the reader. | Hitchhiker's Guide has no language tag. Opened after a Korean book it was read as Korean; after a Spanish book, as Spanish. Its words would be saved into the wrong vocabulary. | high |
| B2 | **Reading positions are not kept per book.** Only the last opened book is remembered. Opening another book, or closing the book, discards the position. | Spanish book at section 11, open the English book, reopen the Spanish one: section 1. After "Close book": nothing is remembered. | high |
| B3 | **A book opens on its cover, and front matter is one click per picture.** Since picture pages stopped being skipped, reaching the first line of text in the test book takes several "Next chapter" clicks. | Sections 1 to 7 are cover, title pages and contents. | medium |
| B4 | **Rapid Space presses lose distance.** Each press starts a smooth scroll; presses that arrive during the animation add little. | Four presses moved the page about one and a half screens. | medium |
| B5 | **A definition asked for right after moving in review mode closes at once.** Moving scrolls the word into view, and any scroll closes the popup. | ArrowDown then `d`: no popup. `d` again a moment later: popup. | medium |
| B6 | **With a popup open, the next key only closes it.** In review mode that means every look-up costs an extra key press before moving on. | ArrowRight after `d` did not move. | low |
| B7 | **The first sense shown is often not the useful one.** | "to": the first line is "Symbol: ISO 639-1 language code for Tongan", before the particle and preposition. | medium |
| B8 | **A successful import says nothing.** A failed one shows a message. Rows that are skipped as invalid are not mentioned either. | Import of four rows, two invalid: no message. | low |
| B9 | **Clicking outside the contents panel does not close it,** and while the vocabulary panel is open it covers the toolbar buttons, including the one that opened it. | Screenshots. | low |
| B10 | **Tab enters review mode,** so the keyboard cannot be used to walk through the toolbar and panels. | By design of the shortcut table. | medium (accessibility) |
| B11 | **Opening a detail in the vocabulary list can move the row,** when the word's dictionary form arrives and the list regroups; the opened detail ends up half outside the visible list. | "said" jumped under a new "say" heading with one line of its detail visible. | low |
| B12 | **Nothing leads from a word in the vocabulary panel to its place in the book.** Example sentences are shown, with no way to go to them. | Missing feature. | medium |
| B13 | **The definition popup cannot change the word's level** and has no link to the full dictionary page. | Missing feature. | medium |

### Appearance

| # | Finding | Evidence | Severity |
|---|---|---|---|
| V1 | **A new language starts as a wall of highlight.** Every word is unknown, so the whole page is purple and no word stands out. | Chapter 1: 3,873 highlighted words. | high (first impression) |
| V2 | **Phone: the hidden toolbar's buttons show through under the focus bar.** The toolbar is collapsed to zero height without clipping its contents. | 375 px, focus mode: a second row of half-visible buttons and a cut-off title. | high (phone) |
| V3 | **Drop caps are broken.** The initial letter is shown small and out of line, with the rest of the word on the line above. It does not follow the font-size setting. | Chapter 1, "T" + "he". | medium |
| V4 | **Covers and full-page pictures are taller than the screen** and carry a thin off-white frame from the picture backing. | Cover needs scrolling at 768 px height. | medium |
| V5 | **Justified text has wide gaps.** Each word span has side padding, which adds to the stretched spaces. | Screenshots at 16 px and 23 px. | low |
| V6 | **Secondary text is hard to read.** The muted colour used for contents entries, hints and counts has a contrast of 3.5:1 against the panels; 4.5:1 is the usual minimum. | Computed from the colour tokens. | medium |
| V7 | **Small targets on a phone.** The expand control in a vocabulary row is 13 × 16 px, the level filters are 26 px high, rows 34 px. | Measured; about 44 px is the usual minimum. | medium |
| V8 | **The vocabulary panel's filters are bare symbols** (?, ~, ✓), and three rows of buttons at the bottom leave the list about half the panel's height. | Screenshots. | low |
| V9 | **Icons mix emoji and text glyphs** (📚, 🌐, ✓, ▶, ☰), which look different on every system. The font-size slider is the browser's default blue. | Screenshots. | low |
| V10 | **Few reading settings.** Font size only: no light or sepia theme, line spacing, column width, typeface, or a switch for justification. The preview line uses the interface typeface, not the reading one. | Settings dialog. | medium |
| V11 | **The first screen offers nothing to try.** A visitor without an epub at hand sees a drop area and a link to Project Gutenberg, although a sample book ships with the app. The label "Book:" beside the language selector reads like a book chooser. | First-run screen. | medium |
| V12 | **After a reload the page is dimmed with a spinner for about 3 s** before the restored book is usable. | Phone and desktop reloads. | low |

## Plan

Two sprints. Points as before (1 = an hour or two, 3 = about a day, 5 = two to three days).

### Sprint 5: nothing lost, nothing misfiled

Goal: a reader can move between books without losing their place or filing words under the wrong language, and the phone view is clean.

| Story | Fixes | Points | Done when |
|---|---|---|---|
| 5.1 A small library: every opened book is kept (file, language, position, last opened) and listed on the first screen; opening one resumes it. Closing a book keeps it. A way to remove a book. | B2 | 5 | Three books opened in turn each come back at their own section; the first screen lists them. |
| 5.2 Tell Latin-script languages apart from the text (most frequent function words per language, for the languages in the list), and ask once when the result is unsure. | B1 | 3 | The untagged Hitchhiker's Guide opens as English whatever was read before. |
| 5.3 Clip the collapsed toolbar. | V2 | 1 | Screenshot at 375 px in focus mode shows one bar. |
| 5.4 Open a new book at its first section with text, with the cover reachable by paging back; fit covers and full-page pictures to the screen height. | B3, V4 | 3 | Hitchhiker's Guide opens on text or its contents page; the cover is fully visible at 768 px. |
| 5.5 Definition popup: stays open through the scroll that brings its own word into view; the key that would act next acts (the popup closes and the move happens); buttons for the three levels and a link to the dictionary page; senses headed Symbol or Letter go last. | B5, B6, B7, B13 | 3 | In review mode ArrowDown, `d`, ArrowRight moves on with one press each; "to" starts with its particle sense. |
| 5.6 Paging by key or edge tap moves a full screen per press even when presses come quickly. | B4 | 1 | Four quick presses move four screens. |

Sprint total: 16 points.

### Sprint 6: a page that is pleasant to read

Goal: the first page of a new book is readable, and the interface is legible and consistent.

| Story | Fixes | Points | Done when |
|---|---|---|---|
| 6.1 A calmer default for unknown words (an underline, no fill), with the filled style kept for "learning"; and an offer when a language has no saved words: "Mark the 500 most frequent words of this book as known". | V1 | 3 | Chapter 1 of a new language is readable at a glance; the offer marks words with an undo. |
| 6.2 Reading settings: light, sepia and dark themes; line spacing; column width; justified or ragged right; the preview in the reading typeface. | V10, V5 | 5 | Each setting changes the page at once and survives a reload. |
| 6.3 Drop caps: keep the book's float and size for the first letter, scaled with the font size, with the word still counted as one. | V3 | 2 | Chapter 1 shows a proper initial at 16 px and 23 px. |
| 6.4 Legibility: raise the muted text colour to at least 4.5:1; 44 px targets in the panels on a phone; one icon set in place of the emoji; text labels on the vocabulary filters. | V6, V7, V8, V9 | 3 | Contrast computed; targets measured at 375 px. |
| 6.5 First screen: a "Try the sample book" button, the library from 5.1, and the selector labelled "Language". | V11 | 1 | A visitor can read a page without having a file. |
| 6.6 Vocabulary panel: go from an example sentence to its place in the book; a confirmation after import with the number stored and skipped; the opened detail scrolls into view and stays put when the list regroups. | B8, B11, B12 | 3 | Clicking an example opens that section and scrolls to the sentence. |
| 6.7 Keyboard: Tab moves focus as in any page; review mode starts with Enter or the Review button; panels close on a click outside. | B9, B10 | 2 | The toolbar and panels can be reached and left by keyboard alone. |

Sprint total: 19 points.

### Carried over, not scheduled

The morphological analyser for Japanese, Korean and Chinese (being planned separately), lookup speed for Chinese, bilingual books, and a test on a real touch screen.
