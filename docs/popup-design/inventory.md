# Definition popup: what it can show, how often it is needed, where it should go

Frequency is judged from what the item does for someone reading a book and marking words:
**every word** (needed for most words opened), **sometimes** (a few times per chapter), **rarely** (a few times per book), **once** (a first-run or one-off decision).

"Behind one more control" means the single overflow control that each alternative in `alternatives.html` uses (a "more" menu in A, plain links in B, an expanded tier in C). The three alternatives differ in what that control looks like; the verdicts below hold for all three unless a row says otherwise.

State of the popup today: see the 86 screenshots in `scratchpad/popup-inventory/`. Faults referred to below are from the report's "Popup inventory (D.1)" list and from the pictures.

## A. The word and its meaning

| # | Item | Needed | Verdict | Why |
|---|---|---|---|---|
| 1 | Headword as printed, with reading (ja/zh/ko) and "→ dictionary form" | every word | Always visible, first line | It confirms which word the popup is about. 16 px semibold, the one heavy thing in the sheet. |
| 2 | Definition senses (bulleted, part of speech in italics) | every word | Always visible, directly under the headword | It is the reason the popup was opened. Today it is followed by five other blocks and often pushed up by them. |
| 3 | Several sources, each with its heading (e.g. CC-CEDICT); compound split into parts with headings | sometimes | Always visible, but headings in one small muted style; parts get one heading style (fixes D.4 "overlapping headings") | Content, not control. |
| 4 | "Show more" for extra form-of / sense lines | sometimes | Stays inline as a plain link at the end of the senses | It belongs to the text it expands. |
| 5 | "Matched from a related word form, double-check that this is the right meaning" | rarely | Stays inline, as a muted line above the senses (one line, wraps) | A warning about the content; must stay next to it. |
| 6 | Analyser gloss with source line (Japanese/Chinese/Korean) | every word in those languages | Always visible, same sense style as 2; a sense repeated in the dictionary entry is dropped (already so) | Same job as 2. |
| 7 | Loading placeholder bars | every word, for under a second | Unchanged | Keeps the sheet's height steady. |
| 8 | "No definition found for X" | sometimes (names, rare words) | Always visible as the body text; "This is a name" sits right under it as a plain link (see 16) | Today it is followed by a grey button, which is the loudest thing on the sheet for a failure that is routine. |
| 9 | "Could not connect…" / "Try again" | sometimes | Message in the body, "Try again" as the one secondary button of the sheet | A real action the reader needs now. |
| 10 | "The dictionary is slow" with Keep waiting / Stop | rarely | Same as 9: message plus two plain links | Rare; no special layout. |
| 11 | "Status follows: drage / dra" chooser, and "Status of drage, shared by its forms" | rarely (inflected forms with two base words) | Behind the more control, under a short heading "Status follows"; the one-form line ("Status of X, shared by its forms") stays as a muted line under the level row | The chooser is a fix; the explanation is one line and only appears when the word differs from its form. |
| 12 | "Last looked up" with the earlier sentence (setting `showLastSeen`) | sometimes, only when the reader switched the setting on | Stays, as the last block of the body, below the actions, in one muted style (label, serif sentence, date). In C it shows only in the expanded tier. | The setting is the reader's consent to see it, but it is not needed to mark the word; at the end it can be ignored without scrolling past it. |

## B. Marking the word

