# Launch checklist

Written 13 December 2026, at commit `f8aaf76` on `main`, as step D2 of the six-week launch plan. It replaces part 3 of [`launch-plan.md`](launch-plan.md), which was written on 1 December. Many of that list's items were built since, and some describe a design the app no longer has (the level ring, the Settings book, the tall word panel). Parts 1 and 2 of the old plan still say what launch means.

Every item was checked against the code and the tests on `main`, not against old notes. The numbers in brackets, such as (E1), are the item's number in the old plan, so its history can be found there.

**How to read it.** *Must* blocks launch. *Should* is done before launch unless time runs short. Each Must names its proof: a browser test (`file:test` in `e2e/`), a unit test (`tests/`), a measure from the six-week plan, or one of Ane's own checks on her iPhone. "Cloud" means it was tested in Chrome in the cloud; "Ane's iPhone" and "the Mac" mean it can only be seen on a real device.

**Launch is ready when** every Must is done and has passed its proof, and every Should is done or written down as after launch, with a reason.

## Summary

| | Done and proven | Built, real device check left | Still to do | Only Ane can do |
|---|---|---|---|---|
| Musts (39) | 23 | 8 | 6 | 2 |

The work left falls into two groups: checks on real devices (Lane D, step D3, and Ane's three iPhone sessions) and the six-week plan's measures (each lane's last story).

## 1. Words are never lost

| # | Must | State | Proof |
|---|---|---|---|
| 1.1 (E1) | A word the reader marked is never lost without a warning | Built. 0 cells of the loss matrix lose a word in Chrome (Lane B, step B3, PR 836). Real devices left | B3 loss matrix page; `storage-full:aFullStorageLosesNothingAndSaysSo`; Ane's iPhone, week 2: the three cells only a real phone can show |
| 1.2 (E1, F8) | Safari's deletion of a site's data after seven days without a visit is covered: the reader is asked to back up, or to add the app to the Home Screen, in time | Built (chapter-end asks, backup reminder, Home Screen invitation). Whether a Home Screen app in Norway opens as an app or as a Safari tab is still unknown | `chapter-end:phoneBackUpAtTheChapterEndSaysWhatItSavedInPlace`; Ane's iPhone, week 2: open HiLight from the Home Screen and see whether it opens full screen |
| 1.3 (E2) | Storage full or refused, while marking, saving a book and restoring | Done | `storage-full:aFullStorageLosesNothingAndSaysSo`, `storage:aRestoreOfThirteenBooksSaysWhichWereNotPutBack` |
| 1.4 (E3) | Two tabs on the same book do not overwrite each other | Done | `two-tabs:aWordMarkedInOneTabShowsItsLevelInTheOther` |
| 1.5 | A backup made on one device and restored on another keeps every word | Done | `storage:backupAndImport`, `probe-life-twodevices:olderBackupOnAFurtherDevice` |
| 1.6 | An update of the app keeps words, places and settings | Done | `storage:anUpdateKeepsWordsPlaceAndSettings` |
| 1.7 | Settings that are not in the backup file yet are added to it: sense picks, book titles, forms left as they are, sounds, the Chinese variant, the list of changes | Done on 14 Dec. Fourteen more choices are now in backups (definitions picked, book titles, forms left as they are, words sorted by hand, sound, vibration, Chinese characters and readings, the language of books that don't say theirs, what a tap does, practice and sort sizes, marking turned pages Known, and the three backup choices). Every other stored name is listed with its reason in `src/app/left-out-of-backup.ts`. The list of changes stays on the device: Undo works on that device's own words, and a restore is itself a change that can be undone | `tests/backup-every-key.test.ts` (fails for any stored name in neither list), `storage:backupAndImport` |

## 2. The reader is never stuck

| # | Must | State | Proof |
|---|---|---|---|
| 2.1 (D1) | The start page introduces the idea, offers a starter book in the reader's language that opens at once, and lets a returning reader go on | Done | `start-screen:starterBookOpensAtOnce`, `start-screen:continueKeepsTheSameFirstWord` |
| 2.2 (D6) | Recent books, each with its own place, reopen with one tap and can be removed | Done | `start-screen:recentBookReopensWhereItWasLeft`, `start-screen:recentBookCanBeRemoved` |
| 2.3 (D2) | A first-time reader learns the gestures on the page, one at a time, with no slideshow | Done | `first-hour:*` (the first-hour walk, PR 622) |
| 2.4 (C2) | Help describes the gestures as they are now, and follows the reader's own tap setting | Done | `HelpModal.tsx` reads the tap setting from `gesture-scheme.ts`; checked by hand on 13 Dec |
| 2.5 (E4) | A lost connection during a lookup says so and loses nothing | Done | `lookups:networkCutMidLookup`, `probe-life-offline:lookupWhenTheNetworkGoes` |
| 2.6 (E4) | A lost connection during a translation download or a language pack download says so and can be tried again | Done on 14 Dec. A failed download now has Try again on its own message: the language pack's message line and the translation's card at the chapter end. Files that arrived whole are kept, so Try again fetches only the rest | `download-cut:aLanguagePackCutOffSaysSoAndTryAgainDownloadsIt`, `download-cut:aTranslationDownloadCutOffSaysSoAtTheCardAndTryAgainDownloadsIt`, `tests/translation-on-device.test.ts` (a file cut off is never stored) |
| 2.7 (F6) | The installed app opens, reads, marks and practises with no network | Built. Real phone left | `storage:offlineReload`, `probe-life-offline:offlineEveryPlace`; Ane's iPhone, week 2 |
| 2.8 | No screen without a way back, and no wait without an end | Done (14 Dec). The surprise probe counts 0 dead ends in all 40 of its tasks (19 on a phone, 21 on a laptop). It now looks for a way back in 13 places (the word panel, phrase panel, menu, Contents, Text, Vocabulary, a word's page, Practice, Sort, Settings, History, Help and a new chapter) and checks that opening a chapter, reopening the app and going on to the next chapter each end their wait | Surprise probe, "Dead end" count at 0 (`e2e/surprise-probe.e2e.mjs`, `tools/surprise-report.mjs`) |
| 2.9 (C1) | Every sentence a reader sees is plain, normal English with no coined labels | Done, kept by a check | `tools/wording`, run against each PR that changes text (style guide 2.9, `interface-text.md`) |

## 3. It works on every promised device

The promise is iPhone and iPad in Safari, Android phones in Chrome, and Safari, Chrome and Firefox on a Mac (old plan, part 1). Only Chrome is tested automatically.

| # | Must | State | Proof |
|---|---|---|---|
| 3.1 (F5) | iPhone: one-thumb use, turning the phone, adding to the Home Screen and opening from there, right-to-left and vertical books | Built. Real phone left | Ane's iPhone sessions, weeks 2, 4 and 6, using `docs/phone-test-script.md` |
| 3.2 (F9) | Two quick taps on a button do not zoom the page in Safari | Built | `launch-fixes:aQuickSecondTapOnTheSheetIsNotADoubleTapZoom`; Ane's iPhone, week 2 |
| 3.3 (F10) | A phone on its side: the panel, Practice and Vocabulary fit, and turning back keeps the place | Done in the cloud | `landscape:*` (8 tests), `place-events:phoneKeepsThePlaceThroughEveryEvent`; Ane's iPhone for the feel |
| 3.4 (E11) | Typing in a field with a hardware keyboard never marks words in the book | Built | `keyboard:keyboardReachesTheDeskAndTheNoteBox`; iPad simulator with a keyboard (step D3) |
| 3.5 (F1) | Android Chrome: gestures, panels, the on-screen keyboard over fields, opening a file, installing, offline | Still to do: never tested. 14 Dec: the Mac has no Android emulator; it needs Android Studio installed there (Ane's yes) or a real Android phone | Android emulator on the Mac (step D3) |
| 3.6 (F2) | Safari on the Mac: keyboard use (Safari does not Tab to buttons by default), dropping a file, an update with a book open | Built; Ane's check in real Safari left. 14 Dec in WebKit (the engine Safari uses) on the Mac: reading by keyboard (Enter, arrows, 1/2/3, Escape, Space), focus rings on every button with Option+Tab, a dropped book opens, an update with a book open keeps the place and marks (longest pause 0.17 s). Found and fixed: after closing Help with Escape on the start page, Option+Tab reached nothing (PR 873). Left: Ane tries ? then Escape then Option+Tab, drags an .epub from Finder, and marks a word by keyboard in real Safari | The Mac (step D3) |
| 3.7 (F4) | iPad in both orientations, with a finger and a keyboard | Built (Sort and panels have iPad layouts). Real device left | iOS simulator on the Mac (step D3) |
| 3.8 | The main branch passes the full browser suite three runs in a row | Still to do. The nightly run on the Mac was paused on 11 Dec, so full runs are started by hand | `node tools/nightly.mjs` on the Mac, three times (step D1) |

## 4. It keeps its promises and feels steady

These come from the six-week plan's measures. Each lane owns its own.

| # | Must | State | Proof |
|---|---|---|---|
| 4.1 | 0 broken Must-level promises to the reader | In progress (Lane B, 587 promises listed) | B1 promise inventory, walked again in step B8 |
| 4.2 | Numbers agree across screens | Done for the full-size reader (B2, PR 672) | `counts-agree:*`, `tests/numbers-one-source*` |
| 4.3 | The reading place is never lost: turning a page, resizing, changing text size, updating, reopening | Done (C2, PR 838) | `place-events:*` on phone, tablet and laptop, all events at 0 to 0.1 line |
| 4.4 | A button just pressed stays under the finger | Done for the places it covers | `press-in-place:*`, `press-sweep:*`, surprise probe "Moved under the finger" at most 1 px |
| 4.5 | Often-used phone controls sit in the thumb's easy reach | Done for the word panel | `reach:*`; `tools/reach-report.mjs` for the rest (Lane C, step C5) |
| 4.6 (A2 of the six-week plan) | At least 90 % of the words on the first page of every starter book get a fitting definition | Still to do. 14 Dec, all 18 languages recorded from live Wiktionary and judged word by word, fixed (PRs 871, 872, 875, 876, 878, 881) and measured again (before → after): es 90 → 93 %, de 91 → 93 %, fr 87 → 93 %, ru 91 → 92 %, pt 87 → 91 %, nb 89 → 90 %, it 88 → 88 %, sv 83 → 88 %, pl 84 → 86 %, da 81 → 84 %, nl 80 → 83 %, ar 75 → 81 %, tr 79 → 80 %, fi 80 %, hi 78 → 79 %, vi 74 → 75 %, ja 71 %, en 64 %. Six languages meet 90 %. Left: phrases not joined (thread "Carry the Spanish fixes"), Italian and Portuguese words sent to another word by the new form tables, and work specific to ar, ja, vi, hi, en and fi. Ko and zh with the Korean starter thread. Files: /mnt/project-files/first-page-check/14dec/results.md | Language scorecard (Lane A) |
| 4.7 | The start page shows within 1.0 s on a slowed phone | Still to do. Today 1.38 s. On 14 Dec it had slipped to 2.14 s: since 11 Dec the tips had pulled the whole reader into the first download (98 kB became 256 kB). Fixed, and a check now fails if the reader comes back into it. What is left is mostly download time: the page, the stylesheet (51 kB) and the first script (110 kB) take about 1.15 s on the slow network alone | `tools/load-probe.mjs` (Lane C, step C6), `tests/start-page-imports.test.ts` |
| 4.8 (G4) | A last walk of the simulated readers on the release build, with first use as the focus | Still to do. Planned as walk 5, day 25 | Walk 5 report page |

## 5. Launch pieces

| # | Must | State | Proof |
|---|---|---|---|
| 5.1 (H1) | A privacy page that says exactly what leaves the device | Done on 13 Dec. Two sentences were not exact: "only the words you look up go to Wiktionary" (words are also looked up ahead of time, for Practice and for grouping forms) and "no tracking" beside the daily visit count. Help, Settings and the Privacy and Features pages now say "words from your book go to Wiktionary" and name the count. On 14 Dec the Privacy page and Settings, Privacy also name the online voices Listen can use and the app a phone's share sheet hands a backup or sentence to, each marked as only when the reader asks | `tests/app.test.tsx`, `tests/site-pages.test.ts` (the Privacy page lists every service, these two included) |
| 5.2 (H2) | Credits for every source of data, fonts and models, and a licence reviewer's read of `public/forms/NOTICE.txt` | Done (14 Dec). A licence review of every outside part found 7 gaps, all fixed: the full licence texts and notices are now in `public/licences/` (Apache 2.0 for Kiwi, Sudachi and mecab-ko-dic, IPADIC, jieba, lindera, the 8 fonts), the build writes the licences of the bundled packages to `licences/packages.md`, the NOTICE files name every list built into the code, and Help credits the Norwegian expressions, offline translation, every font and the code, with a link to the full list. A lawyer's read is still welcome but not needed for a small release | `tests/licences.test.ts`, `tests/vendored-files.test.ts` |
| 5.3 (H3) | Fair use of Wiktionary: every request names the app, requests go one at a time, and the app pauses after a refusal | Done. The endpoint `rest_v1/page/definition` should be checked once more for a notice that it will be turned off | `lookups:*`; a look at Wikimedia's API notices in the week before launch |
| 5.4 (H4) | Send feedback and Report a problem, from Help and the start page | Done | `tests/site-links.test.tsx` |
| 5.5 (H5) | A version number and a short list of what the release contains | Done on 14 Dec: [`release-notes.md`](release-notes.md) for 2.0.0 in plain English, and Help, Your words, shows "Version 2.0.0" with a Release notes button. Publishing it as a GitHub release is Ane's (part 6) | `tests/release-notes.test.ts` (the notes are headed by the version in `package.json`), `tests/app.test.tsx` (Help names the version and links the notes) |
| 5.6 | The app's name | Only Ane can decide | See part 6 |
| 5.7 | The web address | Only Ane can decide | See part 6 |

## 6. What only Ane can decide or do

| # | What | Why it waits on Ane | By when |
|---|---|---|---|
| 6.1 | **The app's name.** The last list from the naming round (12 Dec) is Brillig, Runcible, Inkhorn, Ignota and Wet Ink, with Inkhorn the one Ane asked to keep an eye on; keeping HiLight is also an option. Domain names still need a check on the Mac | A name is personal, and the readers' test was skipped at Ane's request | Before the web address |
| 6.2 | **The web address.** Stay at `enanae.github.io/hilight/`, or buy a domain. A domain lets the site have its own `robots.txt`; it means changing the address in `index.html`, the sitemap and the visit count together | It costs money and is tied to the name | Week 5 |
| 6.3 | **Three iPhone sessions of about 15 minutes**, weeks 2, 4 and 6, with `docs/phone-test-script.md`. The checks gathered so far: opening from the Home Screen in Norway (1.2), the offline steps (2.7), double-tap zoom (3.2), turning the phone (3.3), the three loss-matrix cells only a phone shows (1.1), backups downloaded in Safari ("If Safari asks, tap Download"), smooth reopening with a long book (PR 834) and no jump in long chapters (PR 474) | Only a real phone shows touch and Safari as they are | Weeks 2, 4, 6 |
| 6.4 | **The Mac awake with Remote Control** on the days of step D3: iOS simulators, the Android emulator, Safari and Firefox, three full browser runs, and the domain check | The cloud has only Chrome | Days 6 and 7 of the plan |
| 6.5 | **Real learners** (optional): who could try the app for an hour (step D4) | Only Ane knows them | Week 3 |
| 6.6 | **Go or no-go** on day 29, from the go/no-go page (step D8) | It is her launch | Day 29 |

Smaller things only Ane's accounts can do: paste the repository's About text and website link on GitHub (the cloud is refused), read Google Search Console's first search words (a reminder is set for 14 Dec), and publish a GitHub release.

## 7. Choices that were marked as waiting

The memory notes listed about twenty choices as "waiting on Ane". Checked one by one on 13 Dec, most had been decided and built days ago, and only the notes were out of date. The rest are closed here, decided by the product owner from the readers' results, or put after launch with a reason.

**Decided and built earlier** (notes corrected): marking names, now Ignore (PRs 195, 209); starting with Sort for readers who know many words (PRs 197, 203); the fresh walkthrough's designs (PRs 202, 205, 216); quick tap-to-mark (PR 211); the 32 familiar words and the second renaming round (PRs 208, 342, 343); where messages appear (PR 223); phrases with no translation (PRs 217, 220); button looks in every theme (PRs 219, 226); the Vocabulary tab (PRs 233 to 264); branding and the style guide (PRs 287, 295, 298); laptop hover (PRs 312, 317); what goes in the word panel (PRs 398, 399, 640, 649); the Choose step in Practice (PR 430); the Context tab of the word page (PR 442); word parts and hanja (PRs 447 to 497); hints for the asked-for form (PR 751); all definitions on the word page (PRs 722, 731); the languages' design questions (PRs 360, 383).

**Closed by the old plan's own later decisions:**

- (A9) The level ring: replaced by the strip of level buttons, and since 10 Dec by the low word panel. Closed.
- (B9) A reader-chosen accent colour: since 7 Dec the accent colours only the keyboard's focus ring (style guide, part 5), so choosing it would change almost nothing. Closed, not built.
- (B11) Warning before a phrase is forgotten: forgetting now has Undo, which the message rules prefer to a question. Closed.
- (E13) A tap near a word: a hold in a gap opens the nearest word (`reading:longPressInAGap`); a plain tap in a gap does nothing on purpose, so a stray tap never marks a word (`reading:fingerTapInAGapChangesNothing`). Closed.
- (A5) A book that declares vertical text opens vertical when vertical reading is on (`reader.ts`). Closed.

**Closed now:**

| Choice | Waiting since | Closed as | Reason |
|---|---|---|---|
| A family link in the low panel ("Same family as chillona") | 10 Dec | After launch, on the Roadmap | It adds a line to the low word panel, which the focus group asked to keep as short as its content, and it was never shown to readers |
| Carry the Spanish fixes to the other 20 languages, after the Norwegian before and after pictures | 11 Dec | Go ahead, in Lane A | The Norwegian part is merged and measured; Ane can still comment on the pictures in `/mnt/project-files/before-after/norwegian/` |
| Words or icons as the start page's sample (variant B) | 7 Dec | Keep the words, as built | It was offered as optional, and what Ane did not comment on stays |
| The Korean book's "Something went wrong" | 8 Dec | Closed until it happens again | It could not be made to happen in Chrome, WebKit or the simulator; since PR 457 the message says what failed |
| Dependency updates (Dependabot PRs 665 and 666) | 10 Dec | Lane D merges them once the tests pass on them | Small version bumps; no checks have run on them yet |

**Still open, not stale:** making Practice sessions easy to target (13 Dec; the product owner picked a design, stories come next); whether all 21 languages are listed alike or in two groups (decided on day 29 from the language scorecard); the app's name and web address (part 6).

## Should

| # | Should | State |
|---|---|---|
| S1 (B2, B3) | `design.md` and the manifest colours match the style guide and tokens | Check in step D6 |
| S2 (C3) | A README for readers first | Done (PRs 315, 318, 319) |
| S3 (D4) | Empty states say what to do | Done for Vocabulary, Practice and Sort (`probe-rare-empty:*`) |
| S4 (E5) | 320 px wide, 200 % zoom, the largest text size | Done in the cloud (`fit:*`, `probe-life-sizes:*`) |
| S5 (F3) | Firefox on the Mac | Step D3 |
| S6 (G2, G3) | Long sessions, mistakes and interruptions | Done by walks R20 and the life-over-time probes (`probe-life-*`); walk 3 repeats it on day 15 |
| S7 (H5) | Old branches tidied: the repository has about 370 branches, most from finished threads | Step D6; deleting them needs Ane's yes |
| S8 (H6) | Tests that fail only under load made steady | Lane D, ongoing |
| S9 (H7) | A public roadmap page | Done as the Features page's "Coming later" list; check that it is up to date in step D6 |
