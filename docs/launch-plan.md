# Launch plan

Written 2026-12-01, at commit `abcf291` on `main`. Agreed with the owner the same day: no new features until launch; polish first.

This page has three parts. Part 1 says what "launch" means. Part 2 is the order of work. Part 3 is one checklist of everything that stands between today and launch, collected from `real-book-test-report.md`, `test-round-3.md`, `design-trends/README.md`, `interface-text.md`, `elements-design/` and a look at the code.

## 1. What launch means

**Kind of release.** A small public release. People who find the link can use it; there is no announcement campaign. That means: it must not lose anyone's words, it must not leave anyone stuck, it must say plainly what it sends over the network, and it must credit the data it uses. It does not need marketing pages, analytics or support staff.

**Who it is for.** Adults learning a language by reading books in it, from beginner to advanced, on a phone or a computer. Many will not be native speakers of English, so the interface English has to be plain.

**Where it lives.** GitHub Pages, as today (`https://<owner>.github.io/hilight/`), deployed by `.github/workflows/deploy.yml` on a push to `main`.

**Devices and browsers we promise to support.** A promise means: tested before launch, and a fault there is a launch blocker.

| Device | Browser | How it is tested |
|---|---|---|
| iPhone | Safari | The owner's own phone, and the iOS simulator in Xcode |
| iPad | Safari | The iOS simulator in Xcode |
| Android phone | Chrome | The Android emulator (Android Studio, free, runs on the Mac). Not tested at all so far |
| Mac | Safari, Chrome, Firefox | The owner's Mac. Only Chrome is tested so far |
| Windows, Linux | Chrome, Firefox, Edge | Not promised. Edge and Chrome share an engine with the tested Chrome |

**How we test without outside testers.** Three kinds of evidence, each with a known blind spot:

1. **The owner's own use** on a real phone, with real books. Shows how touch feels and what Safari really does. One person.
2. **Simulated test readers**: an agent with a written background and tasks, driving the built app in a phone-sized browser and acting only on what it sees. Shows where a first-time reader gets stuck. Cannot feel a thumb or see Safari. Used before in sprint U1 (readers A to E, 2026-11-30).
3. **Automatic checks**: browser tests, contrast and target-size measurement, the accessibility tree. Cover what can be measured.

**Launch is ready when** every item marked *Must* in part 3 is done, and every *Should* is done or written down as postponed with a reason.

## 2. Order of work

The four steps agreed in the planning thread, adjusted to what already exists.

| Step | What | State |
|---|---|---|
| 1 | Decide what launch means; one checklist | This page |
| 2 | Find out what hurts, early | Partly done: five simulated readers and the owner's phone use already found and fixed the worst. What remains: the owner's 15-minute phone script (G1) and the decisions in part 3A, which unblock most of step 3 |
| 3 | Make it feel like one product | Areas B, C and D below |
| 4 | Make it hold up everywhere, then launch | Areas E, F, G and H below, ending with a last run of the simulated readers on the release build (G4) |

Each step is cut into items of one sitting or less where possible, so that something is finished every session.

## 3. The checklist

**Priority.** *Must*: blocks launch. *Should*: do before launch unless time runs short. *Can wait*: after launch.
**Size**, in the report's points: 1 = an hour or two, 3 = about a day, 5 = two to three days.

### A. Decisions only the owner can make

These come first because much of the work below waits on them. Each one is a choice, not a task.