| # | Item | Needed | Verdict | Why |
|---|---|---|---|---|
| 13 | Level buttons (3 to 6), each with its level's mark | every word | Always visible. One control, fixed height of 44 px per row, 3 per row, so 4 levels give 2x2, 5 give 3+2 with the second row's two buttons wider, 6 give 3x2. No empty cell, no clipping, no scrollbar overlap. The digit key sits on the button (desktop only). The current level: a darker warm surface and semibold text, not a heavy inset box. | The one action done on every word. |
| 14 | Previous / Next | every word in word-by-word mode; sometimes otherwise | Always visible in A and B (in B fixed to the sheet's bottom edge); in C as two icon buttons in the strip's header. N and P shown on the buttons (desktop). | Both are the same two buttons wherever the sheet is. |
| 15 | "All words" toggle (also reached with A and in Settings as "Stop on every word") | rarely | Behind the more control (A, C); in B a plain link in the links row. As a toggle with a visible on/off mark, not as a ghost button. | It is a setting, and it already exists in Settings (audit: keep both). Today it sits between the two buttons that are used constantly, and "on" looks like "off". |
| 16 | "This is a name" (I) | sometimes; in novels often, on "No definition found" nearly always | Behind the more control; under "No definition found" it is promoted to the one plain link of the sheet. Its undo ("Undo: X is a name") becomes the state line (see 20). | A correction, not a status. Never a grey boxed button. |

## C. Things done with the sentence

| # | Item | Needed | Verdict | Why |
|---|---|---|---|---|
| 17 | "Translate sentence" | sometimes | **Replaced** by "Whole sentence" (S), which opens the sentence as a phrase in the phrase sheet; the phrase sheet already shows the translation and offers a level. Behind the more control. | The audit found the two functions are one. The button's own download question, progress bar, result and error move into the phrase sheet. Nothing in the word popup grows when a translation arrives (today it can push the lower controls off the screen). |
| 18 | Download question (42 MB, memory), "Download and translate" / "No thanks" | once | **Moved** to the phrase sheet. The question is one paragraph, one secondary button ("Download and translate") and a plain link ("No thanks"); no primary button in the sheet. | Today it fills the word popup so that the level buttons scroll away. |
| 19 | Translation progress / result / "Send it to an app on this phone" | sometimes | **Moved** to the phrase sheet. The share link only on devices that offer sharing and only when no on-device translation exists (not on desktop Chrome). | See 17. |

## D. Corrections ("Fix this word")

| # | Item | Needed | Verdict | Why |
|---|---|---|---|---|
| 20 | "Fix this word" with join previous / next / next two, split, dictionary form + Save, and "Undo: ..." of a correction | rarely | Behind the more control. When opened it **replaces the body of the sheet** (header "‹ Fix this word"), so the definition and level row are not squeezed above it, and it has the large sheet height. Join options are one list of plain rows with the joined text on the row; split and dictionary form follow, each with its own label in the one label style. | Today it is appended below everything, the sheet grows past the fold, and right-hand buttons clip. |
| 21 | Undo of a correction (join, split, name, form) | once per correction | One state line (see 24); no second offer in a toast while the popup is open. | The report notes two undo offers for a join and a saved phrase. |

## E. Word-by-word state

| # | Item | Needed | Verdict | Why |
|---|---|---|---|---|
| 22 | "End of this chapter. Press again to go on to the next chapter." / start / "No next word in this book." | sometimes | **State line**, one place (see 24), allowed to wrap to two lines, never cut. It replaces the Next label's hint rather than sitting under all controls, and is cleared by the next step. | Today it is cut mid-sentence on a phone and falls under the fold. |
| 23 | Key line "1-3 mark (with Shift: and next) . Space same again . N next . P previous . I name . S sentence" | every word on desktop, never on touch | **Removed.** Each key sits on its control as a small key chip: digits on the level buttons, N and P on Next and Previous, I on "This is a name", S on "Whole sentence", A on "All words". The two keys that have no control: Shift+digit (mark and next) and Space (same again) go to Help's shortcut table (it already lists them) and to the tooltip of the level group. | The owner finds it unclear. A key beside a bare word does not say what happens; a key on the button it triggers does. |

## F. State lines

| # | Item | Needed | Verdict |
|---|---|---|---|
| 24 | One state line: chapter edge, "Phrase saved as learning . Undo", "X is a name . Undo", "Corrected . Undo" | sometimes | One slot, one place (directly above the actions: A under the level row, B at the top of the fixed bar, C under the strip), one style: 13 px text, normal colour, an "Undo" plain link at the end, 44 px high when it holds a link. It shows one thing at a time, the newest. While it shows an Undo, no toast with the same Undo is raised. |

## G. Phrase sheet

| # | Item | Needed | Verdict |
|---|---|---|---|
| 25 | The phrase as printed (wraps) | every phrase | Always visible, headword style; text never cut. |
| 26 | Translation of the phrase / the sentence | sometimes | Always visible under the phrase, in the reading serif at 14 px (same as "Last looked up"). |
| 27 | "Words" list (one row per word, first meaning on two lines) | sometimes | Behind the one control of the phrase sheet: "Words (n)", collapsed by default; a long phrase makes this the longest block in the app. Meanings are never clamped mid-sentence: the whole first sense or nothing. |
| 28 | Phrase level (same level control as a word) with undo | every saved phrase | Always visible: the level control from 13. Saving shows the state line (24) only; the toast is not raised. |
| 29 | Limit note ("too long to save", etc.) | rarely | State line. |
| 30 | "Back to the phrase" (from a word opened in the phrase) | every word opened from a phrase | In the header, left of the word ("‹ Phrase" as one quiet button, 44 px), not a line above the body. |
| 31 | "Just the word" (phrase of one word) | rarely | Behind the more control. |
| 32 | Phrase in word-by-word mode: moves | every chunk in that mode | Same Previous / Next as for a word. |

## H. The surface itself

| # | Item | Needed | Verdict |
|---|---|---|---|
| 33 | Handle (phone) | sometimes (to enlarge or close) | Stays, 32 x 4 px, 24 px target (unchanged). |
| 34 | Close "X" | sometimes | Stays at top right, 44 x 44, same place in word, phrase and fix views. |
| 35 | Header placement of the overflow | | A: next to the close button. B and C: see `notes.md`. |

## What the count looks like

Today: up to nine things are visible at once on a word that has a definition (headword, senses, level buttons, Previous/Next/All words, key line, Translate sentence, Fix this word, This is a name, last looked up) in five button styles. After the change: headword, senses, level buttons, Previous, Next, and one control that holds the rest. That is the full list of things needed for most words. Everything else is reached on purpose, with its key shown on it.

## Button styles that remain

Two: the secondary button (`.btn-secondary`: Previous, Next, Try again) and the level choice (`.segmented`, its own control). Everything else is a plain link in `--accent` or `--text` at 14 px (`.btn-quiet` without a fill). `.btn-primary` does not appear in the popup or the phrase sheet; the download question uses the secondary button.
