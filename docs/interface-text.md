# Interface text: inventory and brief for a writer

Read from the files on 2026-11-26 between 11:34 and 11:37 CET, at commit `d3149c2` ("Restyle the interface: popup, icons, buttons, settings, panels") on the branch `rewrite`. Screenshots compared: `npm run screens`, made 2026-11-26 10:20 UTC, light colour scheme. Other people were changing strings while this was written. At 11:37 the working tree already differed from what was read in one place (`contents.title`, noted there). Line numbers refer to the files as read.

The rewrite in `interface_text_rewrite.md` was applied to the app on 2026-11-26, so the "Text" fields below show the wording before that.

This file lists the text only. It does not propose new wording.

## 1. For the writer

hilight is a web app for reading books (epub, PDF, Kindle, text files and subtitles) in a language you are learning. You open a book; every word in it is marked by how well you know it; you tap words to change that; and a long press (or right-click) shows a dictionary definition. The app remembers your words per language. People use it for long reading sessions, on phones and on desktops, at every level from beginner to advanced. Many readers are not native speakers of English, and the interface is only in English, so its English is read as a second language. Short, literal sentences and the same word for the same thing everywhere matter more here than in most apps. While reading, the book's text is in the foreground: the interface text sits in small bars, a popup and short messages that appear over the book and go away after a few seconds.

The book's language can be any of 23 languages. Japanese, Korean and Chinese can use an optional download that splits text into words better (called "word data" in places, see the glossary).

### Glossary: the app's terms as used today

| Term | What it means in the app | Where the wording differs |
|---|---|---|
| unknown / learning / known | A word's status. Every word starts unknown. Unknown words are underlined, learning words are tinted, known words are plain. Tapping a word cycles unknown, learning, known, unknown. | Capitalised as filter and grade names (`Unknown`, `Learning`, `Known`); lower case in badges and Help. Help and Review use "highlighted words" for words that are not known; Settings uses "marked"; the install description uses "highlight unknown words". |
| saved | A word whose status is learning or known. Unknown words are not stored. `17 saved` in the bottom bar counts them. | "saved words", "your words", "vocabulary", "word list" are all used for the same set. |
| forget | Set saved words back to unknown, which removes them from the saved list. | Used only on the two Forget buttons and their messages. Not explained in Help. |
| Mark known | Make every unknown word in the chapter on screen known. Learning words stay learning. | Chapter end `Mark unknown words in this {noun} as known` (only there, story DD6); shortcut help `Mark {noun} as known`; bottom-bar hint `mark known`; Help `Mark every unknown word in the chapter on screen as known`. |
| chapter / section | The app calls one file of the book a "chapter", or a "section" when the book's contents list has fewer entries than a fifth of its files (`sectionNoun`, `src/reader/reader.ts:124`). Strings with `{noun}` get one of the two words. | Some strings always say "chapter" (Help, reference pane), some always say "section" (position tooltip, review notice). The contents slider counts files, not chapters. |
| review / review mode / grade | A mode that steps through the not-yet-known words of the chapter one at a time; to grade a word is to give it a status there. | `Review`, `review mode`, `Review Mode` (shortcut heading). |
| definition / dictionary definition | The popup with a word's dictionary entry. | `definition`, `dictionary definition`, `Definition` (review button). |
| dictionary form | The form a word is looked up under (infinitive, singular). The reader can pick or type one on the Fix tab, only here or everywhere. | `Look it up as` (Fix tab), `dictionary form` (analyser texts), `looked up as` (corrections). Help says `change its dictionary form`. |
| name | A word the reader has set aside as a name: not marked, not counted, not a vocabulary word. | `This is a name` (large button), `Name` (small button), `names set aside`, `Not a name`, `is a name`, `mark it as a name` (Help). |
| Fix / word corrections | The word panel's Fix tab: join a word with its neighbour, split it, set the word it is looked up as, mark a name or Not for me, or undo one of these. Each join, split or form is a "correction". | Tab `Fix`; Settings section `Word corrections`; backup texts `corrections`. |
| word data / word analyser / word analysis / word splitting | An optional download per language (Japanese, Korean, Chinese) that finds word boundaries and dictionary forms. | Question title `Better word splitting for {Language}`; question body `word data`; bottom bar `{Language} word data {n}%`; Settings section `Word analysis`; Settings hint `word analyser`; Help credits `word analysis`; failure notice `word data` and `basic word splitting`; Settings button `Remove data`. |
| Contents / Table of contents | The panel listing the book's chapters. | Button `Contents`; tooltip `Table of contents (T)`; panel heading `Table of Contents` (changed to `Contents` in the working tree at 11:37); close button `Close table of contents`; shortcut help `Table of contents`. |
| Vocab / Vocabulary | The side panel listing words. | Button `Vocab`; panel heading `Vocabulary`; tooltips `Browse and manage your vocabulary list (V)` and `Vocabulary (V)`; shortcut help `Vocabulary panel`; toast button `Open vocabulary`. |
| Back up / Import / restore | Back up saves words, corrections and settings to a file. Import reads such a file back, or an older plain word list. | Settings Data page buttons `Back up`, `Open a backup` (story DD4); messages `Restored ...`, `Imported ...`, `Could not make the backup.`, `Could not restore the file.` |
| Reference | A second document (epub or PDF) shown beside the book on wide screens. | `Reference`, `reference pane`, `Reference pane`. |
| Focus mode / Menu | A mode that hides the toolbar and bottom bar and shows a small bar instead; `Menu` leaves it. | `Focus`, `Focus mode`, `Menu`, `Show menus`. |
| Left out of practice | Levels the reader set to Left out on the Study page (names, say): shown below Known under this heading in Settings, Marks; their words are left out of practice and of how much of a book is known. | Was `Other levels` until 17 Dec (F-020). Help: `it then shows below Known, under the heading Left out of practice`. |
| marked all at once | Words a page turn, Mark the rest or a backup gave a level, not the reader one by one. | Vocabulary day heading `6 words, plus 74 marked all at once` or `74 marked all at once` (was `6 ≡ 74` with a stack icon until 17 Dec, B-025). |
| EPUB | The book file format. | Written `EPUB` everywhere a reader sees it (app, Help and website), since 17 Dec 2026; `epub` only in code and file names. |

### Technical limits

- Placeholders are written `{name}` in this file. In the code they are JavaScript template parts. Any rewrite must keep each placeholder's meaning; the order can change.
- Plurals are handled by hand, per string, as "1 word" against "{n} words". Some strings have no singular form and print "1 words" (marked under Known problems). There is no plural library. Numbers are formatted with thousands separators (`1,322`) in some strings and without (`8210`) in others; each entry says which.
- Toasts (the messages that appear above the bottom bar) show at most two lines; the rest is cut with an ellipsis (`src/styles/style.css`, `.toast-message`, line clamp 2). At 375 px wide, an undo toast fits about 26 to 30 characters per line (the Undo and close buttons take the rest), so about 55 characters in all; a notice or error fits about 38 to 40 characters per line, so about 80 in all. At 320 px, fewer. On a desktop a toast is at most 520 px wide (about 60 characters per line). Undo and action toasts show the full text as a tooltip on hover; errors and notices do not.
- Toolbar labels on a phone sit under their icons, one line each, never wrapped. Five buttons need about 280 px and fit at 320 px with the current labels; a longer label would push the row wider than the screen.
- The focus-bar labels are hidden below 359 px wide (icons only).
- The bottom-bar key hints and the review key hints are hidden below 600 px wide and on touch screens. On a desktop they are one line, cut with an ellipsis when there is no room.
- The chapter name in the bottom bar is cut with an ellipsis beyond 20 em; the percentage stays.
- The book title in the toolbar is hidden below 600 px and cut with an ellipsis above.
- The definition popup is 360 px wide on a desktop and the full width less 16 px on a phone, as a sheet at the bottom of the screen.
- Settings section headings and the two labels in the fix controls (`Split`, `Dictionary form`) are shown in capitals by the stylesheet (`text-transform: uppercase`); the source text is in normal case.
- `title` texts are tooltips: shown on hover with a mouse, never on a touch screen. Some are also the accessible description of a control.
- Text marked "screen readers only" is never shown. Live regions are read aloud when they change.
- Tests match much of this text. Renaming is possible, but the tests in `tests/` and `e2e/` that match the old wording must be updated in the same change. To find them: `grep -rn "the text" tests e2e` (for example `grep -rn "Mark known" tests e2e`). Strings matched by tests at the time of reading include: `Undo`, `Dismiss`, `This is a name`, `Fix`, `Forget all`, `Forget in book`, `Yes, forget`, `Cancel`, `Mark group as known`, `Find names in this book`, `Try again`, `Looking up...`, `No definition found for`, `{n} unique in book`, `Order`, `Contents`, `More`, `Mark known`, `Menu`, `Exit review`, `Show menus (F)`, `Status of casa: learning. Change`, `Dictionary for English`, `URL template`, `Save`, `Split`, `Tap a gap first`, `Not in use`, `Remove data`, `Reload`, `Reload to update`, `Open vocabulary`, `Downloading the Japanese word data`, the restore messages, the correction messages, the Mark known messages, `Next section →`, `Previous section →`, `Section 22 of 25, 52% through the book`, `Read epub books in the language you are learning`, `Open an epub`, `Project Gutenberg`, `No book open`, `No vocabulary saved yet`, `No words match the current filters.`, `Re-fetch`, `Sepia`, `Off`, `Reset to default`, and the font-preview sentence in English.

## 2. Inventory

Each entry has: Text (exact, placeholders as `{name}`), Where (file:line and position on screen), When, Job, Limits, Belongs with, Known problems. "Known problems: none" means none observed.

### 2.1 Start screen

#### `start.logo`
- Text: `hilight` followed by `v{version}` (for example `v2.0.0`)
- Where: `src/app/components/Header.tsx:38`; top left of the start screen.
- When: Start screen only (the header is hidden while a book is open).
- Job: Names the app and its version, so a reader can tell which version they run when reporting a problem.
- Limits: The name is always lower case. `{version}` comes from the build.
- Belongs with: `meta.title`, `meta.install-name`.
- Known problems: none.

#### `start.tagline`
- Text: `free epub vocabulary builder`
- Where: `Header.tsx:40`; beside the logo.
- When: Start screen, wider than 600 px only.
- Job: Says in a few words what the app is for and that it costs nothing.
- Limits: One line beside the logo; hidden on phones.
- Belongs with: `meta.title`, `meta.description`, `start.headline`.
- Known problems: Three different one-line descriptions of the app exist: this one, `meta.title` and `meta.description`.

#### `start.settings`
- Text: `Settings` (tooltip and screen-reader name of an icon button)
- Where: `Header.tsx:47-48`; icon at the top right of the start screen.
- When: Start screen.
- Job: Opens Settings before any book is open, so a reader can choose colours, text size or dictionary first.
- Limits: No visible text, icon only.
- Belongs with: `more.settings`, `settings.title`.
- Known problems: none.

#### `start.headline`
- Text: `Read books in the language you are learning`
- Where: `src/app/components/UploadArea.tsx:32`; large heading in the middle of the start screen.
- When: Start screen, no book open.
- Job: Tells a first-time visitor what the app does, in one line, before they decide to open a file.
- Limits: Wraps to two lines at 375 px. Matched by a test.
- Belongs with: `start.lead`, `start.tagline`.
- Known problems: none.

#### `start.lead`
- Text: `Open an epub. Tap the words you do not know. hilight keeps track of them and shows a definition on a long-press.`
- Where: `UploadArea.tsx:34`; paragraph under the headline.
- When: Start screen.
- Job: Explains the three things a reader does: open a book, tap words, long-press for a definition. In the app, tapping a word moves it from unknown to learning (and on to known); unknown words are marked without any tapping.
- Limits: Three lines at 375 px.
- Belongs with: `start.example-caption`, `help.how.tap`, `help.how.long-press`.
- Known problems: none.

#### `start.open`
- Text: `Open an epub`
- Where: `UploadArea.tsx:37`; the main button.
- When: Start screen.
- Job: Opens the system file chooser to pick an epub file.
- Limits: One line on a button. Matched by a test.
- Belongs with: `more.open-book`, `error.not-epub`.
- Known problems: none.

#### `start.drop`
- Text: `or drop the file here`
- Where: `UploadArea.tsx:39`; small line under the button.
- When: Start screen, on devices with a mouse (hidden on touch screens).
- Job: Says that a file can also be dragged onto the page.
- Limits: One line.
- Belongs with: `start.open`.
- Known problems: none.

#### `start.example`
- Text: `La mañana era gris y la calle estaba casi vacía.` (Spanish; "gris" and "vacía" drawn as unknown, "calle" as learning)
- Where: `UploadArea.tsx:42-45`; the sample line under a divider.
- When: Start screen.
- Job: Shows what a page of a book looks like in the app: a line in a foreign language with the three kinds of mark. It is a picture of the marks, not text to read.
- Limits: Marked `lang="es"`. Must stay a short sentence with at least one word in each mark. Native review advisable if changed.
- Belongs with: `start.example-caption`.
- Known problems: none.

#### `start.example-caption`
- Text: `Underlined: unknown. Tinted: learning. Plain: known.` ("Underlined" is drawn underlined, "Tinted" tinted)
- Where: `UploadArea.tsx:46-48`; caption under the example line.
- When: Start screen.
- Job: Gives the key to the three marks and introduces the three status names the rest of the app uses.
- Limits: One line at 375 px.
- Belongs with: `start.example`, `vocab.badge`, `review.grade`, `bottom.count-unknown`.
- Known problems: none.

#### `start.gutenberg`
- Text: `Need an epub? Browse free books at Project Gutenberg` ("Project Gutenberg" is a link)
- Where: `UploadArea.tsx:52-54`; last line of the start screen.
- When: Start screen.
- Job: Tells a reader without a book where to get free epubs. The link opens gutenberg.org's list of books by language in a new tab.
- Limits: One line at 375 px. "Project Gutenberg" matched by a test.
- Belongs with: none.
- Known problems: none.

### 2.2 Opening a book

#### `error.not-epub`
- Text: `That file is not an EPUB. Choose a file ending in .epub.`
- Where: `src/app/actions.ts:85`; error toast.
- When: The reader chose or dropped a file whose name does not end in `.epub`.
- Job: Says the file was not opened because of its type, and what kind of file to choose instead. Nothing changed: the book open before stays open.
- Limits: Error toast, two lines at most (fits at 375 px). Read aloud (role alert).
- Belongs with: `error.open-failed`, `start.open`.
- Known problems: none.

#### `error.open-failed`
- Text: `Could not open this file. Make sure it is a valid .epub file.`
- Where: `actions.ts:163`; error toast.
- When: A file named `.epub` could not be read as an EPUB.
- Job: Says the file could not be opened. Nothing was lost; the book open before stays open. The reader can try another copy of the book.
- Limits: Error toast, two lines. Read aloud.
- Belongs with: `error.not-epub`, `error.restore-failed`.
- Known problems: none.

#### `error.restore-failed`
- Text: `Could not reopen the last book. Open the file again to go on reading.`
- Where: `actions.ts:140`; error toast over the start screen.
- When: On start, the app tries to reopen the book that was open last time, and the stored copy cannot be read (the browser removed it, or it is damaged).
- Job: Explains why the start screen shows instead of the book. Saved words and the reading position are kept; opening the same file again continues where the reader left off.
- Limits: Error toast, two lines. Read aloud.
- Belongs with: `error.open-failed`.
- Known problems: none.

#### `notice.language-tagged`
- Text: `This book is tagged {Tagged} but is written in {Written}. Reading it as {Written}; change this under Settings.`
- Example: `This book is tagged English but is written in Korean. Reading it as Korean; change this under Settings.`
- Where: `actions.ts:115`; notice toast.
- When: Opening a book for the first time whose file names one language but whose text is in a script of another (the app checks a sample of the text).
- Job: Tells the reader the app chose a language different from the one the book states, which one it chose, and where to change it if that is wrong. The language decides how words are split and which dictionary is used.
- Limits: `{Tagged}` and `{Written}` are language names from `language.names`. About 100 characters, so cut after two lines at 375 px. Stays 8 seconds. Read aloud (role status).
- Belongs with: `notice.language-untagged`, `settings.this-book`.
- Known problems: At 375 px the text is longer than the about 80 characters that fit in two lines of a notice; the end ("change this under Settings") is cut off.

#### `notice.language-untagged`
- Text: `This book does not say its language, and it is written in {Written}. Reading it as {Written}; change this under Settings.`
- Where: `actions.ts:116`; notice toast.
- When: As `notice.language-tagged`, for a book that names no language, or one the app does not know.
- Job: As `notice.language-tagged`.
- Limits: As `notice.language-tagged`; about 115 characters.
- Belongs with: `notice.language-tagged`.
- Known problems: Longer than two lines at 375 px; the end is cut.

#### `question.title`
- Text: `Better word splitting for {Language}`
- Example: `Better word splitting for Japanese`
- Where: `src/app/components/AnalyserQuestion.tsx:24`; dialog heading.
- When: Opening a book in Japanese, Korean or Chinese for which the reader has not yet answered this question. Also after a language change to one of these with a book open. Closing the dialog without an answer asks again next time.
- Job: Names what the dialog offers: a download that improves how the book's text is divided into words.
- Limits: `{Language}` is Japanese, Korean or Chinese. Wraps to two lines at 375 px.
- Belongs with: `question.body`, `question.download`, `question.not-now`, `settings.analysis.heading`.
- Known problems: The dialog's title says "word splitting", its body says "word data", and Settings calls the same thing "Word analysis".

#### `question.body`
- Text: `{benefit} It needs a one-time download.` or, when the file is already on the device, `{benefit} The word data is already on this device.`
- Example: `With it, verbs and adjectives are recognised as whole words and looked up by their dictionary form. It needs a one-time download.`
- Where: `AnalyserQuestion.tsx:26`; first paragraph of the dialog.
- When: With `question.title`.
- Job: Says what changes for the reader if they accept, and whether accepting downloads anything.
- Limits: `{benefit}` is one of `analyser.benefit.*`.
- Belongs with: `analyser.benefit.*`, `question.detail`.
- Known problems: none.