| # | Question | What waits on it | Priority |
|---|---|---|---|
| A1 | The main button: an ink-dark fill, or the violet it has now? **Decided 2026-12-01: ink-dark.** The owner also wants readers to choose the accent colour themselves: see A3 and B9 | The menus and panels alignment (B1), about 23 points | Done |
| A2 | Panels and dialogs: on the page's own warm background, or on white as now? **Decided 2026-12-01: neither.** Panels stand out a little from the page but are not full white, as sepia already does (panel `#f9f3e3` on page `#f4ecd8`). Light and dark look bland today because their panel is almost the page colour (`#ffffff` on `#fbfaf7`, `#1a1a1e` on `#141416`). Shades chosen the same day from drawn options (https://claude.ai/artifact/Xhgrp5WizyKZ8uBWZbPscG): option A in both, light `#f3f0e9` (a warm grey one step darker than the page) and dark `#232327` (a neutral step lighter). Today `--surface` also colours the bars, so B1's token story decides whether bars take the new shade or keep their own | B1 | Done |
| A3 | Keep the violet accent, or move to ink blue? **Decided 2026-12-01: ink blue** as the default accent, and readers can choose another accent in Settings (B9). The main button stays ink-dark (A1) | B1, B9, the icon, the manifest colours | Done |
| A4 | The name of "Review". All five simulated readers took it for practice. **Decided 2026-12-01: "Word by word"** (plain, literal, cannot be mistaken for practice; reads in Help as "Go word by word") | C1 | Done |
| A5 | Defaults on a phone: "Go to the next word after marking" and "Toolbar at the bottom". **Decided 2026-12-01: both on by default.** Still open, smaller: should a book that declares vertical text open vertical? | D3 | Done |
| A6 | The start screen: what it says and shows. **Decided 2026-12-01**, four parts: (1) introduce the idea; (2) say plainly what inspired it (Vocab Tracker and LingQ); (3) suggest a starter book in the reader's language that opens directly, plus a link to a free epub library; (4) something for returning readers, such as practice that is due and a choice between recent books. Built as D1 and D6 | D1, D6, C1 | Done |
| A7 | The name: "HiLight" in the app, "hilight" in the README and repository. **Decided 2026-12-01: "HiLight"** everywhere readers see it (the repository and site address stay `hilight`). Still to do: a quick check that no other language app uses the name (H5) | C1, H5 | Done |
| A8 | The phrase sheet still holds many controls. **Decided 2026-12-01** from drawn suggestions (https://claude.ai/artifact/3oFboPfUALpBHzSaVX42ht): see B5 | B5 | Done |
| A9 | Found by the B11 readers, 6 of 6: they first tried **hold then slide** to select a phrase, the way phones select text, and it does not select one (today hold then slide is the level ring, and a plain slide selects a phrase). Swap the two gestures, keep them and teach them (D2), or something else? **Not decided.** The owner asked for a thorough look first: requirements, the gestures a phone allows, and three complete options are in `docs/gestures.md`. An earlier proposal: follow the phone convention: hold then slide along the line extends the selection into a phrase (the same as dragging the handles of B10); the plain slide along a line stays as a shortcut; the level ring opens from hold then slide *up*, drawn as a half ring above the finger so the finger does not cover it. To be tried by simulated readers and on the owner's phone, as B11 was **Tested 2026-12-01** with naive simulated readers and no teaching (PRs #41 and #42, report "Gesture trial" and "Two more schemes"): five schemes in all, and **"Hold menu"** did best. In it a tap gives the meaning; a hold outlines the word and shows a half ring of levels above it; sliding up into the ring chooses a level, sliding along the line selects a phrase, lifting gives the meaning. 2 of 3 readers found the ring without teaching and every reader made a phrase in two touches. **Waiting for the owner to try it on the phone** (Settings, behind the trial setting) before it becomes the default **Owner on the phone, 2026-12-01:** the level chooser must never be a full circle (the thumb hides half of it); only a half circle popping up above the word, drawn solid like the panels since B1, not see-through. Being changed in the gesture thread | D2, B5, B10 | Must |
| A10 | Found by the B11 readers: in Word by word, **Next and Previous skip known words**, which put three of six readers out of step (a word marked Known by mistake, another left unmarked), and Previous cannot go back to a word just marked Known by mistake. Should Next stop on every word by default, and should Previous always return to the last word visited? **Decided 2026-12-01:** Next keeps skipping known words by default; Previous always goes back to the word just left, whatever its level | E10 | Done |

### B. Design cohesion

| # | Item | Source | Size | Priority |
|---|---|---|---|---|
| B1 | Menus, panels and dialogs brought in line with the reading page and the popup: tokens, one button set and focus ring, one segmented control, one frame / setting row / list row, the vocabulary panel, practice, new screenshots (stories S1 to S4, S6, S8, S12) | `elements-design/`, report "Menus, panels and dialogs: design review"  **Done 2026-12-01** (PR #40) | 24 | Done |
| B2 | `docs/design.md` matches the stylesheet again (its spacing scale is 4 to 48 px, the tokens are 2 to 24 px) and records the decisions in A | design-trends README | 1 | Should |
| B3 | The app's colours outside the page match the tokens: the manifest's `theme_color` `#12121a` and `background_color` `#0a0a0f` are not the dark `--bg` `#141416`, so the phone's status bar and splash screen are a different black | `public/manifest.webmanifest` | 1 | Should |
| B4 | "Save as" shows above a level row whose Unknown button looks pressed. With A8, Unknown stays in the row, as in a word's popup (Unknown pressed means "not saved", for a word and a phrase alike), so the "Save as" caption goes instead | report, 2026-12-01 | 1 | Should |
| B5 | The phrase sheet, as decided in A8. Principle (owner): going through a phrase must feel the same as going through a word in "Word by word", apart from the translation and moving the ends. So: (1) the translation first, larger, in the book's typeface, fixed under the phrase; (2) the Unknown button **stays** in the level row, as for a word; (3) one line per word, only for words not yet known, known ones counted; (4) Previous and Next as a slim row at the bottom, the same in the word popup; (5) drag handles on the outline in the text to move the ends, the + − row kept in the ⋯ menu for keyboards; (6) "Set words aside" removed for launch. **Built 2026-12-01** (with B10): the translation in its own part under the header (`PopupLayout`, `.hl-popup-lead`); one line per word not known; Previous and Next as one slim row of links (**changed 2026-12-02**, owner: back to two buttons each reaching to the middle, easier for either thumb); dots at the two ends on the page (`src/phrases/end-handles.ts`), a press being the handle's only on its dot or beside it on no word; Unknown and the + − row in the menu kept | A8 | 3 | Must |
| B10 | **A word grows into a phrase** (owner, 2026-12-01): the word popup shows the same drag handles on the word's outline; dragging one past a neighbouring word turns the popup into the phrase sheet for those words, and dragging back to one word turns it into the word popup again. Word popup and phrase sheet then share one layout, so they look like one thing. Built with B5(5). **Built 2026-12-01**: the word popup has the same two dots; dragging one onto another word opens the phrase's sheet when it is let go, and dragging back to one word opens that word's popup; both are drawn by one `PopupLayout`. Not in vertical text (the + − row in the menu is the way there) | A8 | 3 | Should |
| B11 | **Unknown as a button, or no button at all: test both** (owner, 2026-12-01). Variant A: the Unknown button stays in the level row of words and phrases, pressed when nothing is saved. Variant B: no Unknown button; nothing is pressed until a level is chosen, and tapping the pressed level again clears it (the word or phrase is unknown again). Same rule for words and phrases in both. Build both behind a setting, then run the simulated readers (as in sprint U1) through the same tasks on each: mark words in Word by word, save a phrase, undo a level set by mistake, forget a saved phrase. Measure taps, mistakes and whether readers find the way back to unknown. What simulated readers cannot show: which one the owner prefers by feel, so the owner tries both on the phone as well. Decide before B5 is built. **Tested 2026-12-01** with six simulated readers (PR #36, write-up in `real-book-test-report.md`): both work and cost about the same touches; with the button nobody had to guess, without it every reader guessed (correctly). The test recommends the button, with two fixes: Unknown should not move on to the next word when "Go to the next word after marking" is on, and forgetting a phrase with Unknown should say so before it happens. **Decided 2026-12-01: the Unknown button stays, and Unknown no longer moves on to the next word (built, PR #39).** Saying so before a phrase is forgotten is still open | A8 | 4 | Done |
| B6 | The dotted line under a partly matched phrase is faint at desktop size | report, V.1 to V.4 | 1 | Can wait |
| B7 | A saved note, and the "Add a note" link itself, sit below the visible part of the popup for long entries (phone script 4.1). **Done 2026-12-01** with E6: a saved note's first lines show without scrolling | report, 2026-12-01 | 1 | Should |
| B8 | Remove the dead `data-unknown='hide'` rules in `book-words.css` | report | 1 | Can wait |
| B9 | **The reader chooses the accent colour** in Settings (owner, 2026-12-01), from a short list of accents, ink blue first. Each accent is checked for contrast in light, dark and sepia, and against the reader's word-level colours so that the accent never looks like a level. Built after B1 has settled where the accent appears, since B1 reduces its uses from nine meanings to a few | A3 | 3 | Must |
| B12 | **One look across screens** (owner, 2026-12-02): an audit of every screen in light, sepia and dark found 11 breaks (https://claude.ai/artifact/V68rCkF91JRXv4aUtuAjUE). Fixed: sepia's fields and chosen option; Settings' section headings (16 px, panel titles 18) and choices always under their names; the phone toolbar's even spacing; one control height (40 px, 44 on touch); a word from the book always in the book's face; one style for small actions; Help at 14 px; sizes on the scale; fields in the app's face. The focus ring seen after closing a sheet was the screenshot run pressing keys, not touch. `design.md` updated for these (part of B2). **Done 2026-12-02** | audit | 3 | Should |

### C. Words, tone and brand

| # | Item | Source | Size | Priority |
|---|---|---|---|---|
| C1 | A writer's pass over every string added since the rewrite of 2026-11-26 (notes, the level ring, phrases and "Save as", practice of words in phrases, the use record, backup notices, translation download), checked against the glossary in `interface-text.md`, and the name decisions A4, A6, A7 applied everywhere | `interface-text.md` was read before these features existed | 3 | Must |
| C2 | Help describes every gesture as it is now: tap, hold and lift, hold and slide (the ring), slide along a line (a phrase) | the ring arrived 2026-12-01 | 1 | Must |
| C3 | The README split: a short page for readers (what it is, what it sends, how to install it on a phone) at the top, the developer material below or in its own file | README is written for developers | 2 | Should |
| C4 | The icon and the start screen speak with the same voice as the reading page (follows A3, A6) | | 2 | Should |

### D. Onboarding

What a first-time reader gets today: the start screen and one hint line above the bottom bar on the first book. The simulated readers learned "hold for a meaning" by accident and found phrase saving only through Help. The level ring is a new gesture nobody is taught yet.

| # | Item | Source | Size | Priority |
|---|---|---|---|---|
| D1 | The start screen rebuilt in the four parts of A6: the idea in two sentences with the example line; where it comes from; "Start with this book" for the chosen language, with the free epub library beside it; and for returning readers, practice due now and the recent books (D6). The language is asked once ("Which language are you learning?"), guessed from the browser's language until then. Open: where the starter books come from. Bundled public-domain epubs open at once and offline but add size to the site (roughly 0.2 to 1 MB per language); a link to Project Gutenberg's file needs no hosting but is a download the reader then opens, since the app cannot fetch another site's file directly. **Decided 2026-12-01: bundle them.** | `test-round-3.md` 6.5, reader B, A6 | 3 | Must |
| D6 | Recent books: the app keeps one book today (only the last opened, with its place). Keep the last few books, each with its own reading place, language and cover, listed on the start screen to reopen with one tap, with a way to remove one. This was story 5.1 of `test-round-3.md` and was never built; it also fixes finding B2 there (places lost when switching books). Storage: books are kept in the browser, so the list needs a limit and a clear message when storage is short | `test-round-3.md` 5.1 and B2, A6 | 5 | Must |
| D2 | First-run teaching of the four gestures, on the page, one at a time as the reader reaches them (tap, then hold, then slide, then hold-and-slide), each shown once and dismissed by doing it. No slideshow before reading Evidence from the B11 readers (2026-12-01): 6 of 6 tapped words on the page before finding the popup; the tap cycles new, learning, known with no label, so a known word takes two taps and the first saves it as Learning; three readers overshot and went round again | U1 findings 2 and 1 (readers B, C); B11 readers | 3 | Must |
| D3 | The defaults from A5 ("Go to the next word after marking" and "Toolbar at the bottom" on) applied for new readers; readers who already changed either keep their choice. **Done 2026-12-01**: both on when nothing is stored; a reader who has used the app has a stored value and keeps it. "Toolbar at the bottom" only shows under 600 px wide, so desktops look as before; "Go to the next word after marking" is on for new readers on desktops too | U1 finding 10, A5 | 1 | Must |
| D4 | Empty states say what to do: vocabulary panel with no words, practice with nothing due, a language with no saved words | | 1 | Should |
| D5 | The first backup reminder is shown early enough to matter (see E1) | `backup-reminder.ts` | 1 | Must |

### E. Edge cases and data safety

| # | Item | Source | Size | Priority |
|---|---|---|---|---|
| E1 | **Words are never lost.** Safari deletes a website's stored data after about seven days without a visit, unless the site is added to the Home Screen. The app asks the browser to keep its data (`persist.ts`), which Safari may not honour. Check what happens in the simulator, then make the reminder to back up, or to add to the Home Screen, clear and timely on iPhone | Safari's storage rules | 2 | Must |
| E2 | Storage full or refused, while marking, saving a book and restoring | edge-case sprint E.4, never run | 2 | Must |
| E3 | Two tabs open on the same book, marking the same word | E.4 | 1 | Must |
| E4 | Connection lost in the middle of a lookup, a word-data download and a translation-model download | E.6, never run | 2 | Must |
| E5 | 320 px wide, 200 % browser zoom, the largest system text size, a phone on its side with the keyboard open | E.7, never run | 2 | Should |
| E6 | Finish the accessibility audit (U3.1) and fix what makes something unusable. **Done 2026-12-01**: audit and fixes in `real-book-test-report.md` ("Measured accessibility audit" and the two sections after it). The word marks under 3:1: see E12. Still open: secondary buttons' edges under 3:1 since B1 (their text names them, so usable) | report | 3 | Must |
| E12 | **Stronger word marks** (option c of the drawn options for E6's open item, chosen 2026-12-01): a "Stronger marks" setting in Settings, Appearance, off by default and on by itself when the device asks for more contrast (https://claude.ai/artifact/X9LKYfK69ywnHcjEFq6Qv1). **Built 2026-12-01** (PR #46) | E6 | 1 | Must |
| E13 | **A tap near a word opens the nearest word** (owner, 2026-12-01): a tap that lands in the gap between words or lines goes to the closest word instead of doing nothing. In progress | owner | 1 | Must |
| E7 | A screen-reader pass over the core tasks (U3.2) | report | 3 | Should |
| E8 | Spanish grammar-word lists, and the Arabic and Norwegian form tables, tried on a real book each | report, F2 and V.1 | 2 | Should |
| E9 | "haya" follows the noun, not "haber" (needs word frequencies) | report, 2026-12-01 | 3 | Can wait |
| E10 | Word by word steps as decided in A10. At least: Previous always reaches the word just left, whatever its level, so a mistake can be undone where it happened. **Done 2026-12-01**: Previous walks back the steps that led to the word in focus; once they run out, or after a tap on another word, it steps back along the text as before | B11 readers, A10 | 1 | Must |
| E11 | **Typing a note with a hardware keyboard fires the reader's shortcuts**: in the simulator about 18 words were marked Learning while a note was typed (phone script 4.1). A text field must never pass keys to the reader. **Done 2026-12-01**: likely cause, iOS did not give the field focus when the note view opened, so keys went to the page. While a note or "Fix this word" is open, a key from outside its field does nothing, and a typed letter moves focus into the field. Still to check on the simulator with its hardware keyboard | phone script 4.1 | 1 | Must |

### F. Platforms and installation

| # | Item | Size | Priority |
|---|---|---|---|
| F1 | Android Chrome in the emulator: the four gestures, the sheet, the on-screen keyboard over notes and fields, file opening, install to the home screen, offline | 3 | Must |
| F2 | Safari on the Mac: keyboard use (Safari does not Tab to buttons by default), file drop, an update with a book open | 2 | Must |
| F3 | Firefox on the Mac: a full pass of the core tasks | 1 | Should |
| F4 | iPad in the simulator: the layout between phone and desktop, a finger and a keyboard together, both orientations | 2 | Should |
| F5 | iPhone, the parts not yet done in the simulator: one-thumb word mode, rotation, add to Home Screen and opening from there, right-to-left and vertical books | 2 | Must |
| F6 | Offline: open the installed app with no network, read, mark, practise; then reconnect and look up | 1 | Must |
| F8 | **Home Screen app in Norway and the EU.** In the iOS Simulator set to Norway, opening HiLight from the Home Screen opened the default browser with a new Safari tab each time, not a full-screen app (phone script 1.3, 2026-12-01). Check on the owner's real iPhone. If it holds, it changes E1 (the Home Screen is then no shelter from Safari deleting data after seven days) and E3 (several tabs on the same book could overwrite each other's saves; not yet confirmed) | 1 to check | Must |
| F9 | Two quick taps on Next set off Safari's double-tap zoom, which pushes the buttons off screen until a reload (phone script 3.1). Buttons in the sheet should not zoom on a double tap. **Done 2026-12-01**: every control, the sheet and the toolbar have `touch-action: manipulation` (pinch zoom stays). Still to check on the phone | 1 | Must |
| F10 | **Landscape on a phone** (phone script 5.1): the sheet shrinks to a small box that scrolls, the bottom bar shows keyboard hints on a touch screen, and turning back to portrait loses the reading place (31 % → 25 %) | 2 | Must |
| F7 | Browser tests in WebKit and Firefox as well as Chrome, for the tests that do not depend on Chrome's debugging protocol, so that Safari regressions are caught without the simulator | 3 | Can wait |

### G. Own testing and simulated readers

| # | Item | Source | Size | Priority |
|---|---|---|---|---|
| G1 | A 15-minute script for the owner's own phone (U3.3): each step says what should happen and has a box for what did. **Written 2026-12-01: `docs/phone-test-script.md`**; first run in the iOS Simulator the same day: findings are F8, F9, F10, E11 and B7; steps 5.3 to 5.5 (offline) and 6.1 (the eight-day wait) not yet run, and step 1.3 still to be checked on the real phone | report U3.3 | 1 to write | Must |
| G2 | Simulated long sessions: a whole chapter, a return the next day, a second book in another language, an update in between (U2.2) | report | 3 | Should |
| G3 | Simulated mistakes and interruptions: wrong taps and their undo, a level set by accident, the wrong book opened, leaving mid-lookup (U2.3) | report | 2 | Should |
| G4 | Last check: readers A to E again on the release build, with first use as the focus, after D is done | | 3 | Must |

### H. Launch pieces

| # | Item | Size | Priority |
|---|---|---|---|
| H1 | **What the app sends, in plain words**, reachable from the start screen and Settings: words looked up go to Wiktionary; the font comes from Google Fonts; translation models and form tables are downloaded from GitHub Pages; the use record never leaves the device; nothing else is collected. **Done 2026-12-01**: "What HiLight sends" on the start screen, in Help and in Settings. The font now comes with the app, so Google Fonts is no longer contacted | 1 | Must |
| H2 | **Credits in the app**: Wiktionary and Wiktextract (CC BY-SA 4.0), Norsk ordbank (CC BY 4.0), CC-CEDICT, IPADIC, ko-dic, Bergamot and its models (MPL 2.0 and the models' own licences), Literata (OFL). Have the licence notice in `public/forms/NOTICE.txt` read by someone who knows licences, as the report asked | 2 | Must |
| H3 | **Fair use of Wiktionary.** With strangers using the app, lookups and fetch-ahead become real traffic. Read Wikimedia's rules for API clients (identifying the client, request rates) and check that the endpoints the app uses are ones Wikimedia intends to keep. **Done 2026-12-01**: every Wiktionary request sends `Api-User-Agent: HiLight/<version> (<repository>)`; Action API requests go one at a time; fetch-ahead already pauses after a refusal (HTTP 429). No deprecation notice found for `rest_v1/page/definition`; to check again before launch | 1 | Must |
| H4 | A way to send feedback: a link to GitHub issues, or a short form, from Help and the start screen. **Done 2026-12-01**: GitHub issues (owner's choice), with the version filled in | 1 | Must |
| H5 | A quick check that no other language-learning app is called HiLight. Release housekeeping: a version number and a short list of what the release contains; stale branches (`master`, `rewrite`, two `claude/…`) removed or explained | 1 | Should |
| H7 | **An "In the pipeline" page** (owner's request, 2026-12-01, after Novlr's old roadmap page): a public list of what is planned and what is being thought about, reached from Help and the start screen, next to the feedback link (H4). Each entry has a short plain description and a state ("Planned", "Thinking about it"). Starts with the entries under "After launch" below. Kept as one data file in the repository so updating it is a small commit | 2 | Should |
| H6 | Two browser tests that fail only under load (`edge-files:secondBookChosenWhileTheFirstLoads`, `layout:verticalMarginTapPagesForward`) made steady, so a red run means a real fault | 2 | Should |

### After launch

These are the first entries for the "In the pipeline" page (H7). None of them is built before launch.

| Item | Why it waits |
|---|---|
| **Your words on all your devices.** Moving vocabulary, books' places and practice between a phone and a computer (owner, 2026-12-01) | Needs a way to move data between devices without an account or a server, or a decision to have one; the largest of these by far. The backup file already moves data by hand |
| **Better Anki-style practice inside HiLight** (owner, 2026-12-01): practice in the app that works more the way Anki does | Practice with cards exists (story 22.1); improving it is new feature work |
| **Export to Anki** (owner, 2026-12-01): saved words and phrases as an Anki deck. State on the page: far down the line | Lower priority than practice inside HiLight; the app has no export to Anki today |
| **Seeing verb tenses** (owner, 2026-12-01): a clearer picture of a verb's forms and which tense a printed form is | The form tables (sprint F2) already know which dictionary form a printed form belongs to, but not its tense; that needs the tables to keep grammatical labels |
| **Vocabulary per book as well as per language** (owner, 2026-12-01): today every book in a language shares one vocabulary. Open question: the owner does not expect anyone to want to start from scratch per book, so which reader would want something in between? Candidate stories to test: a reader who wants to see which words *this* book taught them; a reader who wants practice limited to one book's words; a reader studying a specialist book whose terms they do not want mixed into general practice | Needs those user stories settled first; a filter by book may cover most of them without a second vocabulary |
| **A reading diary** (owner, 2026-12-02): the words that were new to you, grouped by the reading session where you first met them, with how much of that stretch of the book you knew and a preview of the next stretch. Sketch: https://claude.ai/artifact/61ufCjECRqHsRDAqHZxhMk | Needs a record of reading sessions (when a book was open and which stretch was read), which the app does not keep today |
| **A sorting pile** (owner, 2026-12-02): unknown words you have passed several times without marking, shown one card at a time with a sentence from the book, each sorted into a level with one tap or a swipe. Sketch: https://claude.ai/artifact/61ufCjECRqHsRDAqHZxhMk | Needs a count of how often each word was passed without marking; new feature work |
| **Word families** (owner, 2026-12-02): a small tree in a word's entry showing its forms next to related words (rey, reina, reino, real) | Needs related and derived words from Wiktionary, which the app does not fetch today; belongs in the full word entry of the vocabulary panel, which is being designed |

### Totals

| Priority | Items | Points, roughly |
|---|---|---|
| Must | 37 (7 of them decisions) | about 82 |
| Should | 20 (3 of them decisions) | about 31 |
| Can wait | 5 | about 9 |

Of the Must points, 24 are B1, the menus and panels alignment. Every other item is three points or less.