#### `question.detail`
- Text: `{size} MB, kept by the browser until you remove it under Settings. It takes about {memory} MB of memory while in use.` with `, which can be too much for an older phone` added before the final full stop when `{memory}` is 250 or more. When the file is already on the device the first sentence is left out.
- Examples: `17.8 MB, kept by the browser until you remove it under Settings. It takes about 115 MB of memory while in use.` / `37.6 MB, kept by the browser until you remove it under Settings. It takes about 300 MB of memory while in use, which can be too much for an older phone.`
- Where: `AnalyserQuestion.tsx:29-30`; smaller paragraph.
- When: With `question.title`.
- Job: Gives the cost: download size, that the file stays on the device until removed, and memory use, with a warning for Korean on older phones.
- Limits: Sizes: Japanese 17.8 / 115, Korean 37.6 / 300, Chinese 12.4 / 75. "17.8 MB" matched by a test.
- Belongs with: `settings.analysis.details`, `settings.analysis.remove`.
- Known problems: none.

#### `question.download`
- Text: `Download`, or `Use it` when the file is already on the device
- Where: `AnalyserQuestion.tsx:34`; primary button.
- When: With `question.title`.
- Job: Accepts: the app downloads (or loads) the word data and then splits the book's text again. The answer is kept; the question is not asked again for this language.
- Limits: Full-width button on a phone.
- Belongs with: `question.not-now`, `bottom.analyser-progress`.
- Known problems: none.

#### `question.not-now`
- Text: `Not now`
- Where: `AnalyserQuestion.tsx:37`; secondary button.
- When: With `question.title`.
- Job: Declines. The answer is kept and the question is not asked again; the reader can turn the word data on later under Settings, Word analysis.
- Limits: Full-width button on a phone.
- Belongs with: `question.download`, `settings.analysis.switch`.
- Known problems: The label suggests the question will come back; it does not after this answer (only closing with the cross brings it back).

#### `analyser.benefit.ja`
- Text: `With it, verbs and adjectives are recognised as whole words and looked up by their dictionary form.`
- Where: `src/text/analysers/index.ts:52`.
- When: In `question.body` and in Settings, Word analysis.
- Job: Says what the Japanese word data changes for the reader.
- Limits: One sentence; appears in two places.
- Belongs with: `question.body`, `settings.analysis.details`.
- Known problems: none.

#### `analyser.benefit.ko`
- Text: `With it, a word and the particles or endings attached to it count as one word, looked up by its dictionary form.`
- Where: `src/text/analysers/index.ts:67`.
- When: As `analyser.benefit.ja`, for Korean.
- Job: As `analyser.benefit.ja`.
- Limits: As above.
- Belongs with: as above.
- Known problems: none.

#### `analyser.benefit.zh`
- Text: `With it, words are split by a Chinese dictionary, and pinyin and a short definition appear at once, without a network request.`
- Where: `src/text/analysers/index.ts:82`.
- When: As `analyser.benefit.ja`, for Chinese.
- Job: As `analyser.benefit.ja`.
- Limits: As above.
- Belongs with: as above.
- Known problems: none.

#### `bottom.analyser-progress`
- Text: `{Language} word data {percent}%`; tooltip `Downloading the {Language} word data`
- Example: `Japanese word data 42%`
- Where: `src/app/components/BottomBar.tsx:59-60`; in the bottom bar after the counts, and in the focus bar.
- When: While the word data downloads.
- Job: Shows that a download is running and how far it is, so the reader knows why the text may change when it finishes.
- Limits: One line, no wrap, in the bottom bar's counts row; competes for space at 320 px.
- Belongs with: `sr.analyser-start`, `sr.analyser-ready`, `notice.analyser-failed`.
- Known problems: none.

#### `notice.analyser-failed`
- Text: `Could not load the {Language} word data.{reason} Reading continues with basic word splitting. You can try again under Settings.` where `{reason}` is ` Downloading it needs an internet connection.` when the file is not on the device, else empty.
- Example: `Could not load the Japanese word data. Downloading it needs an internet connection. Reading continues with basic word splitting. You can try again under Settings.`
- Where: `src/app/analysers.ts:150`; notice toast.
- When: The download or start of the word data failed.
- Job: Says the improvement did not arrive, that reading goes on without it (nothing is lost), the likely cause, and where to retry.
- Limits: About 120 to 165 characters. Notice toast, two lines.
- Belongs with: `settings.analysis.state`, `settings.analysis.try-again`.
- Known problems: Far longer than two lines at 375 px; only the first sentence and part of the second are visible.

#### `undo.converted`
- Text: `Updated {n} saved {Language} word to its dictionary form` / `Updated {n} saved {Language} words to their dictionary forms`
- Example: `Updated 12 saved Japanese words to their dictionary forms`
- Where: `analysers.ts:186`; undo toast.
- When: The first time the word data runs for a language and some saved words were stored in a form it splits differently.
- Job: Tells the reader the app changed some of their saved words, and offers Undo to put them back as they were.
- Limits: `{n}` without thousands separator. Undo toast: about 55 characters visible at 375 px.
- Belongs with: `toast.undo`.
- Known problems: With a two-digit number the plural text is about 57 characters, slightly more than the about 55 that fit at 375 px, so its end is likely cut (estimated from screenshot 22, not seen).

#### `error.converted`
- Text: `Could not update your saved words to their dictionary forms.`
- Where: `analysers.ts:192`; error toast.
- When: The update of `undo.converted` failed.
- Job: Says the saved words were not changed. They remain as they were.
- Limits: Error toast.
- Belongs with: `undo.converted`.
- Known problems: none.

### 2.3 Reading screen: toolbar

#### `toolbar.contents`
- Text: label `Contents`; tooltip `Table of contents (T)`; screen-reader name `Contents`
- Where: `src/app/components/Toolbar.tsx:49-50`; first button at the left of the toolbar.
- When: A book is open.
- Job: Opens and closes the contents panel. The key in brackets is its shortcut.
- Limits: Phone: one line under the icon, no wrap. Matched by a test.
- Belongs with: `focus.contents`, `contents.title`, `shortcut.t`.
- Known problems: The label says "Contents", the tooltip "Table of contents".

#### `toolbar.book-title`
- Text: the book's title from the file, or `Untitled` (`src/epub/epub.ts:138`) when it has none; the tooltip is the same title
- Where: `Toolbar.tsx:52-53`; middle of the toolbar.
- When: A book is open; wider than 600 px only.
- Job: Shows which book is open.
- Limits: One line, cut with an ellipsis.
- Belongs with: `contents.book-title`.
- Known problems: none.

#### `toolbar.mark-known`
- Text: label `Mark known`; tooltip `Mark every unknown word in {chapter} as known (K)`; screen-reader name `Mark known`
- `{chapter}` is the name of the chapter on screen from the contents list, or `this chapter` / `this section`.
- Example tooltip: `Mark every unknown word in 1 El niño que vivió as known (K)`
- Where: `Toolbar.tsx:61-65`; first of three buttons at the right.
- When: A book is open.
- Job: Makes every unknown word in the chapter on screen known at once; learning words stay learning. Used after tapping the words one does not know. An undo toast follows.
- Limits: Phone label one line under the icon; the longest of the five labels. Matched by tests.
- Belongs with: `undo.mark-known`, `vocab.mark-page`, `shortcut.k`, `bottom.hints`, `help.toolbar.mark-known`.
- Known problems: The same action has five different wordings (see the glossary). The chapter name is inserted without quotes.

#### `toolbar.review`
- Text: label `Review`; tooltip `Enter review mode (Tab)`; screen-reader name `Review`
- Where: `Toolbar.tsx:67-74`.
- When: A book is open.
- Job: Starts review mode: a ring moves from word to word over the chapter's words that are not known, and the bottom bar shows grade buttons.
- Limits: Phone label one line.
- Belongs with: `review.*`, `help.review.*`, `shortcut.tab`.
- Known problems: none.

#### `toolbar.vocab`
- Text: label `Vocab`; tooltip `Browse and manage your vocabulary list (V)`; screen-reader name `Vocab`
- Where: `Toolbar.tsx:80-86`.
- When: A book is open.
- Job: Opens and closes the vocabulary panel.
- Limits: Phone label one line.
- Belongs with: `focus.vocab`, `vocab.title`, `shortcut.v`.
- Known problems: "Vocab" (label) and "Vocabulary" (panel heading); the focus-bar tooltip says `Vocabulary (V)` for the same action.

#### `toolbar.more`
- Text: label `More`; tooltip `More options`; screen-reader name `More`
- Where: `Toolbar.tsx:94-100`; right end of the toolbar.
- When: A book is open.
- Job: Opens a small menu with the less frequent actions.
- Limits: Phone label one line. Matched by a test.
- Belongs with: `more.*`, `help.toolbar.more`.
- Known problems: none.

### 2.4 Reading screen: More menu

#### `more.language`
- Text: a drop-down of language names (`language.names`); tooltip `The book's language`; screen-reader name `Book language`
- Where: `Toolbar.tsx:103-105`, `Header.tsx:14`; first row of the menu.
- When: More menu open.
- Job: Changes the language the open book is read as. The choice is kept for this book. Saved words, word splitting and the dictionary follow the language.
- Limits: Current language's name shown in the closed drop-down.
- Belongs with: `settings.this-book.label`, `language.names`.
- Known problems: Three names for one setting: `The book's language`, `Book language`, `Read this book as`.

#### `more.help`
- Text: `Help`; tooltip `Keyboard shortcuts (?)`
- Where: `Toolbar.tsx:107-108`.
- When: More menu open.
- Job: Opens the Help dialog.
- Limits: One line.
- Belongs with: `help.title`, `focus.help`, `shortcut.question`.
- Known problems: The tooltip names only the keyboard shortcuts; Help also holds touch instructions, review and credits, and hides the keyboard section on touch screens.

#### `more.reference`
- Text: `Reference`; tooltip `Side-by-side reference pane (R)`
- Where: `Toolbar.tsx:114-118`.
- When: More menu open, wider than 600 px only (hidden on phones).
- Job: Opens or closes a pane beside the book in which a second epub or PDF can be read (a translation, for example). Shows as pressed while open.
- Limits: One line.
- Belongs with: `reference.*`, `shortcut.r`, `bottom.hints`.
- Known problems: none.

#### `more.focus`
- Text: `Focus`; tooltip `Focus mode (F)`
- Where: `Toolbar.tsx:120-121`.
- When: More menu open.
- Job: Hides the toolbar and bottom bar and shows a small bar with four buttons, for reading with less on screen. Closes open panels first.
- Limits: One line.
- Belongs with: `focus.menu`, `shortcut.f`, `help.toolbar.menu`.
- Known problems: none.

#### `more.settings`
- Text: `Settings`; tooltip `Language & dictionary settings`
- Where: `Toolbar.tsx:127-130`.
- When: More menu open.
- Job: Opens the Settings dialog.
- Limits: One line.
- Belongs with: `start.settings`, `settings.title`.
- Known problems: The tooltip names two of the five Settings sections (Settings also holds appearance, word analysis and word corrections).

#### `more.open-book`
- Text: `Open book`; tooltip `Open a different book`
- Where: `Toolbar.tsx:132-133`.
- When: More menu open, wider than 600 px only.
- Job: Opens the file chooser to open another epub; the current book's place is saved.
- Limits: One line.
- Belongs with: `start.open`.
- Known problems: Hidden on phones, though Help lists it under More.

#### `more.close-book`
- Text: `Close book`; tooltip `Close book (W)`
- Where: `Toolbar.tsx:135-136`; last item, in the danger colour.
- When: More menu open.
- Job: Closes the book and returns to the start screen. The reading position and words are kept; the book is not reopened on the next start.
- Limits: One line.
- Belongs with: `shortcut.w`.
- Known problems: none.

### 2.5 Reading screen: focus bar

#### `focus.menu`
- Text: label `Menu`; tooltip `Show menus (F)`; screen-reader name `Menu`
- Where: `src/app/components/ReaderArea.tsx:25-26`; first button of the focus bar.
- When: Focus mode.
- Job: Leaves focus mode: the toolbar and bottom bar come back.
- Limits: Label hidden below 359 px. Matched by tests.
- Belongs with: `more.focus`, `help.toolbar.menu`.
- Known problems: The label "Menu" names a menu; the button leaves focus mode.

#### `focus.contents`
- Text: label `Contents`; tooltip `Table of contents (T)`; screen-reader name `Contents`
- Where: `ReaderArea.tsx:32-38`.
- When: Focus mode.
- Job: As `toolbar.contents`.
- Limits: Label hidden below 359 px.
- Belongs with: `toolbar.contents`.
- Known problems: As `toolbar.contents`.

#### `focus.vocab`
- Text: label `Vocab`; tooltip `Vocabulary (V)`; screen-reader name `Vocab`
- Where: `ReaderArea.tsx:44-50`.
- When: Focus mode.
- Job: As `toolbar.vocab`.
- Limits: Label hidden below 359 px.
- Belongs with: `toolbar.vocab`.
- Known problems: Tooltip differs from `toolbar.vocab`'s for the same action.

#### `focus.help`
- Text: label `Help`; tooltip `Help (?)`; screen-reader name `Help`
- Where: `ReaderArea.tsx:56-60`.
- When: Focus mode.
- Job: Opens or closes Help.
- Limits: Label hidden below 359 px.
- Belongs with: `more.help`.
- Known problems: Tooltip differs from `more.help`'s (`Keyboard shortcuts (?)`).

### 2.6 Reading screen: chapter banners

#### `banner.previous` / `banner.next`
- Text: `← Previous {noun}` and `Next {noun} →`; in vertical or right-to-left text `Previous {noun} →` and `← Next {noun}`
- Examples: `← Previous chapter`, `Next section →`
- Where: `src/reader/reader.ts:348-349`; a link-like button above the first line and below the last line of the chapter.
- When: A chapter with words exists in that direction.
- Job: Moves to the previous or next chapter. The arrow points the way the text runs.
- Limits: `{noun}` is `chapter` or `section` (glossary). One line, centred. Not in the Tab order.
- Belongs with: `reference.previous`, `reference.next`, `notice.review-crossed`.
- Known problems: none.

### 2.7 Reading screen: bottom bar

The counts at the left are drawn with the marks of their status and have no visible names. Other people were changing the labels for these counts at the time of reading.

#### `bottom.count-unknown`
- Text: `{n}` drawn underlined; screen readers hear `{n} unknown`; tooltip `Unknown words in this {noun}, every occurrence counted`
- Where: `BottomBar.tsx:18-20`; first number at the left of the bottom bar.
- When: Reading.
- Job: Shows how many unknown words are in the part of the chapter on screen, counting each occurrence.
- Limits: `{n}` without thousands separator. One line.
- Belongs with: `bottom.count-learning`, `bottom.count-known`, `start.example-caption`.
- Known problems: On a touch screen the count has no name at all (the tooltip is not shown).

#### `bottom.count-learning`
- Text: `{n}` drawn tinted; screen readers hear `{n} learning`; tooltip `Words you are learning in this {noun}, every occurrence counted`
- Where: `BottomBar.tsx:22-24`.
- When: Reading.
- Job: As above, for learning words.
- Limits: As above.
- Belongs with: as above.
- Known problems: As `bottom.count-unknown`.

#### `bottom.count-known`
- Text: `{n}` plain; screen readers hear `{n} known`; tooltip `Known words in this {noun}, every occurrence counted`
- Where: `BottomBar.tsx:26-28`.
- When: Reading.
- Job: As above, for known words.
- Limits: As above.
- Belongs with: as above.
- Known problems: As `bottom.count-unknown`.

#### `bottom.saved`
- Text: `{n} saved`; tooltip `Words saved for this language`
- Example: `17 saved`
- Where: `BottomBar.tsx:30-31`.
- When: Reading.
- Job: Shows how many words (learning and known) the reader has saved in this language, in all books.
- Limits: `{n}` without thousands separator (`1339 saved`). One line.
- Belongs with: `vocab.forget-question`.
- Known problems: none.

#### `bottom.hints`
- Text: `Tab review · k mark known · r reference · ? help` (each key drawn as a key cap)
- Where: `BottomBar.tsx:39`; middle of the bottom bar.
- When: Reading, wider than 600 px, with a mouse.
- Job: Reminds a keyboard user of the four most used keys.
- Limits: One line, cut with an ellipsis when narrow.
- Belongs with: `shortcut.*`, `toolbar.mark-known`.
- Known problems: With the reference pane open at 1280 px it is cut after "reference" (desktop screenshot 33). Keys are lower case here (`k`, `r`) and upper case in Help (`K`, `R`).

#### `bottom.position`
- Text: `{chapter} · {percent}%`; tooltip `{chapter}. Section {number} of {total}, {percent}% through the book`
- Examples: `1 El niño que vivió · 0%`; tooltip `1 El niño que vivió. Section 7 of 23, 0% through the book`
- Variants: without a chapter name, only `{percent}%` and the tooltip starts at `Section`; while a book opened for the first time is measured, no percentage and the tooltip has no `, {percent}% through the book`.
- Where: `BottomBar.tsx:101-106`; right end of the bottom bar.
- When: Reading.
- Job: Shows where the reader is: the chapter's name and how far through the book's text.
- Limits: Chapter name cut beyond 20 em; the percentage stays.
- Belongs with: `contents.slider`.
- Known problems: The tooltip always says "Section", also in books where the rest of the interface says "chapter"; the number counts files, not chapters.

### 2.8 Mark known

#### `undo.mark-known`
- Text: `Marked {words}{ in {chapter}} as known{kept}` where `{words}` is `1 word` or `{n} words`, ` in {chapter}` appears when the chapter has a name, and `{kept}` is empty, `, 1 learning word kept` or `, {k} learning words kept`
- Examples: `Marked 1,322 words in 1 El niño que vivió as known, 4 learning words kept`; `Marked 3 words as known`
- Where: `actions.ts:406-410`; undo toast.
- When: After Mark known (toolbar, vocabulary panel or K), if any word changed.
- Job: Confirms how many words became known and in which chapter, says learning words were left alone, and offers Undo, which puts every word back.
- Limits: Numbers with thousands separator. Undo toast: about 55 characters visible at 375 px. Stays 20 seconds; the timer stops while the pointer or focus is on it. Matched by tests.
- Belongs with: `toolbar.mark-known`, `toast.undo`.
- Known problems: At 375 px it is cut after "as known, 4" (phone screenshot 22). The chapter name is inserted without quotes, so the sentence reads "in 1 El niño que vivió as known".

### 2.9 Definition popup

#### `popup.label`
- Text: `Definition of {word}` (screen readers only)
- Where: `src/app/components/DefinitionPopup.tsx:329`.
- When: The popup is open.
- Job: Names the popup for screen readers.
- Limits: `{word}` as printed in the book.
- Belongs with: `popup.close`.
- Known problems: none.

#### `popup.close`
- Text: `Close definition` (screen readers only; icon button)
- Where: `DefinitionPopup.tsx:332`; cross at the top right of the popup.
- When: Popup open.
- Job: Closes the popup.
- Limits: Icon only.
- Belongs with: `popup.label`.
- Known problems: none.

#### `popup.heading`
- Text: `{printed} ({lookup}) · {reading} → {form} · {form reading}`, with each part present only when it applies
- Examples: `hablaba` then `hablar` on the next line; `遗忘 (遺忘) · yíwàng`; `言い聞かせた · いいきかせた → 言い聞かせる · いいきかせる`
- Where: `DefinitionPopup.tsx:385-399`.
- When: Popup open and the word has a reading, a separate lookup form, or a dictionary form different from the printed word.
- Job: Shows the word as printed and the form it is looked up under, with readings for Chinese and Japanese.
- Limits: Read in the book's language. Built from symbols, no English words.
- Belongs with: `popup.by-search`.
- Known problems: none.

#### `popup.gloss-source`
- Text: `CC-CEDICT`
- Where: `actions.ts:229`, shown at `DefinitionPopup.tsx:350`; small line under the short Chinese definition.
- When: Chinese word data in use and the word has a short definition from it.
- Job: Names the dictionary the first lines come from (on the device, before the online lookup).
- Limits: Proper name of a dictionary. Matched by a test.
- Belongs with: `help.credits.zh`.
- Known problems: none.

#### `popup.looking-up`
- Text: `Looking up...`
- Where: `DefinitionPopup.tsx:363`.
- When: While the lookup runs.
- Job: Shows that the definition is on its way.
- Limits: Matched by tests. Written with three full stops.
- Belongs with: `sr.lookup-done`.
- Known problems: Three full stops here; other waiting texts use the ellipsis character (`Scanning…`, `Loading…`).

#### `popup.not-found`
- Text: `No definition was found.`
- Where: `DefinitionPopup.tsx:461-462`.
- When: The dictionary has no entry for the word, and the analyser gave no short definition.
- Job: Says the dictionary has nothing for this word. Most often the word is a name, so the next control offers that.
- Limits: Italic. Matched by tests.
- Belongs with: `popup.this-is-a-name`, `popup.not-found-parts`.
- Known problems: none.

#### `popup.not-found-parts`
- Text: `No definition was found. Its parts:` followed by the entries of the word's parts
- Where: `DefinitionPopup.tsx:449-450`.
- When: A compound word has no entry but its parts do (Chinese, Japanese, Korean, German, Norwegian and others).
- Job: Says the whole word is missing and shows its parts' definitions instead.
- Limits: As above.
- Belongs with: `popup.not-found`.
- Known problems: none.

#### `popup.offline`
- Text: `Could not connect. Check your internet connection.`
- Where: `DefinitionPopup.tsx:404`.
- When: The lookup failed for want of a network.
- Job: Says why there is no definition and that the cause is the connection, not the word. The Try again button follows.
- Limits: Inside the popup.
- Belongs with: `popup.try-again`, `vocab.detail.offline`.
- Known problems: none.

#### `popup.timeout`
- Text: `The dictionary is slow to answer.`
- Where: `DefinitionPopup.tsx:405`.
- When: The lookup took too long.
- Job: Says the dictionary did not answer in time; trying again may work.
- Limits: As above.
- Belongs with: `popup.try-again`.
- Known problems: none.

#### `popup.try-again`
- Text: `Try again`
- Where: `DefinitionPopup.tsx:471-472`.
- When: After `popup.offline` or `popup.timeout`.
- Job: Repeats the lookup, skipping the stored copy.
- Limits: Button. Matched by tests.
- Belongs with: `settings.analysis.try-again`.
- Known problems: none.

#### `popup.by-search`
- Text: `Dictionary form found by search`
- Where: `DefinitionPopup.tsx:488`; small line above the entry.
- When: The printed form had no entry and the entry shown was found through a search of inflection tables.
- Job: Warns that the entry shown was found indirectly and may be for a different word.
- Limits: Small muted line.
- Belongs with: `fix.form-label`.
- Known problems: "search" is not explained anywhere in the app.

#### `popup.more-forms`
- Text: `{n} more form` / `{n} more forms`
- Example: `1 more form`, `3 more forms`
- Where: `DefinitionPopup.tsx:510-511`; button under the form-of lines.
- When: An entry has more than two lines such as "plural of casa".
- Job: Shows the remaining form-of lines.
- Limits: Matched by a test.
- Belongs with: none.
- Known problems: none.

#### `popup.this-is-a-name`
- Text: `This is a name`
- Where: `src/app/components/WordFix.tsx:78-79`; large button right under `popup.not-found`.
- When: No definition was found and the word is not yet a name.
- Job: Sets the word aside as a name: it is no longer marked, counted as unknown, or listed with the vocabulary. The popup closes and an undo toast follows.
- Limits: Matched by tests.
- Belongs with: `popup.name`, `undo.name-added`, `vocab.names-set-aside`, `help.how.name`.
- Known problems: none.

#### `popup.fix`
- Text: `Fix` (the fifth tab of a word's panel; key F on a computer)
- Where: `src/app/components/word-panel/PanelControls.tsx` (`WORD_TABS`), `FixTab.tsx`.
- When: A word's panel is open on a word in the book. A phrase has no Fix tab; its Words tab offers `phrase.one-word`.
- Job: Lists what can look wrong with the word, in the reader's words; two rows open a tool in the tab (stories FX1, FX2).
- Limits: Five tabs share the row at 375 px. Matched by tests.
- Belongs with: `fix.*`, `corrections.hint`.
- Known problems: On a desktop card placed above a word near the top, the list scrolls inside the card.

#### `popup.whole-phrase`
- Text: `Show the whole phrase`
- Where: `src/app/components/word-panel/LowLine.tsx`, a button under the low line, at the start of the row.
- When: The word is read inside a fixed expression that Wiktionary has an entry for (`src/phrases/expressions.ts`), and the line shows that expression's definition: `través` in "a través del vidrio" shows `a través de` in the dictionary form's place, then `across`. The expression's words wear a dashed outline on the page.
- Job: Opens the expression's phrase sheet, as selecting its words would. There a level saves it as a phrase.
- Limits: Matched by tests.
- Belongs with: the phrase sheet (Phrases, several words selected at once).
- Known problems: none.

### 2.10 The Fix tab

#### `fix.undo`
- Text: `Undo: {description}`, worded as Settings lists the correction (`{text} is treated as one word`, `{text} is split into {part} + {part}`, `{printed} is looked up as {form}`, with ` in “{before} {printed} {after}”` for a form kept only there)
- Examples: `Undo: 骆闻舟 is treated as one word`; `Undo: 대학생이 is split into 대학생 + 이`
- Where: `FixTab.tsx`, first row of the list.
- When: The word on screen exists because of an earlier correction.
- Job: Removes that correction. The undo of the undo is in the state line.
- Limits: Matched by tests.
- Belongs with: `corrections.item`, `undo.correction-removed`.
- Known problems: none.

#### `fix.rows`
- Text, each a title with an icon (Ane, 10 Dec: "fix - definition - word splits"):
  - `Definition` (definitions icon): to Definitions, which then end with `None fit? Look it up as another word` / `Now looked up as {form}` (search icon, opens `fix.form`)
  - `Word splits` (split icon): opens `fix.outline`
- Where: `FixTab.tsx` (`FixList`, `Row`); the row under Definitions is `LookUpAnother` in `DefinitionPopup.tsx`.
- Job: Two short ways in, named by what they change. Ignore is not here: it stands beside the levels, and an ignored word has `Stop ignoring` beside the line that says so, in the levels' place.
- Limits: Titles fit one line at 320 px. Matched by tests.
- Belongs with: `popup.fix`.
- Known problems: none.

#### `fix.back`
- Text: `‹ Fix`; screen-reader name `Back to the Fix list`. Escape does the same.
- Where: `FixTab.tsx`, top of a tool.
- Job: Back to the list.

#### `fix.outline`
- Text: `Cut it: tap between the letters`; gap buttons `Cut between {a} and {b}` (screen readers); preview ending `As it is now` / `After the change`; button `Split`, with `Tap a gap first` beside it while disabled; `Or take in a word next to it` (or `Take in a word next to it`) with buttons `‹ {previous + word}`, `{word + next} ›`, `{word + next two} ››`; `One letter, and nothing next to it to take in.` when there is nothing to do.
- Where: `FixTab.tsx` (`EdgeTool`).
- Job: Cut the word into parts, or join it with a neighbour, everywhere in this language, with the text around it shown as it will be (story FX3).
- Limits: Joins are offered across nothing, a space, a hyphen or an apostrophe, inside one block. Matched by tests.
- Belongs with: `undo.joined`, `undo.split`.
- Known problems: none.

#### `fix.form`
- Text: `Change it for` with the pick-one row `This sentence` | `Every “{printed}”`; the pick-one row of the dictionary forms the app knows; a field labelled `Or another word` (or `Dictionary form` when no forms are known), placeholder `Type a word` / `Type the dictionary form`, and `Save`.
- Where: `FixTab.tsx` (`FormTool`).
- Job: Chooses the word it is looked up and counted as, only in this sentence or every time it is printed (story FX4). Starts on This sentence.
- Limits: Matched by tests.
- Belongs with: `undo.form`, `line.forms`.
- Known problems: none.

#### `line.forms`
- Text: a pick-one row of two dictionary forms in the low line, screen-reader name `Looked up as, here`
- Where: `LowLine.tsx` (`FormsChoice`), `DefinitionPopup.tsx` (`lineForms`).
- When: The word has exactly two dictionary forms, each up to 9 characters (story FX5).
- Job: Picks the other form for this place only, without opening the panel.
- Belongs with: `fix.form`.

#### `phrase.one-word`
- Text: `Make it one word`, with a line saying the words become one word everywhere in this language
- Where: `PhraseSheet.tsx`, Words tab.
- When: A phrase of a few words with nothing but spaces, hyphens or apostrophes between them, not saved as a phrase.
- Job: Joins the words into one word (story FX6) and opens it.
- Belongs with: `undo.joined`.

### 2.11 Corrections: undo messages

Each change made with the fix controls or names shows one of these in an undo toast; Undo reverses exactly that change. All are undo toasts: about 55 characters visible at 375 px.

#### `undo.joined`
- Text: `{text} is now one word`
- Where: `src/app/corrections.ts:245`.
- When: After Join, or after joining text that had been split.
- Job: Confirms the join; Undo reverses it.
- Belongs with: `fix.join`, `corrections.item`.
- Limits, Known problems: none beyond the toast limits.

#### `undo.split`
- Text: `{text} is now split into {part} + {part}`
- Example: `대학생이 is now split into 대학생 + 이`
- Where: `corrections.ts:267`.
- When: After Split here.
- Job: Confirms the split; Undo reverses it.
- Belongs with: `fix.split-button`.
- Limits, Known problems: none.

#### `undo.unjoined-by-split`
- Text: `{text} is no longer one word`
- Where: `corrections.ts:263`.
- When: Splitting a word that existed only because of an earlier join removes the join.
- Job: Confirms the earlier join is gone.
- Belongs with: `undo.correction-removed`.
- Limits, Known problems: none.

#### `undo.form`
- Text: `{word} is now looked up as {form}`
- Example: `팔을 is now looked up as 팔`
- Where: `corrections.ts:282`.
- When: After saving a new dictionary form.
- Job: Confirms the new form; Undo restores the old one.
- Belongs with: `fix.save`.
- Limits, Known problems: none.

#### `undo.form-removed`
- Text: `{word} is no longer looked up as {form}`
- Where: `corrections.ts:278`.
- When: Saving the printed word itself (or nothing) as the dictionary form, when another form was set.
- Job: Confirms the earlier form is gone.
- Belongs with: `undo.form`.
- Limits, Known problems: none.

#### `undo.name-added`
- Text: `{name} is now a name`
- Example: `Albus is now a name`
- Where: `corrections.ts:345`.
- When: After `This is a name` or `Name`.
- Job: Confirms the word is set aside; Undo makes it a word again. Matched by a test.
- Belongs with: `popup.this-is-a-name`.
- Limits, Known problems: none.

#### `undo.name-removed`
- Text: `{name} is no longer a name`
- Where: `corrections.ts:354`, `304`.
- When: After `Undo: {name} is a name` in the popup, or Remove on a name in Settings.
- Job: Confirms the word counts again.
- Belongs with: `popup.undo-name`.
- Limits, Known problems: none.

#### `undo.correction-removed`
- Text: `{text} is no longer one word` / `{text} is no longer split` / `{printed} is no longer looked up as {form}` / `{text} is no longer a name`
- Where: `corrections.ts:297-304`.
- When: After Undo in the fix controls or Remove in Settings, Word corrections.
- Job: Confirms which correction was removed; Undo brings it back.
- Belongs with: `fix.undo`, `corrections.remove`.
- Limits, Known problems: none.

Confirming a name in Settings, `Find names in this book` (`corrections.ts:371`, `{text} is now a name`) is a change with no toast; the list's own buttons stand in for undo.

### 2.12 Contents panel

#### `contents.title`
- Text: `Table of Contents`
- Where: `src/app/components/TocPanel.tsx:72`; panel heading.
- When: Contents panel open.
- Job: Names the panel.
- Limits: One line.
- Belongs with: `toolbar.contents`, `contents.close`.
- Known problems: At 11:37 the working tree had changed this to `Contents` (someone else's edit, uncommitted). Before that change the label (`Contents`) and the heading (`Table of Contents`) differed, and the heading used title case while other headings use sentence case.

#### `contents.close`
- Text: `Close table of contents` (screen readers only; icon button)
- Where: `TocPanel.tsx:73`.
- When: Panel open.
- Job: Closes the panel.
- Limits: Icon only.
- Belongs with: `contents.title`.
- Known problems: none.

#### `contents.book-title` / `contents.book-author`
- Text: the book's title (or `Untitled`) and author, from the file
- Where: `TocPanel.tsx:79-82`.
- When: Panel open.
- Job: Shows which book the list belongs to.
- Limits: Book data, not interface text. `Untitled` is interface text (`src/epub/epub.ts:138`).
- Belongs with: `toolbar.book-title`.
- Known problems: none.

#### `contents.slider`
- Text: `Go to a {noun}` with `{n} / {total}` at the right, and under the slider the name of the contents entry for that position
- Example: `Go to a chapter` `7 / 23`, under it `1 El niño que vivió`
- Where: `TocPanel.tsx:113-117`, `134-136`.
- When: Panel open.
- Job: A slider that jumps to any part of the book when released, for long books where the list is long. The name under it shows where the thumb is.
- Limits: `{noun}` is chapter or section; `{n}` and `{total}` count the book's files.
- Belongs with: `bottom.position`.
- Known problems: The label says "chapter" but the numbers count files: the screenshot shows `Go to a chapter 7 / 23` while chapter 1 is shown, because the first six files are front matter.

#### `contents.toggle`
- Text: `Entries under {entry}` (screen readers only; expand and collapse button)
- Where: `TocPanel.tsx:230`.
- When: An entry has sub-entries.
- Job: Names the button that shows or hides an entry's sub-entries.
- Limits: `{entry}` is the book's label.
- Belongs with: none.
- Known problems: none.

### 2.13 Vocabulary panel

#### `vocab.title`
- Text: `Vocabulary`
- Where: `src/app/components/VocabPanel.tsx:282`; panel heading.
- When: Panel open.
- Job: Names the panel.
- Limits: One line.
- Belongs with: `toolbar.vocab`, `vocab.close`.
- Known problems: Label `Vocab`, heading `Vocabulary`.

#### `vocab.close`
- Text: `Close vocabulary` (screen readers only; icon button)
- Where: `VocabPanel.tsx:283`.
- When: Panel open.
- Job: Closes the panel.
- Limits: Icon only.
- Belongs with: `vocab.title`.
- Known problems: none.

#### `vocab.search`
- Text: placeholder `Search the book’s words` with a book open (it looks through every word of the book, the ones never marked too; no count, which read as the saved words and does not fit a phone), `Search 1,335 words` without one (the saved words), `Search Learning words` with one level shown; screen-reader name `Search words`
- Where: `VocabPanel.tsx`, `searchHint`.
- When: Panel open.
- Job: Filters the list to words that contain what is typed. A number is only what the search looks through, never read as the saved words (R21: "Search 7,745 words" beside 3,940 saved).
- Limits: Placeholder in a full-width field.
- Belongs with: `vocab.empty-query`.
- Known problems: none.

#### `vocab.filter-group`
- Text: `Status` (screen readers only; name of the four filter buttons)
- Where: `VocabPanel.tsx:296`.
- When: Panel open.
- Job: Names the group.
- Limits: Not shown.
- Belongs with: `vocab.filter.*`.
- Known problems: none.

#### `vocab.filter.all`
- Text: `All`; tooltip `Show all words`
- Where: `VocabPanel.tsx:36`.
- When: Panel open.
- Job: Shows words of every status.
- Limits: One of four equal segments, about 85 px each at 375 px.
- Belongs with: `vocab.filter.*`.
- Known problems: none.

#### `vocab.filter.unknown`
- Text: `Unknown` with a count under it; tooltip `Unknown words (only with “In this book”)`
- Example: `Unknown` / `8,193`
- Where: `VocabPanel.tsx:37`, count at `310`.
- When: Panel open.
- Job: Shows only unknown words, and how many there are with the current search. Unknown words are not saved, so they appear only when the list shows the open book's words.
- Limits: Count with thousands separator.
- Belongs with: `vocab.in-book`, `vocab.empty-unknown`, `vocab.badge`.
- Known problems: none.

#### `vocab.filter.learning`
- Text: `Learning` with a count; tooltip `Words you are learning`
- Where: `VocabPanel.tsx:38`.
- When: Panel open.
- Job: Shows only learning words and their number.
- Limits: As above.
- Belongs with: `vocab.filter.*`.
- Known problems: none.

#### `vocab.filter.known`
- Text: `Known` with a count; tooltip `Words you know`
- Where: `VocabPanel.tsx:39`.
- When: Panel open.
- Job: Shows only known words and their number.
- Limits: As above.
- Belongs with: `vocab.filter.*`.
- Known problems: none.

#### `vocab.in-book`
- Text: `In this book` (checkbox label)
- Where: `VocabPanel.tsx:329`.
- When: Panel open; disabled with no book open. Checked when the panel opens with a book.
- Job: Switches the list between every word of the open book (with its count, unknown words included) and the reader's saved words in this language across all books.
- Limits: One line beside the order drop-down.
- Belongs with: `vocab.order`, `vocab.empty-unknown`, `vocab.empty-scan`.
- Known problems: none.

#### `vocab.order`
- Text: options `Most frequent` and `A to Z`; screen-reader name `Order`
- Where: `VocabPanel.tsx:334-342`.
- When: `In this book` checked.
- Job: Sorts the book's words by how often they occur, or alphabetically.
- Limits: A drop-down in the same row as the checkbox and the status.
- Belongs with: `vocab.in-book`.
- Known problems: none.

#### `vocab.status`
- Text: one of `No book open`, `Scanning…`, `{percent}%`, `{n} unique in book`, `Scan found no words`; tooltip `Different words in the whole book, whatever the filters`
- Example: `8210 unique in book`
- Where: `VocabPanel.tsx:268-270`, `345`; right end of the checkbox row.
- When: Panel open.
- Job: Says how many different words the open book has, or that the count is being made.
- Limits: `{n}` without thousands separator. Matched by tests.
- Belongs with: `vocab.summary`.
- Known problems: On the same screen the filter counts use separators (`8,193`) and this does not (`8210`). The same number appears twice in different words: `8210 unique in book` and `8210 words` (phone screenshot 12).

#### `vocab.badge`
- Text: `unknown`, `learning`, `known` (each drawn with its mark)
- Where: `src/app/components/vocab/WordList.tsx:9`, `17`; right end of each row.
- When: Panel open.
- Job: Shows a word's status.
- Limits: Lower case.
- Belongs with: `vocab.cycle`.
- Known problems: none.

#### `vocab.cycle`
- Text: tooltip `{status}: click to change`; screen-reader name `Status of {word}: {status}. Change`
- Example: `Status of casa: learning. Change`
- Where: `WordList.tsx:128-129`; the badge is a button.
- When: Panel open.
- Job: Moves the word to the next status (unknown, learning, known, unknown). The row stays in place even if it no longer matches the filter.
- Limits: Matched by tests.
- Belongs with: `vocab.badge`.
- Known problems: The tooltip says "click"; on a touch screen it is a tap (the tooltip is not shown there).

#### `vocab.row`
- Text: the word, then `×{count}` when the list shows the book's words; tooltip `Show details`
- Example: `de ×3476`
- Where: `WordList.tsx:113-123`.
- When: Panel open.
- Job: Opens or closes the word's detail (definition and example sentences). `×{count}` is how often the word occurs in the book.
- Limits: `{count}` without separator.
- Belongs with: `vocab.detail.*`.
- Known problems: none.

#### `vocab.group`
- Text: the shared dictionary form, then the number of words in the group, then `×{count}`
- Where: `WordList.tsx:64-68`.
- When: Several listed words share a dictionary form.
- Job: Collapsible heading for the forms of one word.
- Limits: No English words.
- Belongs with: `vocab.group-mark`.
- Known problems: none.

#### `vocab.group-mark`
- Text: tooltips `Mark group as learning` / `Mark group as known`; screen-reader names `Mark the {key} group as learning` / `Mark the {key} group as known`; the visible text is the badge `learning` / `known`
- Where: `WordList.tsx:74-84`.
- When: A group heading is shown.
- Job: Gives every word in the group that status at once. An undo toast follows.
- Limits: Matched by tests.
- Belongs with: `undo.marked-group`.
- Known problems: The visible text is the same badge that shows a word's status in each row (`vocab.badge`); the button has no visible verb.

#### `undo.marked-group`
- Text: `Marked {n} words`
- Where: `VocabPanel.tsx:209`; undo toast.
- When: After a group mark that changed at least one word.
- Job: Confirms how many words changed; Undo puts them back.
- Limits: `{n}` without separator.
- Belongs with: `vocab.group-mark`, `undo.mark-known`.
- Known problems: No singular: one changed word gives `Marked 1 words`. The status given is not named, unlike `undo.mark-known`.

#### `vocab.show-more`
- Text: `Show more ({n} left)`
- Where: `VocabPanel.tsx:370`.
- When: More than 300 entries match.
- Job: Adds the next 300 entries to the list.
- Limits: `{n}` without separator. "Show more" matched by a test.
- Belongs with: none.
- Known problems: none.

#### `vocab.summary`
- Text: `{n} word` / `{n} words`, plus ` · {g} group` / ` · {g} groups` when there are groups; tooltip `Words listed with the current filters`
- Example: `8210 words`, `120 words · 4 groups`
- Where: `VocabPanel.tsx:376-379`; centred line under the list.
- When: The list is not empty.
- Job: Says how many words the filters show.
- Limits: Without separators.
- Belongs with: `vocab.status`.
- Known problems: See `vocab.status`.

#### `vocab.empty-scanning`
- Text: `Scanning the book…`
- Where: `VocabPanel.tsx:522`.
- When: `In this book` checked and the book is being read for its words.
- Job: Says why the list is empty for now.
- Belongs with: `vocab.status`.
- Limits, Known problems: none.

#### `vocab.empty-scan`
- Text: `The book scan found no words.` new line `Uncheck “In this book” to see all saved words.`
- Where: `VocabPanel.tsx:526-528`.
- When: The book yielded no words.
- Job: Says the book had no words the app could read, and how to see the saved words instead.
- Belongs with: `vocab.in-book`.
- Limits, Known problems: none.

#### `vocab.empty-none`
- Text: `No vocabulary saved yet.` new line `Tap words while reading to build your list.`
- Where: `VocabPanel.tsx:535-537`.
- When: No saved words in this language and the list shows saved words.
- Job: Tells a new reader the list fills as they tap words in a book.
- Limits: "No vocabulary saved yet" matched by a test.
- Belongs with: `start.lead`.
- Known problems: none.

#### `vocab.empty-unknown`
- Text: `Unknown words are only listed with “In this book” checked.`
- Where: `VocabPanel.tsx:541`.
- When: Unknown filter chosen while the list shows saved words.
- Job: Explains why the list is empty: unknown words are not saved, so they exist only as words of the open book.
- Belongs with: `vocab.filter.unknown`.
- Limits, Known problems: none.

#### `vocab.empty-query`
- Text: `No words matching “{query}” in the current filter.`
- Where: `VocabPanel.tsx:542`.
- When: A search matches nothing.
- Job: Says the search found nothing within the chosen filter.
- Limits: Matched by a test.
- Belongs with: `vocab.search`.
- Known problems: none.

#### `vocab.empty-filters`
- Text: `No words match the current filters.`
- Where: `VocabPanel.tsx:543`.
- When: A status filter matches nothing.
- Job: As above.
- Limits: Matched by a test.
- Belongs with: `vocab.empty-query`.
- Known problems: none.

#### `vocab.detail.loading`
- Text: `Loading…`
- Where: `src/app/components/vocab/WordDetail.tsx:60`.
- When: A word's detail opened, lookup running.
- Job: Shows the definition is on its way.
- Belongs with: `popup.looking-up`.
- Limits, Known problems: See `popup.looking-up` for the punctuation difference.

#### `vocab.detail.offline` / `vocab.detail.none`
- Text: `Offline: no definition available` / `No definition available`
- Where: `WordDetail.tsx:65`.
- When: Lookup failed for want of a network / found nothing.
- Job: Says there is no definition and, for the first, why.
- Belongs with: `popup.offline`, `popup.not-found`.
- Known problems: The popup says the same things in other words (`Could not connect. Check your internet connection.`, `No definition found for ...`).

#### `vocab.detail.searching`
- Text: `Searching book…`
- Where: `WordDetail.tsx:71`.
- When: Detail open, examples being found.
- Job: Shows example sentences from the book are on their way.
- Limits, Known problems: none.

#### `vocab.detail.no-examples`
- Text: `No examples found in this book`
- Where: `WordDetail.tsx:73`.
- When: The word does not occur in the open book.
- Job: Says there are no sentences to show.
- Limits, Known problems: none.

#### `vocab.detail.example`
- Text: `“{sentence}”` with the word in bold
- Where: `WordDetail.tsx:77`.
- When: Examples found (up to five).
- Job: Shows the word in context from the book.
- Limits: Book text.
- Known problems: none.

#### `vocab.detail.refetch`
- Text: `Re-fetch`; tooltip `Look the word up again on Wiktionary, ignoring the cache`
- Where: `WordDetail.tsx:86-89`.
- When: Detail open.
- Job: Looks the word up again, bypassing the stored copy, for when a definition is missing or stale.
- Limits: Matched by a test.
- Belongs with: `popup.try-again`.
- Known problems: The tooltip names Wiktionary although Settings can set a custom dictionary for the language; "cache" is a technical term used nowhere else.

#### `vocab.names-set-aside`
- Text: `{n} name set aside` / `{n} names set aside`; tooltip `Show the names in Settings, under Word corrections`
- Where: `VocabPanel.tsx:384-385`.
- When: The language has names.
- Job: Says names are left out of the list and opens Settings at Word corrections to see them.
- Limits: `{n}` with separator.
- Belongs with: `popup.this-is-a-name`, `corrections.title`.
- Known problems: none.

#### `vocab.find-names`
- Text: `Find names in this book`; tooltip `Open Settings at Word corrections, where the book's likely names can be listed and confirmed`
- Where: `VocabPanel.tsx:392-395`.
- When: A Chinese book is open.
- Job: Opens Settings at Word corrections, where the name search runs.
- Limits: Matched by tests.
- Belongs with: `names.find`.
- Known problems: The button has the same text as the button in Settings that starts the search, but here it only opens Settings.

#### `vocab.mark-page`
- Text: `Mark unknown words in this {noun} as known`; tooltip `Mark every unknown word in the current {noun} as known; words you are learning stay (K)`
- Where: `VocabPanel.tsx:403-408`.
- When: Panel open; disabled with no book.
- Job: As `toolbar.mark-known`.
- Limits: One line at 375 px (small bold text).
- Belongs with: `toolbar.mark-known`, `undo.mark-known`.
- Known problems: See `toolbar.mark-known`.

#### `vocab.backup`
- Text: `Back up`; tooltip `Save all your words, corrections and settings to a file`
- Where: `VocabPanel.tsx:415-418`.
- When: Panel open.
- Job: Downloads a file named `hilight-backup-{YYYY-MM-DD}.json` (`VocabPanel.tsx:230`) holding all saved words in every language, word corrections and settings, to move to another device or keep safe.
- Limits: Half-width button. Tooltip matched by a test.
- Belongs with: `vocab.import`, `error.backup`, `storage.words-not-saved`.
- Known problems: none.

#### `vocab.import`
- Text: `Import`; tooltip `Restore a backup or import a word list`; the hidden file field is named `Backup or word list to import` for screen readers
- Where: `VocabPanel.tsx:422-431`.
- When: Panel open.
- Job: Reads a backup file (or an older word-list file) and merges it in: restored statuses replace stored ones for the same word; other words stay.
- Limits: Half-width button.
- Belongs with: `restore.*`, `error.restore`.
- Known problems: none.

#### `vocab.forget-in-book`
- Text: `Forget in book`; tooltip `Forget saved words that appear in the current book`
- Where: `VocabPanel.tsx:499-503`.
- When: Panel open; disabled until the book scan has words.
- Job: Sets every saved word that occurs in the open book back to unknown. No question first; an undo toast follows.
- Limits: Half-width danger button. Matched by tests.
- Belongs with: `undo.forgot-in-book`.
- Known problems: "Forget" is not explained elsewhere.

#### `vocab.forget-all`
- Text: `Forget all`; tooltip `Forget all saved words for this language`
- Where: `VocabPanel.tsx:508-512`.
- When: Panel open; disabled with no saved words.
- Job: Asks for confirmation in place, then sets every saved word in this language back to unknown.
- Limits: Half-width danger button. Matched by tests.
- Belongs with: `vocab.forget-question`.
- Known problems: none.

#### `vocab.forget-question`
- Text: `Forget all {n} word?` / `Forget all {n} words?`
- Example: `Forget all 31 words?`
- Where: `VocabPanel.tsx:484-485`; replaces the two Forget buttons.
- When: After Forget all; goes away by itself after 5 seconds.
- Job: Asks before a large change, with the number of words it affects. Read aloud. Undo is still offered after.
- Limits: `{n}` with separator. Shares the row with two buttons; at 375 px it fits on one line at 31 words.
- Belongs with: `vocab.forget-yes`, `vocab.forget-cancel`.
- Known problems: none.

#### `vocab.forget-yes`
- Text: `Yes, forget`
- Where: `VocabPanel.tsx:487-488`.
- When: With the question.
- Job: Confirms. Every saved word in the language becomes unknown; an undo toast follows.
- Limits: Matched by tests.
- Belongs with: `undo.forgot`.
- Known problems: none.

#### `vocab.forget-cancel`
- Text: `Cancel`
- Where: `VocabPanel.tsx:490-491`; has focus while the question shows.
- When: With the question.
- Job: Leaves the words as they are.
- Limits: Matched by tests.
- Belongs with: `vocab.forget-question`.
- Known problems: none.

#### `undo.forgot` / `undo.forgot-in-book`
- Text: `Forgot {n} words` / `Forgot {n} words in book`
- Where: `VocabPanel.tsx:216`; undo toast.
- When: After forgetting.
- Job: Confirms how many words were set back to unknown; Undo restores their statuses.
- Limits: `{n}` without separator.
- Belongs with: `vocab.forget-*`.
- Known problems: No singular (`Forgot 1 words`). "in book" lacks an article, unlike the rest of the panel ("in this book").

#### `error.save-level`
- Text: `Could not save the change.`
- Where: `VocabPanel.tsx:185`; error toast.
- When: Changing a status from the panel failed to save.
- Job: Says the status change did not stick.
- Limits: Error toast.
- Belongs with: `storage.words-not-saved`.
- Known problems: none.

#### `error.backup`
- Text: `Could not make the backup.`
- Where: `VocabPanel.tsx:235`; error toast.
- When: Making the backup file failed.
- Job: Says no file was saved. Nothing in the app changed.
- Belongs with: `vocab.backup`.
- Limits, Known problems: none.

#### `error.restore`
- Text: `Could not restore the file.`
- Where: `VocabPanel.tsx:254`; error toast.
- When: Restoring failed for a reason other than the file's kind.
- Job: Says the restore did not complete.
- Limits: Error toast.
- Belongs with: `restore.*`.
- Known problems: It does not say whether part of the file was restored.

#### `restore.not-backup`
- Text: `That file is not a hilight backup or word list.`
- Where: `src/app/backup.ts:65`; error toast.
- When: The chosen file is not JSON, or not a hilight backup.
- Job: Says the file was not used; nothing changed.
- Limits: Matched by a test.
- Belongs with: `vocab.import`.
- Known problems: none.

#### `restore.version`
- Text: `That backup was made by a different version of hilight.`
- Where: `backup.ts:314`; error toast.
- When: A backup with an unknown format number.
- Job: Says the file could not be read; nothing changed.
- Limits, Known problems: none.

#### `restore.summary`
- Text, word list file: `Imported {n} word` / `Imported {n} words`, or `No words were imported`
- Text, backup file: `Added from the backup: {list}.` where `{list}` joins, with commas and a final `and`, the parts that apply: `{n} word(s) in {m} language(s)`, phrases, notes, books, lookups, practice records, `{c} correction(s)`; then ` Settings changed to match the backup: {names}.` naming, as Settings does, each setting whose value here the backup changed (none said when none changed, R22); then ` Reload the page to apply settings.` when a setting needs a reload (the book language); then ` Custom dictionary links were skipped. Set them in Settings.` when the file held any. With no parts, the settings sentence stands alone.
- Text, backup with nothing: `The backup held nothing to restore`, or `The backup held nothing else to restore. Custom dictionary addresses in the file were not applied; set them under Settings.`
- Examples: `Added from the backup: 1 word in 1 language.`; `Added from the backup: 134 words in 1 language and 2 books. Settings changed to match the backup: text size and colours.`; `Settings changed to match the backup: book language. Reload the page to apply settings.`; `Imported 2 words`
- Where: `backup.ts:346-361`; notice toast.
- When: After a successful Import.
- Job: Says what the file brought in, whether a reload is needed for everything to take effect, and that custom dictionary addresses were left out on purpose (they would send lookups to someone else's server).
- Limits: Numbers with separators. Notice toast, two lines; the longest variants are over 150 characters. Matched by tests.
- Belongs with: `vocab.import`, `settings.dictionary.*`.
- Known problems: The longer variants are cut at two lines on a phone, which hides the reload and dictionary sentences. Some variants end with a full stop and some do not (`Restored 1 word in 1 language`, `The backup held nothing to restore`).

### 2.14 Review mode

#### `review.grade`
- Text: buttons `Unknown`, `Learning`, `Known` (each drawn with its mark); tooltips `Mark as unknown and go to the next word (1 marks without moving)`, `Mark as learning and go to the next word (2 marks without moving)`, `Mark as known and go to the next word (3 marks without moving)`
- Where: `src/app/components/ReviewBar.tsx:9-13`, `35`, `48`; a row of three in the bottom bar.
- When: Review mode.
- Job: Gives the word in the ring that status and moves to the next word.
- Limits: One row of three equal buttons at 375 px.
- Belongs with: `vocab.badge`, `start.example-caption`, `help.review.touch`, `shortcut.grade`.
- Known problems: Help describes these buttons as `? ~ ✓`.

#### `review.prev` / `review.definition` / `review.next`
- Text: `Prev`, `Definition`, `Next`; tooltips `Previous word (Shift+Tab)`, `Show definition (d)`, `Next word (Tab)`
- Where: `ReviewBar.tsx:53-60`.
- When: Review mode.
- Job: Move the ring back or on without grading, or open the definition popup for the word in the ring.
- Limits: Three equal buttons at 375 px.
- Belongs with: `help.review.touch`.
- Known problems: "Prev" is an abbreviation; the tooltip spells out "Previous".

#### `review.exit`
- Text: tooltip `Exit review (Esc)`; screen-reader name `Exit review`; visible as a cross icon
- Where: `ReviewBar.tsx:80`; end of the counts row.
- When: Review mode.
- Job: Leaves review mode.
- Limits: Icon only. Matched by tests.
- Belongs with: `help.review.touch`, `shortcut.esc-review`.
- Known problems: Help tells touch users to press "Exit", a word that is not on screen.

#### `review.controls`
- Text: `Review controls` (screen readers only; group name)
- Where: `ReviewBar.tsx:28`.
- When: Review mode.
- Job: Names the group of buttons.
- Limits, Known problems: none.

#### `review.key-hints`
- Text: `← → ↑ ↓ move · 1 2 3 grade · Space repeat grade`
- Where: `ReviewBar.tsx:65-70`.
- When: Review mode, wider than 600 px, mouse.
- Job: Reminds keyboard users of the review keys.
- Limits: One line, cut with an ellipsis.
- Belongs with: `shortcut.*`.
- Known problems: none.

#### `notice.review-crossed`
- Text: `Now in {chapter}`, or `Now in the next section` / `Now in the previous section` when the chapter has no name
- Example: `Now in 2 El vidrio que se desvaneció`
- Where: `actions.ts:44`; notice toast.
- When: Review moved past the end (or start) of a chapter into the next (or previous) one by itself.
- Job: Tells the reader the page changed under them and where they are now.
- Limits: Notice toast.
- Belongs with: `banner.*`.
- Known problems: Fixed "section" in the fallback while `{noun}` elsewhere may say "chapter". The chapter name is inserted without quotes.

### 2.15 Settings

#### `settings.title`
- Text: `Settings`
- Where: `src/app/components/SettingsModal.tsx:53`; dialog heading.
- When: Settings open.
- Job: Names the dialog. Every change in it applies at once; there is no Save.
- Limits: Matched by tests.
- Belongs with: `dialog.close`.
- Known problems: none.

#### `dialog.close`
- Text: `Close` (screen readers only; cross icon)
- Where: `src/app/components/Modal.tsx:52`; top right of every dialog (Settings, Help, word-data question).
- When: A dialog is open.
- Job: Closes the dialog.
- Limits, Known problems: none.

#### `settings.appearance`
- Text: `Appearance` (shown as `APPEARANCE`)
- Where: `SettingsModal.tsx:54`.
- Job: Section heading for how the book looks.
- Limits: Capitals by style.
- Belongs with: `help.toolbar.settings`.
- When, Known problems: Settings open; none.

#### `settings.theme`
- Text: `Colour scheme`; options `System`, `Light`, `Sepia`, `Dark`, each over a swatch showing `Aa` (hidden from screen readers)
- Where: `src/app/components/ThemeChoice.tsx:6`, `73`, `80`.
- When: Settings open.
- Job: Chooses the colours of the whole app; System follows the device's light or dark setting.
- Limits: Four equal segments at 375 px. British spelling "Colour". "Sepia" matched by a test.
- Belongs with: `help.toolbar.settings`.
- Known problems: none.

#### `settings.text-size`
- Text: `Text size`; buttons `A−` and `A+` (screen-reader names `Smaller text`, `Larger text`); value `{n}` (screen readers hear `Text size {n}`)
- Where: `SettingsModal.tsx:157-167`.
- When: Settings open.
- Job: Changes the book's text size from 12 to 24; the font preview under it shows the result.
- Limits: `{n}` 12 to 24.
- Belongs with: `sample.font.*`.
- Known problems: none.

#### `settings.line-spacing`
- Text: `Line spacing`; options `Tight`, `Normal`, `Loose`
- Where: `SettingsModal.tsx:37-41`, `57`.
- When: Settings open.
- Job: Changes the space between lines of the book.
- Limits: Three segments beside the label.
- Belongs with: none.
- Known problems: none.

#### `settings.justify`
- Text: `Justify text`; options `Automatic`, `On`, `Off`; hint `Automatic: ragged on a phone, justified on a wider screen. Chinese and Japanese are always justified.`
- Where: `SettingsModal.tsx:43-47`, `59-63`.
- When: Settings open.
- Job: Chooses whether lines of the book are aligned on both edges.
- Limits: Hint two lines at 375 px. "ragged" is a typesetting term. "Off" matched by a test.
- Belongs with: none.
- Known problems: none.

#### `settings.mark-unknown`
- Text: `Mark unknown words`; hint `Off: only words you are learning are marked.`
- Where: `SettingsModal.tsx:66-69`.
- When: Settings open.
- Job: Turns the underline of unknown words on or off. Words still respond to taps either way.
- Limits: Switch row.
- Belongs with: `start.example-caption`.
- Known problems: none.

#### `settings.vertical`
- Text: `Vertical text`; hint `For Japanese and Chinese books set that way.`
- Where: `SettingsModal.tsx:72-75`.
- When: Settings open.
- Job: Shows books that are typeset top to bottom that way; off, every book is shown in horizontal lines.
- Limits: Switch row.
- Belongs with: none.
- Known problems: none.

#### `settings.this-book`
- Text: heading `This book`; label `Read this book as`; a drop-down of language names; hint `Words, word splitting and the dictionary follow this language.` with ` Your choice is kept for this book.` when a book is open
- Where: `SettingsModal.tsx:78-85`.
- When: Settings open.
- Job: Same control as `more.language`. Says what depends on the language and that the choice is remembered per book.
- Limits: Heading in capitals.
- Belongs with: `more.language`, `notice.language-*`.
- Known problems: With no book open, the section is still headed "This book" and the label still says "Read this book as".

#### `settings.analysis.heading`
- Text: `Word analysis`
- Where: `SettingsModal.tsx:229`.
- When: Settings open.
- Job: Heads one row each for Korean, Japanese and Chinese.
- Limits: Capitals by style.
- Belongs with: `question.title`.
- Known problems: See glossary, word data.

#### `settings.analysis.switch`
- Text: the language name (`Korean`, `Japanese`, `Chinese`) as the label of a switch
- Where: `SettingsModal.tsx:247`.
- When: Settings open.
- Job: Turns that language's word data on (downloading it if needed) or off.
- Limits: Rows in the order Korean, Japanese, Chinese. "Japanese" matched by tests.
- Belongs with: `question.download`, `question.not-now`.
- Known problems: none.

#### `settings.analysis.state`
- Text: one of `Not in use`, `Downloading {percent}%`, `In use`, `Could not be loaded`, `Not in use. Its memory is freed when the page reloads.`, `Starts when you open a {Language} book`
- Where: `SettingsModal.tsx:202-210`, `239-242`; muted line under the language name.
- When: Settings open.
- Job: Says what the word data is doing now. The "memory" variant appears after turning it off in this session: it is off, but the memory is only freed on reload. The "Starts when" variant: switched on, but no book in that language has been opened since the page loaded.
- Limits: "Not in use" matched by tests.
- Belongs with: `settings.analysis.reload`, `settings.analysis.try-again`.
- Known problems: none.

#### `settings.analysis.reload` / `settings.analysis.try-again` / `settings.analysis.remove`
- Text: `Reload`, `Try again`, `Remove data`
- Where: `SettingsModal.tsx:255`, `260`, `265`; small buttons at the end of the state line.
- When: `Reload` with the memory variant; `Try again` after a failure; `Remove data` when the file is on the device and not downloading.
- Job: Reload reloads the page to free memory. Try again repeats the download. Remove data turns the word data off and deletes its file from the device.
- Limits: All matched by tests.
- Belongs with: `question.detail`.
- Known problems: none.

#### `settings.analysis.details`
- Text: `{benefit} {size} MB download. It takes about {memory} MB of memory while in use.` or with `{size} MB, on this device.` when the file is stored
- Example: `With it, verbs and adjectives are recognised as whole words and looked up by their dictionary form. 17.8 MB download. It takes about 115 MB of memory while in use.`
- Where: `SettingsModal.tsx:273`.
- When: Settings open.
- Job: Gives what the word data does and costs, as in the question.
- Limits: Three to four lines at 375 px.
- Belongs with: `analyser.benefit.*`, `question.detail`.
- Known problems: none.

#### `settings.analysis.timing`
- Text: `Last start: {total} s ({download} s to download, {start} s to start).` or `... ({download} s to read the file from this device, {start} s to start).`
- Example: `Last start: 3.2 s (2.1 s to download, 1.1 s to start).`
- Where: `SettingsModal.tsx:216-219`.
- When: The word data has started at least once on this device.
- Job: Shows how long starting took, to help decide whether to keep it on.
- Limits: One decimal.
- Belongs with: none.
- Known problems: none.

#### `corrections.title`
- Text: `Word corrections`
- Where: `src/app/components/CorrectionSettings.tsx:35`.
- When: Settings open, and the language has corrections or a Chinese book is open.
- Job: Heads the list of the reader's own corrections in this language.
- Limits: Matched by tests.
- Belongs with: `popup.fix`.
- Known problems: Called "Fix" in the word panel and "corrections" here.

#### `corrections.item`
- Text: one per correction: `{text} is one word`, `{text} is split into {part} + {part}`, `{printed} is looked up as {form}`, `{text} is a name`, `{text} is a name (one word)`
- Where: `src/app/corrections.ts:150-161`, `CorrectionSettings.tsx:70`.
- When: With `corrections.title`.
- Job: Describes each stored correction.
- Limits: Book-language text inside English frames.
- Belongs with: `fix.undo`, `undo.correction-removed`.
- Known problems: Names are stored in lower case for some languages, so a name may be listed as `albus is a name` (seen in tests).

#### `corrections.remove`
- Text: `Remove`; screen-reader name `Remove: {item}`
- Example: `Remove: 팔을 is looked up as 팔`
- Where: `CorrectionSettings.tsx:44-47`.
- When: With `corrections.item`.
- Job: Removes that correction; an undo toast follows.
- Limits: Matched by tests.
- Belongs with: `undo.correction-removed`.
- Known problems: none.

#### `corrections.hint`
- Text: `Added from a word's Fix tab when something about it looked wrong.`
- Where: `CorrectionSettings.tsx:53`.
- When: With `corrections.title`.
- Job: Says where corrections are made.
- Limits, Known problems: none.

#### `names.needs-analyser`
- Text: `Turn on the Chinese word analyser above to find the names in this book.`
- Where: `CorrectionSettings.tsx:103`.
- When: Chinese book open and the Chinese word data is not in use.
- Job: Says the name search needs the word data and where to turn it on.
- Limits: Matched by a test.
- Belongs with: `settings.analysis.switch`.
- Known problems: Uses "word analyser", a term not used for the switch it points to.

#### `names.find`
- Text: `Find names in this book`
- Where: `CorrectionSettings.tsx:139`.
- When: Chinese book open, word data in use, no search run yet.
- Job: Reads the whole book and lists words that look like names, for the reader to confirm.
- Limits: Matched by tests.
- Belongs with: `vocab.find-names`.
- Known problems: See `vocab.find-names`.

#### `names.progress`
- Text: `Looking through the book... {percent}%`
- Where: `CorrectionSettings.tsx:144`.
- When: Search running.
- Job: Shows progress.
- Known problems: Three full stops, as `popup.looking-up`.
- Limits, Belongs with: `sr.names-*`.

#### `names.none` / `names.done`
- Text: `No likely names found.` / `No more names to check.`
- Where: `CorrectionSettings.tsx:148`, `151`.
- When: The search found none / every suggestion was answered.
- Job: Ends the search with a result.
- Limits: First matched by a test.
- Belongs with: `names.find`.
- Known problems: none.

#### `names.intro`
- Text: `These appear often and look like names. Check each one: some are ordinary words.`
- Where: `CorrectionSettings.tsx:169`.
- When: Suggestions listed.
- Job: Says the list is a guess and must be checked one by one.
- Limits: Matched by a test.
- Known problems: none.

#### `names.row`
- Text: `{name}, {n} times`, then a sample sentence from the book; buttons `Name` and `Not a name` (screen-reader names `Name: {name}`, `Not a name: {name}`)
- Example: `骆闻舟, 312 times`
- Where: `CorrectionSettings.tsx:176`, `183-187`.
- When: Suggestions listed (30 at a time).
- Job: Name makes the text one word and a name, with no toast; Not a name drops it from the list for this session.
- Limits: `{n}` without separator. Matched by tests.
- Belongs with: `popup.this-is-a-name`.
- Known problems: none.

#### `settings.dictionary.heading` / `settings.dictionary.provider`
- Text: heading `Dictionary`; label `Dictionary for {Language}`; options `Wiktionary`, `Custom URL`
- Where: `SettingsModal.tsx:353-363`.
- When: Settings open.
- Job: Chooses where definitions in this language come from.
- Limits: "Dictionary for English" matched by tests.
- Belongs with: `settings.dictionary.*`.
- Known problems: none.

#### `settings.dictionary.saved`
- Text: `Saved`
- Where: `SettingsModal.tsx:291`; beside the label, for 2 seconds; read aloud.
- When: After a dictionary change is stored.
- Job: Confirms the change was kept (there is no Save button).
- Limits, Known problems: none.

#### `settings.dictionary.url`
- Text: label `URL template`; placeholder `https://api.example.com/{lang}/{word}`; hint `Use {word} for the word and {lang} for the language code.`; error `Enter the URL template, or choose Wiktionary.`
- Where: `SettingsModal.tsx:370`, `378`, `397`, `401`.
- When: Custom URL chosen; the error when the field is left empty.
- Job: Takes the address of another dictionary. `{word}` and `{lang}` here are literal text the reader types, not app placeholders.
- Limits: "URL" and "template" are technical terms. Label matched by tests.
- Belongs with: `restore.summary`.
- Known problems: none.

#### `settings.dictionary.reset`
- Text: `Reset to default`
- Where: `SettingsModal.tsx:408`.
- When: Custom URL chosen or stored.
- Job: Goes back to Wiktionary and clears the address.
- Limits: Matched by a test.
- Known problems: none.

### 2.16 Help

The dialog's full text is in Appendix A. Other people were editing Help at the time of reading. The short ids:

#### `help.title`
- Text: `Help`
- Where: `src/app/components/HelpModal.tsx:15`.
- When: Help open (More, Help; focus bar; `?`).
- Job: Names the dialog.
- Known problems: none.

#### `help.how.*`, `help.toolbar.*`, `help.note`, `help.review.*`, `help.shortcuts.*`, `help.credits.*`
- Text, Where, Job: see Appendix A.
- Limits: Two-column term and description lists; on touch screens without a hovering pointer the keyboard section is hidden.
- Known problems:
  - `help.review.touch` names `? ~ ✓` for the grade buttons, which read `Unknown`, `Learning`, `Known`, and `Exit`, which is a cross icon with no word.
  - `help.toolbar.more` lists Reference and Open book, which the More menu hides below 600 px.
  - `help.how.name` says "This is a name" is "Under Fix this word"; in the popup the large button sits above Fix this word, and when a definition was found the button reads `Name` beside it.
  - `help.toolbar.settings` lists colour scheme, text size and vertical text, and leaves out line spacing, justify and mark unknown words. It says Settings is "Under More"; on the start screen it is an icon in the header.
  - `help.how.long-press` and `help.how.right-click` say the same thing in two wordings (`Show the dictionary definition`, `Show dictionary definition (desktop)`).
  - Help shows letter keys in upper case (`K`); the bottom bar shows them in lower case (`k`).

### 2.17 Keyboard shortcuts (shown in Help)

Source `src/app/shortcuts.ts`. Section headings `Reading`, `Review Mode`, `General` (line 21). Each row is a key label and a description, listed in Appendix A.3.

### 2.18 Toasts and notices not covered above

#### `toast.undo`
- Text: `Undo`
- Where: `src/app/components/Toasts.tsx:76`; button in every undo toast.
- When: With every undo toast.
- Job: Reverses the change the message names. The toast stays 20 seconds, longer while the pointer or focus is on it.
- Limits: Matched by tests.
- Belongs with: every `undo.*`.
- Known problems: none.

#### `toast.dismiss`
- Text: `Dismiss` (screen readers only; cross icon)
- Where: `Toasts.tsx:78`, `93`.
- When: Undo and action toasts.
- Job: Closes the toast without acting.
- Limits: Matched by tests.
- Known problems: none.

#### `undo.nouns-saved-as-nouns`
- Text: `“pedidos” is now saved as the noun pedido, not as pedir: an article comes before it.`; for more than one: `“pedidos” is now saved as the noun pedido and “cartas” as carta: an article comes before them.`; past three: `“a” is now saved as A, “b” as B, “c” as C, and 2 more words were moved too`
- Where: `src/app/noun-readings.ts`, in the What changed card, with Undo.
- When: Once per language, when its table of forms comes into use: a saved word whose last lookup stood right after an article, and whose dictionary entry makes it a form of a noun other than the word its level was saved under.
- Job: Says which words moved to the noun, and offers to put them back.
- Known problems: none.

#### `undo.left-on-another-form`
- Text: `“botas” is now saved as bota, not as boto.`; for more than one: `“pobladas” is now saved as poblado and “quejó” as quejar.` (each word with the word it moved to; Ane found a count with a list of the printed words alone weird, 11 Dec)
- Where: `src/app/noun-readings.ts`, in the What changed card, with Undo.
- When: Once per language: a word the reader looked up shows no level, because the table of forms now takes it for its usual word, while another of its dictionary forms kept the level it was saved under.
- Job: Says the level moved to the usual word, and offers to put it back.
- Known problems: none.

#### `undo.phrases-in-patterns`
- Text: `“he vuelto a perder” is now saved as volver a + infinitive.`; for more than one: `“voy a comer” is now saved as ir a + infinitive and “tengo que irme” as tener que + infinitive.`; past three: `…, and 2 more phrases were changed the same way.`
- Where: `src/app/fold-patterns.ts`, in the What changed card, with Undo.
- When: Once per language and per list of its grammar patterns: a phrase saved before the app knew its grammar pattern, whose words the pattern takes all of. The pattern keeps its own level if it was saved, else the phrase's; notes are joined and practice moves with it.
- Job: Says which saved phrases are now kept as their grammar pattern, and offers to put them back.
- Known problems: none.

#### `vocab.pattern-name`
- Text: a grammar pattern's own words with the place for the reader's word in a small grey box: `do` (infinitive or verb), `doing` (gerund), `done` (participle), `someone`, `something`, `time`; `…` for Japanese, Korean and Chinese places. Read out as the dictionary's name (`volver a + infinitive`).
- Where: `src/app/components/vocab/PhraseName.tsx`, in the Phrases list and the phrase page's title.
- Job: Shows what kind of word goes in the pattern in plain words, so that the name reads like its definition (`volver a [do]`, `(do) again`).
- Known problems: none.

#### `vocab.pattern-forms`
- Text: for each form met in the book, `volviera a moverse · 1 sentence` and the first sentence; empty states `Open a book to see other forms of this phrase in it.`, `Looking through the book…`, `No form of this phrase appears in this book.`
- Where: `src/app/components/vocab/PhraseView.tsx` (PatternForms), the Forms tab of a grammar pattern's page.
- Job: Shows the forms of the pattern the reader met, each opening in the book.
- Known problems: none.

#### `practice.other-words`
- Text: `Or is botas another word?`, then a button for each other dictionary form (`bota`); after a press: `“botas” is now saved as bota.` with Undo.
- Where: `src/app/components/practice/DefinitionsSheet.tsx`, under the definitions in the Practice definitions sheet, once the card shows the word.
- When: The word as printed in the card's sentence can be a form of other dictionary forms than the saved word.
- Job: Lets the reader say which word it is; the spelling is read as that word from then on, and the level moves there.
- Known problems: none.

#### `error.undo-failed`
- Text: `Undo failed. Check the console for details.`
- Where: `Toasts.tsx:10`; error toast.
- When: Undo could not be applied.
- Job: Says the change was not reversed.
- Limits: Error toast.
- Known problems: "the console" means the browser's developer tools, which readers do not normally open.

#### `error.generic`
- Text, by what failed (`src/app/async-errors.ts`, told from the error):
  - a part of the app could not load: `Part of HiLight could not load, perhaps because a new version just came out. Reload to get it.` with a **Reload** button;
  - no internet: `HiLight could not reach the internet just now. Check your connection, then try again.`;
  - storage full: as `STORAGE_MESSAGES.full`;
  - storage lost (Safari, after a phone puts the app away): `HiLight lost its link to the storage on this device. Reload to keep saving your words.` with a **Reload** button;
  - anything else: `Something went wrong. If it happens again, please tell us what you were doing.` with a **Report a problem** button, which opens a GitHub issue with the error filled in.
- Where: `src/main.tsx` (unhandledrejection); the message slip.
- When: Any failure in the background that no handler caught.
- Job: Says what kind of thing failed and offers the one step that helps.
- Limits: One line; at most one button.

#### `error.lazy-load`
- Text: `Part of the app could not be loaded. Check the connection and try again.`
- Where: `src/app/lazy.tsx:51`; error toast.
- When: Opening Settings, Help, a panel or the word-data question for the first time while offline, before the app's files were stored.
- Job: Says the panel or dialog did not open because of the connection; trying again later works.
- Limits: Error toast.
- Known problems: none.

#### `storage.unavailable`
- Text: `Your browser is not letting hilight store anything, so words and settings will be forgotten when this page closes.`
- Where: `src/app/state.ts:455`; notice toast.
- When: The browser refuses storage (private window, cookies blocked). Once per page load.
- Job: Warns that nothing will be kept after the page closes.
- Limits: About 115 characters; notice toast.
- Belongs with: `storage.*`.
- Known problems: Cut at two lines on a phone; the consequence ("forgotten when this page closes") is in the hidden part.

#### `storage.full`
- Text: `Storage is full. New settings may not be kept.`
- Where: `state.ts:456`; notice toast.
- When: A settings write was refused for lack of space.
- Job: Warns that recent settings may be lost on closing.
- Limits: Notice toast.
- Known problems: none.

#### `storage.words-not-saved`
- Text: `Could not save your words. They will be kept until this page closes. Back up from the vocabulary panel to keep them.` with the button `Open vocabulary`
- Where: `state.ts:457`, `465`; action toast (no timer, stays until used or dismissed).
- When: A change to saved words could not be written.
- Job: Warns that word changes are at risk and gives the way to keep them: open the panel and use Back up.
- Limits: About 115 characters, two lines with a button and a close button; full text in the tooltip. Button matched by a test.
- Belongs with: `vocab.backup`.
- Known problems: At 375 px most of the text is cut; the instruction to back up is not visible.

#### `storage.blocked`
- Text: `Close other hilight tabs, then reload, to load your saved words.`
- Where: `state.ts:458`; notice toast.
- When: Another tab holds an older version of the word database open.
- Job: Says why saved words are missing and how to get them back.
- Limits: Notice toast.
- Known problems: none.

#### `update.notice`
- Text: `A new version of hilight is ready.` with the button `Reload to update`
- Where: `src/app/service-worker.ts:25-26`; action toast.
- When: A new version has been downloaded in the background.
- Job: Offers to switch to the new version now; nothing reloads until the button is used.
- Limits: Action toast, no timer. Button matched by a test.
- Known problems: none.

#### `reference.*` (reference pane)
- `reference.label`: `Reference` (screen readers only; pane name), `ReferencePane.tsx:64`.
- `reference.no-file`: `No file open`, `ReferencePane.tsx:68`; top left of the pane.
- `reference.open`: `Open`; tooltip `Open reference file`, `ReferencePane.tsx:69-70`. Opens a file chooser for an epub or PDF.
- `reference.close`: tooltip and screen-reader name `Close reference` (cross), `ReferencePane.tsx:75-76`.
- `reference.drop`: `Drop an EPUB or PDF here` new line `or click Open above`, `ReferencePane.tsx:118-120`; the empty pane is itself a button that opens the chooser.
- `reference.previous` / `reference.next`: `← Previous chapter` / `Next chapter →`, `ReferencePane.tsx:153`, `159`; above and below a reference epub's text.
- `reference.resize`: `Resize the reference pane` (screen readers only; the bar between the panes), `ReferencePane.tsx:198`.
- `reference.pdf-title`: the PDF's file name, as the frame's title (data).
- `error.reference-failed`: `Failed to load reference file.`, `ReferencePane.tsx:43`; error toast.
- `error.reference-type`: `Reference pane supports EPUB and PDF files only.`, `ReferencePane.tsx:46`; error toast.
- When: Reference pane open, desktop only.
- Job: Lets a reader read a second document (often a translation) beside the book. The errors say a file was not opened and which kinds work.
- Known problems: `reference.previous` and `reference.next` always say "chapter" and step through files. `error.reference-failed` uses "Failed to"; other errors use "Could not". `EPUB` in capitals here, `epub` elsewhere. "click" in `reference.drop`.

### 2.19 Text for screen readers only

Listed here together; also referred to above.

| ID | Text | Where | When read |
|---|---|---|---|
| `sr.count-unknown` / `-learning` / `-known` | ` unknown`, ` learning`, ` known` after each count | `BottomBar.tsx:20,24,28` | When the bottom bar is read |
| `sr.analyser-start` | `Downloading the {Language} word data` | `BottomBar.tsx:77`; live region | When a download starts. Matched by a test |
| `sr.analyser-ready` | `{Language} word data ready` | `BottomBar.tsx:78`; live region | When it finishes. A failure is said by `notice.analyser-failed` |
| `sr.lookup-done` | `Definition loaded.` / `Lookup finished without a definition.` | `DefinitionPopup.tsx:377`; live region | When a lookup ends |
| `sr.review-focus` | `{word}, {status}` | `ReviewBar.tsx:113`; live region | Each time the review ring moves, e.g. `casa, learning` |
| `sr.names-start` | `Looking through the book for names` | `CorrectionSettings.tsx:111`; live region | Name search starts. Matched by a test |
| `sr.names-found` | `Found {n} likely name` / `Found {n} likely names` / `No likely names found` | `CorrectionSettings.tsx:117` | Search ends |
| `sr.names-stopped` | `The search for names stopped` | `CorrectionSettings.tsx:122` | Search failed |
| `sr.text-size` | `Text size {n}` | `SettingsModal.tsx:163` | Value changes |
| `sr.*` labels | `Book language`, `Close`, `Close definition`, `Close table of contents`, `Close vocabulary`, `Close reference`, `Dismiss`, `Exit review`, `Status`, `Order`, `Search words`, `Review controls`, `Back to the Fix list`, `Cut between {a} and {b}`, `Entries under {entry}`, `Mark the {key} group as learning/known`, `Status of {word}: {status}. Change`, `Remove: {item}`, `Name: {name}`, `Not a name: {name}`, `Smaller text`, `Larger text`, `Backup or word list to import`, `Resize the reference pane`, `Reference`, `Definition of {word}` | see the entries above | When the control is reached |

Toolbar and focus-bar buttons have screen-reader names equal to their visible labels.

### 2.20 Sample texts

#### `sample.example-line`
See `start.example` and `start.example-caption`.

#### `sample.font.*` (font preview)
- Where: `src/app/state.ts:37-59`; shown in Settings under Text size, set in the book's typeface at the chosen size and spacing.
- When: Settings open; the sentence of the current language. A language without an entry falls back to English.
- Job: Each is a short, neutral sentence in that language, used to preview type. All are versions of "The quick brown fox jumps over the lazy dog". It has no meaning for the reader beyond showing the letters. Any rewrite should have native review.
- Limits: One sentence; two lines at 375 px at size 18. Arabic is set right to left. The English sentence is matched by a test.

| ID | Language | Text |
|---|---|---|
| `sample.font.en` | English | `The quick brown fox jumps over the lazy dog.` |
| `sample.font.es` | Spanish | `El veloz zorro marrón salta sobre el perro perezoso.` |
| `sample.font.fr` | French | `Le renard brun rapide saute par-dessus le chien paresseux.` |
| `sample.font.de` | German | `Der schnelle braune Fuchs springt über den faulen Hund.` |
| `sample.font.it` | Italian | `La rapida volpe marrone salta sopra il cane pigro.` |
| `sample.font.pt` | Portuguese | `A rápida raposa marrom salta sobre o cão preguiçoso.` |
| `sample.font.ko` | Korean | `빠른 갈색 여우가 게으른 개를 뛰어넘습니다.` |
| `sample.font.ja` | Japanese | `素早い茶色の狐がのろまな犬を飛び越える。` |
| `sample.font.zh` | Chinese | `敏捷的棕色狐狸跳过了懒惰的狗。` |
| `sample.font.ar` | Arabic | `الثعلب البني السريع يقفز فوق الكلب الكسول.` |
| `sample.font.ru` | Russian | `Быстрая коричневая лиса перепрыгивает через ленивую собаку.` |
| `sample.font.hi` | Hindi | `तेज़ भूरी लोमड़ी आलसी कुत्ते के ऊपर से कूदती है।` |
| `sample.font.th` | Thai | `สุนัขจิ้งจอกสีน้ำตาลกระโดดข้ามสุนัขขี้เกียจ` |
| `sample.font.vi` | Vietnamese | `Con cáo nâu nhanh nhẹn nhảy qua con chó lười.` |
| `sample.font.tr` | Turkish | `Hızlı kahverengi tilki tembel köpeğin üzerinden atlar.` |
| `sample.font.pl` | Polish | `Szybki brązowy lis przeskakuje nad leniwym psem.` |
| `sample.font.nl` | Dutch | `De snelle bruine vos springt over de luie hond.` |
| `sample.font.sv` | Swedish | `Den snabba bruna räven hoppar över den lata hunden.` |
| `sample.font.nb` | Norwegian | `Den raske brune reven hopper over den late hunden.` |
| `sample.font.da` | Danish | `Den hurtige brune ræv springer over den dovne hund.` |
| `sample.font.fi` | Finnish | `Nopea ruskea kettu hyppää laiskan koiran yli.` |

#### `language.names`
- Text, in this order: `English`, `Spanish`, `French`, `German`, `Italian`, `Portuguese`, `Korean`, `Japanese`, `Chinese`, `Arabic`, `Russian`, `Hindi`, `Thai`, `Vietnamese`, `Turkish`, `Polish`, `Dutch`, `Swedish`, `Norwegian`, `Danish`, `Finnish`
- Where: `src/app/state.ts:12-34`; the language drop-downs (More menu, Settings) and every `{Language}` placeholder.
- Job: Names each language in English. The order is not alphabetical.
- Limits: Used inside sentences ("for Japanese", "a Korean book").
- Known problems: none.

### 2.21 Page title, description and install name

#### `meta.title`
- Text: `hilight: epub vocabulary builder`
- Where: `index.html:6`; browser tab and bookmarks.
- Job: Names the page in the tab and in search results.
- Known problems: see `start.tagline`.

#### `meta.install-name`
- Text: `hilight` (manifest `name` and `short_name`, `public/manifest.webmanifest:2-3`; `apple-mobile-web-app-title`, `index.html:25`)
- Job: The name under the icon when installed on a phone or desktop.
- Limits: Short name must fit under a home-screen icon (about 12 characters).
- Known problems: none.

#### `meta.description`
- Text: `Open an epub, highlight unknown words, build your vocabulary per language.`
- Where: `public/manifest.webmanifest:4`.
- Job: Describes the app in install prompts and app stores that read the manifest.
- Known problems: "highlight unknown words" describes the marks differently from the start screen, where unknown words are "Underlined" and learning words "Tinted".

#### `meta.noscript`
- Text: `hilight requires JavaScript to run.`
- Where: `index.html:33`.
- When: JavaScript is off.
- Job: Explains the blank page.
- Known problems: none.

#### `file.backup-name`
- Text: `HiLight words, {device}, {D Mon YYYY}, {HH.MM}.json`
- Example: `HiLight words, iPhone, 9 Dec 2026, 20.15.json`
- Where: `describe-backup.ts` (`backupFileName`).
- When: Back up.
- Job: Name of the downloaded file, so the reader can find it and tell backups apart by device, day and time (two backups of one day must not share a name, R22).
- Known problems: none.

## Appendix A. Longer texts

### A.1 Help, as read at 11:34 (`src/app/components/HelpModal.tsx`)

Job of the whole dialog: a reference a reader opens when unsure what a control does or how to use the app on touch or keyboard. It is read in pieces, not front to back.

Heading `How to use` (`help.how`). Term and description pairs:
- `help.how.tap`: `Tap a word` / `Cycle: unknown → learning → known` (line 19-20). Job: says what a tap does to a word.
- `help.how.long-press`: `Long-press` / `Show the dictionary definition` (21-22).
- `help.how.right-click`: `Right-click` / `Show dictionary definition (desktop)` (23-24).
- `help.how.scroll`: `Scroll` / `Read through the chapter` (25-26).
- `help.how.fix`: `Fix this word` / `At the bottom of a definition: join words, split a word, change its dictionary form, or mark it as a name. For Chinese books, Settings can find the book's names for you.` (27-30). Job: says what the fix controls do and that name search exists.
- `help.how.name`: `This is a name` / `Under Fix this word: the word is not highlighted, not counted as unknown and listed apart in the vocabulary panel` (32-33). Job: says what marking a name changes.

Heading `Toolbar` (`help.toolbar`):
- `help.toolbar.contents`: `Contents` / `Jump to a chapter` (37-38).
- `help.toolbar.mark-known`: `Mark known` / `Mark every unknown word in the chapter on screen as known` (39-40).
- `help.toolbar.review`: `Review` / `Walk through the highlighted words of the chapter on screen one by one` (41-42).
- `help.toolbar.vocab`: `Vocab` / `Browse and manage the words you have saved. Back up saves them with your corrections and settings to a file, Import restores it` (43-44).
- `help.toolbar.more`: `More` / `The book's language, Help, Reference, Focus, Settings, Open book and Close book` (45-46).
- `help.toolbar.settings`: `Settings` / `Under More: appearance (colour scheme, text size, vertical text), the book's language, word analysis, word corrections, dictionary` (47-48).
- `help.toolbar.menu`: `Menu` / `In focus mode, show the toolbar again` (49-50).

`help.note` (52): `Once opened, the app works without a network. Looking up a new word needs one.` Job: tells the reader what works offline.

Heading `Review` (`help.review`):
- `help.review.intro` (56-58): `Review mode outlines one highlighted word at a time so you can grade it. Words you already know are skipped. Press Review to start, or Tab on a keyboard.`
- `help.review.touch` (61-62): `Touch` / `Use the buttons at the bottom: Prev and Next to move, ? ~ ✓ to grade, Definition to look the word up, Exit to leave`
- `help.review.keys` (63-64): `Keys` / `Arrows or Tab to move, 1 2 3 to grade, d for the definition, Esc to leave`

Heading `Keyboard shortcuts` (`help.shortcuts`), hidden on touch screens without a hovering pointer: see A.3.

Heading `Credits` (`help.credits`), lines 88-95:
- `help.credits.wiktionary`: `Definitions: Wiktionary (CC BY-SA)`
- `help.credits.ja`: `Japanese word analysis: IPADIC dictionary (Nara Institute of Science and Technology, IPADIC licence), via lindera (MIT licence)`
- `help.credits.zh`: `Chinese word analysis: CC-CEDICT dictionary (MDBG, CC BY-SA 4.0), via lindera (MIT licence)`
- Built as `{Language} word analysis: {credit}` from `src/text/analysers/index.ts:51,66,81`. Job: licence attribution. The names and licences must stay exact.

### A.2 Word-data question

Given in full in `question.title`, `question.body`, `question.detail`, `question.download`, `question.not-now`.

### A.3 Keyboard shortcuts table (`src/app/shortcuts.ts:61-178`)

| ID | Section | Key label | Description |
|---|---|---|---|
| `shortcut.arrows` | Reading | `← →` | `Previous / next page` |
| `shortcut.space` | Reading | `Space` | `Next page (Shift+Space: previous)` |
| `shortcut.tab` | Reading | `Tab / Enter` | `Enter review mode (Shift+Tab goes to the buttons)` |
| `shortcut.review-n` | Review Mode | `n / N` | `Next / previous word` |
| `shortcut.review-arrows` | Review Mode | `← → ↑ ↓ / Tab` | `Previous, next, above, below / next (Shift+Tab: previous)` |
| `shortcut.grade` | Review Mode | `1 / 2 / 3` | `Unknown / learning / known` |
| `shortcut.define` | Review Mode | `d / Enter` | `Show definition` |
| `shortcut.repeat` | Review Mode | `Space` | `Apply last grade + next` |
| `shortcut.filter` | Review Mode | `a` | `Toggle all / not yet known` |
| `shortcut.esc-review` | Review Mode | `Esc` | `Exit review mode` |
| `shortcut.t` | General | `T` | `Table of contents` |
| `shortcut.k` | General | `K` | `Mark {noun} as known` (`Mark chapter as known`) |
| `shortcut.v` | General | `V` | `Vocabulary panel` |
| `shortcut.f` | General | `F` | `Focus mode` |
| `shortcut.r` | General | `R` | `Reference pane` |
| `shortcut.w` | General | `W` | `Close book` |
| `shortcut.question` | General | `?` | `This help` |
| `shortcut.esc` | General | `Esc` | `Close panels and dialogs` |

Job of the table: a lookup for keyboard users. Known problems: `shortcut.filter` (`Toggle all / not yet known`) names a review filter that no other text in the app mentions, and gives no visible sign when it changes. `shortcut.repeat` uses `+` for "and". Section heading `Review Mode` is in title case; the others are one word.

## Appendix B. Not included and why

- `README.md`, `docs/design.md`, `docs/real-book-test-report.md`, `docs/test-round-3.md`, `e2e/README.md`: documentation for developers, not seen by readers.
- Code comments and doc comments: not seen by readers.
- Console messages (`console.error`, `console.warn`, for example `[hilight] could not open epub:`): seen only in developer tools.
- Thrown `Error` messages that are never shown (for example `No analyser for language "{code}"` in `src/text/analysers/index.ts`): caught and replaced by the shown messages listed above.
- Book content: titles, authors, contents entries, chapter text, example sentences. They come from the file.
- Dictionary content: definitions, form-of lines ("plural of casa"), readings and the part-of-speech labels in italics (`Noun`, `Verb`, and so on) come from Wiktionary, CC-CEDICT or the reader's custom dictionary. The list of headings in `src/dictionary/wiktionary-page.ts:12-31` and the language names in `src/dictionary/wiktionary.ts:8-28` are used to read Wiktionary's pages, not shown as such.
- Theme swatch text `Aa` (`ThemeChoice.tsx:73`): hidden from screen readers, a picture of type.
- Storage keys (`hilight-theme` and others) and the backup file's field names: not shown.
- Test report and screenshot index: tooling.
- The browser's own texts (file chooser, PDF viewer, permission prompts): not the app's.

## Count and how completeness was checked

The inventory defines 283 ids (counted with a script over the headings, table rows and list items of sections 2 and Appendix A). Many ids hold more than one piece of text: a visible label, its tooltip, its screen-reader name, or several variants. Counted one by one, that is roughly 400 pieces of text (an estimate, not a count). The row `sr.*` labels in 2.19 gathers 26 screen-reader names that are also listed under their controls.

Ids by group: start screen 10; opening a book 17; toolbar 6; More menu 7; focus bar 4; chapter banners 2; bottom bar 6; Mark known 1; definition popup 16; fix controls 10; correction undo messages 8; contents panel 6; vocabulary panel 50; review mode 8; settings 34; Help 2 in 2.16 plus 20 in Appendix A.1; keyboard shortcuts 18; other toasts and the reference pane 21; screen readers only 9; sample texts 23 (example line, 21 font sentences, language names); page title and install name 5.

How it was checked:
1. Every `.tsx` file in `src/app/components/` and `src/app/` and every `.ts` file named in the brief was read in full, top to bottom.
2. `grep -rnE "showNotice\(|showError\(|showUndo\(|actionToast\.value =|placeholder=|aria-label=|title=|aria-describedby|document\.title|alert\(|confirm\(|prompt\("` over `src/` listed 26 files; each was read.
3. `grep` for capitalised string literals in `src/dictionary`, `src/vocab`, `src/epub`, `src/text`, `src/reader` found the chapter banners, `Untitled`, the analyser texts and Wiktionary parsing lists (the last not shown, see Appendix B).
4. The stylesheet was searched for `content:` text (none), `text-transform` (two rules, noted) and the rules that hide or cut text.
5. Every string visible in the screenshots was matched to an entry: phone 01, 02, 04, 06, 07, 08, 09, 10, 12, 13, 16-1, 16-2, 17-1, 17-2, 18, 19, 22, 23, 24, 35, 39 and desktop 02, 17-2, 30, 33 were viewed; the rest share their strings.
6. `tests/` and `e2e/` were searched for matched text, which also served as a cross-check for strings (every matched UI string is in the list).

Unsure whether to include:
- `Untitled` (included) and other fallbacks the epub reader may produce for contents entries; none found besides `Untitled`.
- The Wiktionary part-of-speech labels (`Noun`, `Verb`): shown in the app's popup and vocabulary detail but written by Wiktionary (left out).
- The `title` attribute that repeats the book title, and the PDF frame title (data; noted, not counted).
- The review filter toggled by `a`: its only text is the shortcut description; no trigger was found that shows anything else when it changes.
- Strings with no observed trigger in normal use: `restore.version` (needs a backup with a different format number), `storage.blocked` (needs an old tab), `error.converted`, `error.undo-failed`, `error.generic`, `sr.names-stopped`.

## Addendum, 2026-11-26: text added after the rewrite

Everything here is placeholder text written by developers. None of it has been through the writer.

### Definition popup

| Id | Text | Job |
|---|---|---|
| popup.status-group | Word status | Screen-reader name of the row of status buttons in the popup. |
| popup.handle | Expand definition | Screen-reader name of the handle on the phone sheet; pressing it switches between the short and the tall sheet. |
| popup.lastSeen.heading | Last looked up | Small heading above the sentence in which the reader last opened this word's definition. Below it: the book's title and the date. |
| translate.button | Translate sentence | Button in the popup; translates the sentence the word is in. |
| translate.busy | Translating... | Shown while the translation runs. |
| translate.preparing | Getting {A} to {B} ready: {n}% | Shown while the browser downloads what it needs for this pair of languages. |
| translate.unavailable | This browser cannot translate {A} here. | Shown when the browser has no translator for the language; the two links below follow it. |
| translate.link | Open the sentence in Google Translate | Link after the message above. |
| translate.share | Send it to an app on this phone | Second link, on phones that can share text. |

### Settings

| Id | Text | Job |
|---|---|---|
| settings.toolbarBottom.label | Toolbar at the bottom | Switch, phones only. |
| settings.toolbarBottom.hint | On a phone, puts Contents, Mark known, Review, Vocab and More within thumb reach. | Its hint. |
| settings.lastSeen.label | Show last lookup | Switch for the "Last looked up" part of the popup. |
| settings.lastSeen.hint | In a definition: the sentence where you last looked the word up, from any book. | Its hint. |

### Word levels (Settings, and the places that name a level)

| Id | Text | Job |
|---|---|---|
| levels.heading | Word levels | Section heading. |
| levels.intro | How each level is marked in the book, and what it is called. Tap a word to move it to the next level. | Explains the section. |
| levels.nameLabel | Level name | Screen-reader name of each name field. |
| levels.styleGroup | Style of {name} | Screen-reader name of the style choice. |
| levels.style.* | Underline / Highlight / Text / No mark | The styles; "No mark" exists for known only. |
| levels.colourGroup | Colour of {name} | Screen-reader name of the colour choice. |
| levels.colour.* | Violet, Blue, Teal, Green, Amber, Orange, Red, Grey | Names of the suggested colours. |
| levels.customSwatch | Your colour {hex} | Screen-reader name of a colour the reader picked. |
| levels.otherColour | Other colour… | Opens the browser's colour picker. |
| levels.contrastWarning | This colour is hard to read as text on this page ({ratio} to 1; text needs 4.5 to 1). | Under the colours, when a picked colour is used as text colour and is too faint. |
| levels.moveUp / moveDown / remove | Move up / Move down / Remove | Buttons on each level; for screen readers "Move {name} up" and so on. |
| levels.add | Add a level | Button. |
| levels.reset | Reset to default | Button; for screen readers "Reset word levels to default". |
| levels.max | You can have up to 4 levels between Unknown and Known. | Shown at the limit. |
| levels.removeQuestion | {n} words in {m} languages are at “{name}”. Move them to: | Asked in place when a level that has words is removed; singular forms exist. |
| levels.removeTarget | Move the words to | Screen-reader name of the list of levels in that question. |
| levels.removeConfirm | Remove level | Confirms; "Cancel" beside it. |
| levels.removedToast | Removed “{name}” and moved {n} words | Message with Undo. |
| levels.newName | Learning {n} | Name given to a level the reader adds. |
| counts.renamedTitle | Words marked “{name}” in this {noun} (counting every time a word appears) | Tooltip of a count for a renamed or added level. |
| filters.renamedTitle | Words marked “{name}” | Tooltip of a vocabulary filter, same case. |
| markKnown.keptMany | {n} kept at your levels | Part of the Mark known message when there are several levels. |
| upload.captionPattern | {Underlined, Tinted, Coloured, Plain}: {name} | Caption under the example sentence on the start screen when the levels are not the default. |

With the default levels, the sentences that name a level read as they did after the rewrite. With other levels the app builds them from the reader's names: "Change its status: a → b → c", "Step through the {names} words", "{Names} to grade", "Mark as {name}", "All {name}", "Marked {n} words as {name}".

### Practice (vocabulary panel, the practice dialog, Settings)

| Text | Job |
|---|---|
| Practice | Button at the foot of the vocabulary panel; title of the dialog; section title in Settings. |
| Practise your saved words with cards | Tooltip of that button. |
| Levels to practise | Screen-reader name of the level picker on the start screen. |
| No saved words in {Language} yet. | Start screen when nothing is saved. |
| Nothing due. / {n} due. This session: {k} cards. | Start screen: how many words are due and how many this session takes. |
| Start | Starts a session. |
| {i} of {n} | Position in the session. |
| Show answer | Turns the card; its key is Space. |
| Did not know / Knew it | The two answers; keys 1 and 2. |
| Looking up… | While the definition loads. |
| No definition was found. | The dictionary has no entry. |
| Could not reach the dictionary. | Offline or too slow. |
| Skip / Try again | On a card whose definition could not be shown. |
| ___ (read as "hidden word") | Stands for the word on a card that asks for it. |
| Session done. {n} words, {k} known, {m} missed. | End screen. |
| Close / Practise again | End screen buttons. |
| Direction: Word first / Meaning first / Mixed | Setting. |
| Sentence on cards; hint: A sentence from the open book, or where you last looked the word up. | Setting. |
| Cards per session | Setting: 10, 20, 30 or 50. |
| Answers change levels; hint: Knowing a word in the last box marks it known. | Setting. |
| Let Practice move words between levels; hint: Up after right answers, down after misses. | Settings, Study, Practice (10 Dec, on by default): a right answer that reaches the next level's starting step moves the word up, three on-time passes of Produce make it Known, a miss below its level's starting step moves it one level down. A drawing of "Aa" in each practised level and Known, with two-way arrows, sits under it while ticked. |
| {n} words moved up a level, {m} moved down. / One word moved up a level. / … moved down a level. | Practice end screen, when the setting moved words. |
| moved up a level / moved down a level | Beside a moved word on the end screen, over a joined row of its old and new level (the new one chosen; the old one puts it back). |

### Toolbar, bottom bar, start screen and review after the functions were moved

| Text | Job |
|---|---|
| Text | Toolbar button that opens the sheet with text size, colour scheme and line spacing. The button shows the letters "Aa". |
| Text size, colour scheme and line spacing | Its tooltip. |
| Vocabulary / Practice | Two links on the start screen; they open the vocabulary panel and practice without a book. |
| {n} words changed since your last backup. | Reminder message, shown after 200 changes. |
| Back up | Its button; starts the backup download. |
| All words | Switch in the review bar: review also stops on known words. |
| Also stop on {known} words (A) | Its tooltip. |
| Scan this book for character and place names | Tooltip of "Find names in this book" in the vocabulary panel, when the search can run. |
| Check {n} likely names | Button in the panel after the search found names; opens Settings at Word corrections. |
| Confirm or dismiss each name in Settings → Word corrections | Its tooltip. |
| Practice settings | Link on the practice start screen. |
| Unknown words are not saved in your vocabulary list. Open a book to browse its unknown words. | Empty message in the panel with the Unknown filter and no book open. |
| Tab review · R reference · ? help | Key hints in the bottom bar; K was removed. Review could be named by Enter first, since Safari sends Tab to the address bar. |
| On a phone, puts Contents, Text, Review, Vocab and More within thumb reach. | Hint of "Toolbar at the bottom"; "Mark known" became "Text". |
| This book | Heading in Settings above the book's language, while a book is open. |
| Text: Change the text size, colour scheme and line spacing | New Help entry for the toolbar. The entry for Mark known in the toolbar was removed, and the More entry no longer mentions the book language. |

### Sentence translation on the device (popup)

| Text | Job |
|---|---|
| To translate {Language} into {Language} on this device, a one-time download is needed. | Question shown the first time a sentence is translated for a pair of languages, where the browser has no translator of its own. |
| Download size: {N} MB (stays on your device and works offline afterwards). It uses about {M} MB of memory while translating. | Second line of that question. |
| Download and translate / No thanks | Its two buttons. |

Missing and still to be written when built: a control in Settings for removing the downloaded translation data, and a message for when the download cannot be reached.

### Keys in the definition popup

| Text | Job |
|---|---|
| The next word is further down. Press again to go there. | Shown in the popup when N or the forward arrow would scroll the page; "left" in vertical text. |
| The previous word is further up. Press again to go there. | The same for P or the back arrow; "right" in vertical text. |
| No next word in this chapter. / No previous word in this chapter. | At the chapter's end or start; "section" where the app says section. |
| 1–3 mark · N next · P previous | Key hint in the popup, shown only where there is a keyboard; the digits follow the number of levels. |
| Definition | New section heading in Help's shortcut table. |
| Mark word as unknown / learning / known and close | Help row for the digits. |
| Definition of the next / previous word | Help row for the arrows, N and P. |
| Mark word, then the next word | Help row for Shift with a digit. |
| Close the definition | Help row for Escape. |

### Waiting and loading (sprint 23)

| Text | Job |
|---|---|
| Unpacking the book… | Step shown while a book file is opened; also in the frame the page shows before the app has started. |
| Reading the chapter… | Step while the chapter to show is read. |
| Marking words… | Label by the progress line while a long chapter's words are marked. |
| Marking words Known… | Message when Mark known takes more than a moment. |
| The dictionary is slow to answer. | Line in the popup after five seconds without an answer. |
| Keep waiting / Stop | The two buttons under it. |
| You are offline. Reading and marking still work, and so do definitions you have looked up before and practice with those words. | Notice shown once each time the connection is lost. |
| Looking up… / Loading definition… / Loading… | Now read only by screen readers, behind the grey placeholder lines. |
| Look up words ahead: Off / On Wi-Fi / Always | Setting under Dictionary. |
| Looks up a few unknown words on the page before you ask, so their definitions open at once. Not with data saver on. | Its hint. |
| This browser tells only how fast the connection is, so On Wi-Fi means on a fast connection. | Added to the hint where that is the case. |
| This browser does not tell how it is connected, so On Wi-Fi works as Always. | Added to the hint where that is the case. |

### Phrases (several words selected at once)

| Text | Job |
|---|---|
| Phrase: {the words} | Screen-reader name of the sheet. |
| Expand phrase / Close phrase | The sheet's handle and close button. |
| A phrase can have up to 12 words. | Shown when a selection reaches the limit. |
| A phrase stays within one paragraph. | Shown when a selection reaches the paragraph's end. |
| Open the phrase in Google Translate | Link when nothing on the device can translate. |
| {n} more words / 1 more word | Shows the word lines after the first eight. |
| No definition was found. / Could not look this word up | On a word's line in the sheet. |
| ← Back to the phrase | At the top of a word's definition opened from the sheet. |
| Slide along the line from a word: Select several words (up to 12, in one paragraph) to translate them as a phrase. With a mouse, drag across the words. | Help entry. |
| Shift+← →: Add the next or previous word, to make a phrase you can translate or save | Row in the shortcut table. |
| Z: Undo the last change, when an Undo button is shown | Row in the shortcut table (General). Z, or Ctrl+Z, presses the Undo on screen (R23 daniel-5). |

Labels that do not fit at sizes between phone and desktop: the chapter name beside the position is cut to one letter at 768 px with the reference pane open; "Mark unknown words in this chapter as known" takes two lines in the vocabulary panel.

### Saved phrases (sprint B)

Placeholders from the build; none of this wording is final.

| Text | Job |
|---|---|
| Phrase status | Screen-reader name of the status control in the phrase sheet. |
| Phrase saved as {status name} / Phrase forgotten | Line in the sheet after a status is chosen, and the undo message. |
| Undo | Button on that line. |
| Words / Phrases | The switch at the top of the vocabulary panel. Its screen-reader name is "Show". |
| Search phrases… | Placeholder of the search field under Phrases. |
| Showing {n} phrases / Showing 1 phrase | Summary line at the bottom of the list. |
| Open this phrase | Tooltip on a phrase row. |
| No phrases saved yet. Select several words in the book and choose a status for the phrase. | Empty list. |
| No phrases matching "{text}" in this filter. / No phrases match the current filters. | Empty list after a search or filter. |
| A phrase is saved only once you give it a level, so no phrase is Unknown. | Empty list under the Unknown filter. |
| {n} phrases / 1 phrase | Part of the restore notice, as in "Restored 2 words in 1 language, 1 phrase and …". |
| Could not save your phrases—download a backup in Vocabulary before closing this tab. | Message when the browser refuses to store a phrase. |

### Word by word (the one mode that replaced review)

Placeholders from the build; none of this wording is final. The mode's name, "Word by word", is itself a placeholder; the toolbar button is still called Review.

| Text | Job |
|---|---|
| ‹ Previous / Next › | Buttons in the definition. Tooltips "Previous word (P)", "Next word (N)". |
| All words | Toggle in the definition. Tooltip "Also stop on known words (A)". |
| Word by word | Screen-reader name of that row of buttons; heading in Help, the shortcut table and Settings. |
| End of this chapter. Press again to go on to the next chapter. / Start of this chapter. Press again to go back to the previous chapter. | Shown in the definition at a chapter's edge ("section" where the app already says section). |
| No next word in this book. / No previous word in this book. | At the book's ends. |
| Moved to the next chapter / Moved to the previous chapter | Notice after crossing, when the chapter has no name. |
| 1–3 mark (with Shift: and next) · Space same again · N next · P previous · I name · S sentence | Key line in the definition on desktop. |
| Ignore this word as a person or place name (I), then go to the next word | Tooltip of "This is a name". |
| Tab word by word · R reference · ? help | Bottom bar hint. |
| Go through the {unknown or learning} words one by one, with their definitions (Tab) | Tooltip of the Review button. |
| Go through the words one by one, with their definitions (Shift+Tab: move to toolbar) | Tab / Enter row in the shortcut table. |
| Mark word as … / Mark word, then go to the next word / Mark with the same level as last time, then go to the next word / Next / previous word / Word on the line below / above / Select the whole sentence / This is a name (then the next word) / Stop on every word, or skip known words / Stop going word by word | Rows in the shortcut table. |
| Help: section "Word by word" (a paragraph, a Touch line, a Keys line); "Press and hold" now ends "…, and go on word by word from there"; the Review entry reads "Go word by word from the first … word on screen" | Help. |
| Stop on every word. Hint: When off, known words are skipped. Also "All words" in a definition, or the A key. | Settings switch. |
| Go to the next word after marking. Hint: When off, the definition stays on the word you marked; Shift with a number marks and goes on. | Settings switch. |

### Start screen: where the app comes from (2026-11-30)

Placeholder built from the owner's own description; the owner wants this to be friendly and open. For the writer.

| Text | Job |
|---|---|
| HiLight is my own little take on Vocab Tracker, a free browser extension that is itself inspired by LingQ. It adds a few features I find helpful and looks a little different. It only reads epub books; Vocab Tracker works on almost any website. | Paragraph on the start screen, under the Project Gutenberg line. "Vocab Tracker" links to its Chrome Web Store page, "LingQ" to lingq.com. |

### Phrases in the book and in practice; translation data; backup (2026-11-30)

Placeholders from the build; none of this wording is final.

| Text | Job |
|---|---|
| Only "{word}" → | At the top of the phrase sheet opened by a long press on a word inside a saved phrase; opens the word's own definition. |
| Saved phrases: After words / Mixed / Off | Settings, Practice. |
| No translation was saved with this phrase. | Back of a phrase's practice card. |
| hidden phrase | Screen-reader name of the gap in a phrase card's sentence. |
| Translation data | Section in Settings. |
| On this device: about {n} MB. It lets sentences be translated without a connection. / Nothing is stored on this device. | Under that heading ("under 1 MB" for small amounts). |
| Remove translation data | Button. Confirmation: "Remove about {n} MB of translation data? Translating a sentence on this device needs a new download afterwards." with Remove / Cancel. |
| This device is offline. Connect to the internet and try again. | Translation download failed: offline. Shown with "Try again" and the Google Translate link. |
| Could not reach the server that holds the translation files. Check your connection and try again. | The same: host unreachable. |
| The server that holds the translation files could not send them. Try again later. | The same: server error. |
| The download stopped before it finished. Try again. | The same: interrupted. |
| The downloaded files were incomplete or damaged, so HiLight did not keep them. Try again in a few minutes. | The same: wrong size or checksum. |
| {n} lookups / {n} practice records | Parts of the restore notice. |

Removed: "Underline unknown words" in the More menu (the setting stays in Settings); the hand-written "Keys" line in Help's "Word by word" section (the shortcut table has them).

### One status for all forms of a word (sprint F1)

Placeholders from the build; none of this wording is final.

| Text | Job |
|---|---|
| Status of {word}, shared by its forms | Under the level buttons in the definition, when the level belongs to another word than the one printed ("mostrar", shown on "mostraba"). |
| Status follows | Label of a row of buttons, one per dictionary form, when the entry gives more than one ("era": era, ser). Also the group's screen-reader name. |
| Forms of "{word}" had different levels; it now has the one further along / Forms of {n} words had different levels; each now has the one further along | Message with Undo, when saved forms of one word had different levels. |
| Imported {n} words | Unchanged text; now counts a word once, by dictionary form. |

### The rebuilt popup, and the edge-case fixes (2026-11-30)

Placeholders from the build; none of this wording is final.

| Text | Job |
|---|---|
| Whole sentence | Row in the popup's "⋯" menu (key S). Replaces "Translate sentence", which is removed. |
| On / Off | Written on the "All words" row of that menu. |
| More | Name of the "⋯" button in the popup (the toolbar's label, reused). |
| Back | Name of the back control while "Fix this word" was open (now `Back to the Fix list`). |
| Phrase saved as {level name as the reader wrote it} | Was "Phrase saved as learning". |
| Back to the phrase | Was "← Back to the phrase"; now with an icon. |
| This book has no text to read. | Message when a book with no text is chosen or dropped. |
| Only one book opens at a time. Opened the first. | Notice when several files are chosen or dropped. |
| Close open panels and dialogs; leave focus mode | Help's line for Esc. |

Removed: "Translate sentence"; the line of keys in the popup; the "All words" button's tooltip "Also stop on known words (A)". "Split" and "Dictionary form" are no longer in upper case.

### Word forms (Settings), sprint F2

Placeholders from the build; none of this wording is final.

| Text | Job |
|---|---|
| Word forms | Section heading in Settings. |
| Lets every form of a word show the word's status without a lookup. Downloaded when you open a book in the language. | Hint under the heading. |
| {Language} word forms | Label of each language's switch. |
| Downloading ({n} MB). / On this device: {n} MB. / Not on this device ({n} MB). / Not on this device: the download failed. Tried again when you open a {Language} book. / (added) Could not be read; tried again when you open a book. | State line per language. |
| Remove | Button per language. Confirmation: "Remove {n} MB of {Language} word forms? Turns them off." with Remove / Cancel. |
| Sources and licences | Fold under the list; one line per source "{credit} Licence: {licence}. Changes: {changes}" and a "Full notice" link. |
| {word} now has a status of its own | Undo message in the popup after choosing the word itself under "Status follows". |

### Settings, Data and the pages behind it, 25 Dec 2026

| Text | Job |
|---|---|
| Backup: Back up now, Move to another device, Restore from backup, Backup options / Storage and privacy: Storage, Privacy / Undo or delete: Undo recent changes, Reset or delete | The three groups of the first page and their rows. |
| You have not backed up yet. Your {n} words are saved only on this {phone}. / Your last backup was on {day}. You have changed {n} words since then. Those changes are only on this {phone}. | The state of the backup, over Back up now. |
| Send your words, notes and books to it | Under Move to another device; "notes" only when there are some and backups include them. |
| Removed. You can download it again. / Removed. HiLight downloads it again when you need it. | In the row of a download just removed, which stays in its place. |
| Set {n} words in {where} back to Unknown? / Keep my words / Set {n} words to Unknown | The question before a reset. |
| Delete everything in HiLight on this {phone}? / Back up first / Keep everything / Delete everything | The question before everything is deleted. |

### Dictionary for looking up words offline (Settings, Data, Storage), 17 Dec 2026

| Text | Job |
|---|---|
| {Language} dictionary | Name of the row for the language being read, and for any language whose dictionary is on the device. |
| For looking up words without the internet | What it is for, under its name. |
| Downloading: {n}% | Note while it downloads. |
| This device is offline. Connect to the internet and press Download again. / There is not enough room on this device. Remove other downloads and press Download again. / Could not download the {Language} dictionary. Press Download to try again. | Note after a download that stopped, with what to do next. |

### A saved expression in another shape; menu fixes (2026-11-30)

Placeholders from the build; none of this wording is final.

| Text | Job |
|---|---|
| Like your phrase: {phrase} | State line in a word's popup, and in the phrase sheet when the matched words are selected. The phrase is a link to the saved phrase. |
| Same expression / Not the same | The two answers in that line. |
| Kept as the same expression / Not suggested here again | Undo messages after each. |
| Set aside / Bring back | Button beside each word's line in the phrase sheet (a trial). |
| Also as {variant} | Under a phrase in the vocabulary panel, with the variant's sentence; on a practice card when sentences are off. |
| In a definition, under the ⋯ button: join two words together, … | Help, "Fix this word" (was "At the bottom of a definition: …"). |
| How to read, go word by word, and use shortcuts (?) | Tooltip of Help in the More menu (was "How to read, review, and use shortcuts (?)"). |

Removed: the "Underline unknown words" switch in Settings and its hint ("When off, only words you are learning are highlighted—you can still tap any word."); the choice is now "No mark" on the Unknown level.

Stale, for the writer: Help's "Slide along the line from a word" still says a phrase is translated; "Whole sentence" in the popup's menu is not mentioned in Help's touch section.

### Notes; words in phrases (2026-11-30)

Placeholders from the build; none of this wording is final.

| Text | Job |
|---|---|
| Add a note / Note / Your note / Save / Cancel / Edit note | The note in the definition popup and the phrase sheet ("Your note" is the field's placeholder). |
| Note removed | State line with Undo after saving an empty note. |
| Could not save your notes—download a backup in Vocabulary before closing this tab. | Message when the browser refuses to store a note. |
| Note / Has a note | In a word's detail in the vocabulary panel; tooltip and screen-reader text of the note icon on a row. |
| {n} notes / 1 note | Part of the restore notice. |
| Saved words / Words in phrases | The two kinds of session on the practice start screen. |
| Cards for the words you do not know yet, inside the phrases you saved. | Under "Words in phrases". |
| No kind of card is on. Choose them in Practice settings. | When all three card kinds are switched off. |
| Which word is missing? | Gap card. |
| What does "{word}" mean here? / The phrase / {word} in the dictionary / Looking up… | Meaning-in-place card, front and back. |
| What does "{word}" mean in each? / No translation was saved with this phrase. | Side-by-side card. |
| This card's phrase is no longer saved. | A card whose phrase was removed meanwhile. |
| Words in phrases: gap. Hint: A saved phrase with one word left out, its translation as the hint. | Settings, Practice. |
| Words in phrases: meaning. Hint: A saved phrase with the word marked: what it means there. | Settings, Practice. |
| Words in phrases: side by side. Hint: All your saved phrases with the word, for a word in two or more. | Settings, Practice. |
| Session done. {N words / N phrases / N words and M phrases / N cards}, K known, M missed. | End of a session (was always "N words"). |

### Fixes from the test readers (2026-11-30)

Placeholders from the build; none of this wording is final.

| Text | Job |
|---|---|
| Practice. Tooltip: Practise your saved words with cards (L) | First row of the More menu; button at the top of the vocabulary panel. |
| L: Practise your saved words | Row in the shortcut table. |
| Practise, open Help, … / In More, at the top of Vocab, or with the L key: practise your saved words with cards | Help's More line, and a new Practice line. |
| Saved {file}: {n} words, {n} phrases and {n} notes. | Notice after a backup. |
| Save phrase. Tooltip: Save the phrase as learning | Button in the phrase sheet before the phrase is saved. |
| Start / End, with + and − named "Add the word before", "Drop the first word", "Drop the last word", "Add the word after" | The two ends of a selection in the phrase sheet. |
| Getting {language} to {language} ready: {x} of {y} MB | The translation line while files download. |
| Hold a word for its meaning. Slide along a line to select a phrase. Close button: Dismiss hint | The one-time hint above the bottom bar on a first book. |
| {word}: {level} | Notice with Undo after a tap changes a word's level, as in "casa: learning". |
| {n} unknown words in this chapter (counting every time a word appears) / {n} words marked "{level}" in this chapter (…) | Tooltip and screen-reader name of each count in the bottom bar. |
| {n} saved · {p} phrases; named "{n} words and {p} phrases saved in {language}" | The saved count in the bottom bar. |
| {n} due now / {n} due now. This session: … | Practice start screen. |

### The level ring, the phone fixes, the use record (2026-12-01)

Placeholders from the build; none of this wording is final.

| Text | Job |
|---|---|
| Tap a word to change its level. Hint: When off, a tap leaves the word as it is. On a phone, hold a word and slide to choose its level; the definition has the levels too. | Settings switch. |
| Hold a word, then slide: On a phone: a ring of your levels opens around your finger. Slide to a level and lift to set it; lift in the middle to cancel. | Help entry. |
| Save as | Caption above the level buttons in the phrase sheet while the phrase is not saved. |
| Adjust the ends / Set words aside (On / Off) / Add a note / Edit note | Rows of the phrase sheet's "⋯" menu. "Set words aside" removed with B5. |
| Done | Header control while the ends are being adjusted. |
| Back | Also on the note view. |
| Use record | Settings section. Switch "Keep a record of my use"; hint "Counts of actions each day, such as words marked or panels opened. Never words or text. Kept only in this browser, never sent anywhere, and not part of a backup." |
| Last 7 days / Nothing counted yet. / Nothing is kept. / Save as a file / Delete the record / Delete every count? This cannot be undone. / Saved {file}. | In that section. Row labels: Level changed by a tap; Level set in the popup; Definitions opened; Words stepped to; Phrases selected; Phrases saved; Same expression; Not the same; Notes written; Practice sessions; Cards answered; Contents opened; Vocabulary opened; Text menu opened; Settings opened; Help opened; Practice opened; More menu opened; Undo used; Errors shown; Storage problems shown; Books opened; Minutes with a book open. |

Removed: the notice "{word}: {level}" with Undo after a tap; "Status of {word}, shared by its forms"; the "Save phrase" button and its tooltip.

### The phrase sheet rebuilt, a word grows into a phrase (2026-12-01, launch plan B5 and B10)

Placeholders from the build; none of this wording is final.

| Text | Job |
|---|---|
| {n} known word not listed / {n} known words not listed | Under the phrase sheet's word lines: the phrase's words already known, which get no line. |
| {form}: {meaning} | A word line's text after the word: its dictionary form where that differs from the word as printed, then the first meaning, on one line. |
| Drag a dot at either end | Help entry. "When a word or a phrase is open, a dot marks each end. Drag one to take in more words or fewer; back to one word shows its definition." |

Removed: "Set words aside" (menu row), "Set aside {word}" and "Bring back {word}" (word lines). The "⋯" menu of the phrase sheet keeps "Adjust the ends" (the keyboard's way; a finger drags the dots) and the note's row. The "Save as" caption was removed earlier (B4).

### Accessibility fixes (2026-12-01)

Placeholders from the build; none of this wording is final. None of these is visible on the page: each is read out by a screen reader, or is the value of a control.

| Text | Job |
|---|---|
| Book | Name of the toolbar as a navigation landmark. |
| Word counts and position | Name of the bottom bar as a region. |
| Jump through book | Name of the slider in Contents. Its value is read as "{entry}, file {n} of {m}". |
| Definition of / Phrase: | Fixed first part of the popup's name; the visible word or phrase follows. |
| {word}: {level} / {phrase}: {level} | Read out when a level is set by a tap, a popup button, a key or the ring. |
| Set aside {word} / Bring back {word} | Buttons in the phrase sheet (were the same name for every word). |
| Name of level {n} / {Style} for {level} / {Colour} for {level} / Your colour {hex} for {level} / Other colour for {level} | Settings, word levels: each field names its level. |
| Text size {n} | Read out when the text size changes. |
| Scanning the book for names… | Read out once, without the percentage. |
| Levels set with a button in the word panel / Levels set with a key / Level set on the ring / Words stepped to with Next or Previous (was "Words stepped to") / Words tapped to with the popup open | Use record rows. These are visible in Settings. |

### Stronger marks (2026-12-01)

Placeholders from the build; none of this wording is final.

| Text | Job |
|---|---|
| Stronger marks | Name of the switch in Settings, Appearance. Off by default. |
| Draws the line under unknown words in full colour and puts a line under tinted words, so the marks stand out more from the page. Always on when your device is set to increase contrast. | Its hint. |

### Texts that do not fit, and texts that say more than the app does

- At 375 px two messages need more than three lines: the restore summary at its longest (about 169 characters) and the "words not saved" message beside its button.
- "No new words were found in that file." and "Nothing new to restore from this backup." are shown whenever nothing changed, which is also the case when the file's words were already saved at the same level.
- One tooltip says "tap to change" where a mouse is in use.
- Settings says "Custom web link" in one place and "URL template" in another.
- One screen-reader message repeats text that is visible at the same time.
- Focus mode: the remaining button's tooltip, "Show the full toolbar and bottom bar again (F)", and the Help line "In focus mode, bring back the top and bottom bars" still fit; the More menu's tooltip "Hide the top and bottom bars while reading (F)" also.

