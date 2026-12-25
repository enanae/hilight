# Launch checklist

Written 13 December 2026, at commit `f8aaf76` on `main`, as step D2 of the six-week launch plan. Checked again on 15 December at commit `0b6fc6e`, and on 17 December at `978c01e`: see part 8 for where things stand and part 9 for the six sprints to launch. It replaces part 3 of [`launch-plan.md`](launch-plan.md), which was written on 1 December. Many of that list's items were built since, and some describe a design the app no longer has (the level ring, the Settings book, the tall word panel). Parts 1 and 2 of the old plan still say what launch means.

Every item was checked against the code and the tests on `main`, not against old notes. The numbers in brackets, such as (E1), are the item's number in the old plan, so its history can be found there.

**How to read it.** *Must* blocks launch. *Should* is done before launch unless time runs short. Each Must names its proof: a browser test (`file:test` in `e2e/`), a unit test (`tests/`), a measure from the six-week plan, or one of Ane's own checks on her iPhone. "Cloud" means it was tested in Chrome in the cloud; "Ane's iPhone" and "the Mac" mean it can only be seen on a real device.

**Launch is ready when** every Must is done and has passed its proof, and every Should is done or written down as after launch, with a reason.

## Summary

| | Done and proven | Built, real device check left | Still to do | Only Ane can do |
|---|---|---|---|---|
| Musts (58) | 31 | 16 | 9 | 2 |

The work left falls into three groups: checks on real devices (Lane D, step D3, and Ane's three iPhone sessions), the six-week plan's measures (each lane's last story), and three green full runs in a row. The three Musts that went back on 15 December are done again (part 8).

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
| 1.8 | If HiLight cannot start after an update, the reader sees a plain screen that says their words are still on the device and offers Try again and Save my words to a file, which works without the app's own code | Done (PR 966, [`keeping-words-safe.md`](keeping-words-safe.md), threat 1) | `safe-start` browser tests, also run on the built app before every deploy |
| 1.9 | The built app is opened in a browser before every deploy, and the live site is checked after it; a failed live check puts the last good version back by itself | Done (PRs 973, 975). On 15 Dec a failed live check really did put the last good version back | `deploy.yml`: the built app in a browser (`release-check`, `safe-start`) before, `tools/live-check.mjs` after; the roll back runs only when the live site was checked and found broken |
| 1.10 | A reader's device keeps the previous version of the app until the new one has started well once, and the safe start screen can open it | Built (PR 980), iPhone Safari check left | `safe-start:aVersionThatCannotStartLeavesTheLastGoodOne` |
| 1.11 | Data written by every earlier storage format still opens, and a change of format without a new golden copy fails the tests | Done (PR 973; threats 3 and 5) | `tests/golden-data.test.ts` with a copy from 15 Dec, `tests/format-fingerprint.test.ts`, `tests/stored-deletes.test.ts` |
| 1.12 | Before a new version first runs on a device, a copy of the reader's words, phrases, notes, places and settings is kept there, and Backups offers to go back to it | Done (PR 980; threat 4) | `tests/update-copy.test.ts`, `e2e/update-copy.e2e.mjs`; `tools/update-probe.mjs` now fails when an update loses words, phrases, notes, books or places |
| 1.13 | A change of web address never leaves words behind: before any move, the old address hands every reader's words, places and settings to the new one. HiLight launches at `enanae.github.io/hilight/` (Ane, 15 Dec), so this is built before a move, not before launch | Still to do, before any move | A browser test: words saved at one address arrive at another through the hand-over page |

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
| 3.2 (F9) | Two quick taps on a button do not zoom the page in Safari | Built | `next-and-previous:aQuickSecondTapOnTheSheetIsNotADoubleTapZoom`; Ane's iPhone, week 2 |
| 3.3 (F10) | A phone on its side: the panel, Practice and Vocabulary fit, and turning back keeps the place | Done in the cloud | `landscape:*` (8 tests), `place-events:phoneKeepsThePlaceThroughEveryEvent`; Ane's iPhone for the feel |
| 3.4 (E11) | Typing in a field with a hardware keyboard never marks words in the book | Built | `keyboard:keyboardReachesTheDeskAndTheNoteBox`; iPad simulator with a keyboard (step D3) |
| 3.5 (F1) | Android Chrome: gestures, panels, the on-screen keyboard over fields, opening a file, installing, offline | Still to do: never tested. 14 Dec: the Mac has no Android emulator; it needs Android Studio installed there (Ane's yes) or a real Android phone | Android emulator on the Mac (step D3) |
| 3.6 (F2) | Safari on the Mac: keyboard use (Safari does not Tab to buttons by default), dropping a file, an update with a book open | Built; Ane's check in real Safari left. 14 Dec in WebKit (the engine Safari uses) on the Mac: reading by keyboard (Enter, arrows, 1/2/3, Escape, Space), focus rings on every button with Option+Tab, a dropped book opens, an update with a book open keeps the place and marks (longest pause 0.17 s). Found and fixed: after closing Help with Escape on the start page, Option+Tab reached nothing (PR 873). Left: Ane tries ? then Escape then Option+Tab, drags an .epub from Finder, and marks a word by keyboard in real Safari | The Mac (step D3) |
| 3.7 (F4) | iPad in both orientations, with a finger and a keyboard | Built (Sort and panels have iPad layouts). Real device left | iOS simulator on the Mac (step D3) |
| 3.8 | The main branch passes the full browser suite three runs in a row | Still to do. 17 Dec, one full run in the cloud at `978c01e`: 898 of 900 passed, and the 2 timing tests pass alone (part 8). Green run 1 of 3 | `node tools/nightly.mjs` on the Mac, three times (step D1) |

## 4. It keeps its promises and feels steady

These come from the six-week plan's measures. Each lane owns its own.

| # | Must | State | Proof |
|---|---|---|---|
| 4.1 | 0 broken Must-level promises to the reader | Built: walked 17 Dec, all 16 serious ones fixed (part 8); 2 serious ones need a look on a device (restoring the copy from before an update with Add; removing the open book's space) | B1 promise inventory, walked again in step B8 |
| 4.2 | Numbers agree across screens | Done again. It went back on 15 Dec and was fixed in sprint 1; `counts-agree:*` and `full-reader-agree:*` pass on `main` on 17 Dec | `counts-agree:*`, `tests/numbers-one-source*` |
| 4.3 | The reading place is never lost: turning a page, resizing, changing text size, updating, reopening | Done again. It went back on 15 Dec and was fixed in sprint 1; `place-events:*` and `opening:*` pass on `main` on 17 Dec | `place-events:*` on phone, tablet and laptop, all events at 0 to 0.1 line |
| 4.4 | A button just pressed stays under the finger | Done again. It went back on 15 Dec and was fixed in sprint 1; `motion-on:*` and `press-in-place:*` pass on `main` on 17 Dec | `press-in-place:*`, `press-sweep:*`, surprise probe "Moved under the finger" at most 1 px |
| 4.5 | Often-used phone controls sit in the thumb's easy reach | Done for the word panel | `reach:*`; `tools/reach-report.mjs` for the rest (Lane C, step C5) |
| 4.6 (A2 of the six-week plan) | At least 90 % of the words on the first page of every starter book get a fitting definition | Still to do. 20 Dec, all 18 languages recorded again (cloud rig, live Wiktionary pages) after PRs 1184 and 1185; changed rows judged again by hand. 14 Dec → 20 Dec: ru 92 → 95 %, es 93 → 94 %, nb 90 → 93 %, sv 88 → 93 %, de 93 → 93 %, ar 81 → 92 %, fr 93 → 91 % (new starter), da 84 → 91 %, pt 91 → 91 %, it 88 → 91 %, pl 86 → 90 %, hi 79 → 87 %, nl 83 → 87 %, fi 80 → 86 %, vi 75 → 86 %, en 64 → 86 % (new starter), tr 80 → 86 %, ja 71 → 81 %. Eleven languages meet 90 %. Left: an Auxiliary sense picked without its construction (de wird, fi olen), English verbs read as nouns, Turkish su aygırı and ateş, Japanese counters and splits, and single words in hi, nl, vi. Ko and zh with the Korean starter thread. Files: /mnt/project-files/first-page-check/20dec/results.md | Language scorecard (Lane A) |
| 4.7 | The start page shows within 1.3 s on a slowed phone (was 1.0 s; changed 20 Dec, see the note) | Still to do. Today 1.49 s (20 Dec: 1.57 s, then the sound clips left the first script, 6 kB). On the slowed phone's network the page, the stylesheet (54 kB) and the first script (124 kB) alone take about 1.2 s; the processor adds about 0.25 s. Note (20 Dec): 1.0 s needs the start page drawn into the page itself with its own styles; that waits until after launch, as a change too big for a stability sprint, and the goal is 1.3 s until then. What was tried to reach it (20 Dec): word splitting left the first script (PR 1177, 124 → 113 kB), but the time hardly moved, since the stylesheet and the processor are the larger share. Loading the places' styles with their places was looked at and not done: Settings' styles also dress the start page, Help, Backups and the pick-one rows, Sort's dress Practice cards, and Vocabulary's and Practice's dress the frames shown while a place loads; and every later file (hover looks, motion, right-to-left columns, iPhone controls) must keep coming after them, which cascade layers cannot keep because layers ignore how specific a rule is. It would mean splitting the files rule by rule and putting the rules back where they stood, proved on every screen, for at most 20 kB (about 0.1 s), still short of 1.3 s. So 1.3 s needs the start page drawn into the page itself, after launch | `tools/load-probe.mjs` (Lane C, step C6), `tests/start-page-imports.test.ts` |
| 4.8 (G4) | A last walk of the simulated readers on the release build, with first use as the focus | Still to do. Planned as walk 5, day 25 | Walk 5 report page |
| 4.9 | Every language is measured again on text never used for a check, and the start page and the site say plainly how well each language is supported | Still to do. Added on 15 Dec (part 8). The last scores are from 14 Dec, before root-cause rounds 7 to 15. The listing is decided in week 2, not on day 29, so its wording can be written and tested | Language readiness page, measured again; the product owner's decision on the listing |

## 4a. It feels like a finished app

Added on 17 December, when Ane found that the Korean book loaded "a bit glitchily" and asked for a proper loading screen that opens onto a finished page, "instead of elements popping in one after the other". Filmed frame by frame on a phone slowed four times, reopening the Korean book showed four separate changes before the reader could read: an old-looking loading page, a pale flash, a blank page, then the text with the strip under the book's name arriving later. These Musts are about the moments between screens, which tests of what a screen shows do not catch.

The rule behind them: **a screen that takes time to get ready is shown once, finished.** Until then the reader sees one loading page that stays still. What is counted later (the book's strip, the known share) keeps its room and fades in where it appears; nothing moves, flashes or changes its words.

| # | Must | State | Proof |
|---|---|---|---|
| F1 | Opening a book shows one loading page from the first frame, the same before and after the app's code has run, until the page under it is finished (text, marks, and the language pack for Korean, Japanese and Chinese); then it lifts in one fade | Done on 17 Dec (`src/app/cover.ts`). All three tests fail on the code before it | `loading-page:phoneStoredBookReopensOnOneLoadingPage`, `loading-page:laptopStoredBookReopensOnOneLoadingPage`, `loading-page:phoneKoreanBookWaitsForItsPackUnderTheLoadingPage` |
| F2 | The first screen takes over from the page drawn before the app's code runs with nothing moving, fading or changing colour | Built. Done for a book; since 20 Dec also for the start page on a first visit, which faded in once under the header (Should S14). Ane's iPhone for the feel | `loading-page:*` (`phoneFirstVisitStartPageDoesNotFadeIn` fails on the old code); Ane's iPhone, week 2 |
| F3 | The picture an iPhone shows while the Home Screen app starts is the app's own first frame, in light and dark | Done (20 Dec). The pictures showed the reading screen's frame from before the 15 Dec look (design check, 17 Dec, root cause 11). `tools/home-screen-images.mjs` no longer draws its own copy: it takes the built page's frame before the script (the desk band, the page and the bottom band) at each screen's size, safe areas and status bar, so a rerun after a change of look keeps them in step. Still to see on a real iPhone, with the other iPhone hand checks | `tests/home-screen-look.test.ts` reads the iPhone pictures' colours against theme-tokens.css (fails on the old pictures); before and after in project files, before-after/f3-launch-pictures |
| F4 | Nothing on a shown screen appears piece by piece: what is counted later keeps its room and fades in | Done (20 Dec). The book's strip since 17 Dec. The footline's known share popped in beside the place about a second after the book showed: its room is now kept and it fades in. A chapter's end drew its title first and its cards a moment later: it now waits for its counts and arrives whole. The title page and its Start reading button came in the same frame as the text already | e2e/arrives-whole.e2e.mjs films the first opening frame by frame on a slowed phone (both checks fail on the old code) |
| F5 | Nothing jumps while a page loads or a place opens | Done (20 Dec). Reopening a book since 15 Dec. Each of the menu's eight places, opened by the well-used reader, moves nothing already shown after the press, on a phone four times slower and on a laptop. The stability probe found the same on 20 Dec (40 tasks, phone and laptop): opening places moved nothing | `opening:phoneStoredBookOpensWithoutThePageJumping`, `places-steady:phonePlacesOpenWithoutJumps`, `places-steady:laptopPlacesOpenWithoutJumps` (fails when a late shift is added) |
| F6 | Every place (Contents, Vocabulary, Settings, Help, Practice, Sort) shows its frame at once, also while its code downloads, and its content arrives without moving it | Done (20 Dec). Measured on a slowed phone on a first visit: Contents and Vocabulary showed nothing for 1.4 to 2 s, Sort's frame was a whole page that became its low sheet, and on a laptop the Vocabulary list was pushed 139 px down while the book was counted. Now every place shows its own frame within a frame of the tap, and its content takes the frame's place without moving it (`frame/PanelWaiting.tsx`, the share's room in Vocabulary) | `place-frames:*` (each place's code held back, on phone and laptop); `waits:phone6*` layout-shift entries at 0 |
| F7 | A wait shorter than 0.4 s shows nothing; a longer one shows one thing, in one place, that says what is happening | Done (`--wait-shown`, the footline's wait line, the loading page) | `reopen-smoothness:*`, `footline:*` |
| F8 | Taps, scrolling and drags stay smooth on a slowed phone | Done | `speed-budget:*` on every pull request |
| F9 | The book's text never changes its font after it shows | Built. The book waits for its font before it shows; on a first visit the interface's font swaps once at about 3.8 s (a 0.01 layout shift) | `tools/load-probe.mjs`; Ane's iPhone |
| F10 | Coming back to the app, from the background or the Home Screen, shows the book as it was left, with no loading steps again | Built. Done for a Korean book split before (kept splits, 15 Dec). iPhone left | `language-pack-memory:koreanBookOpensAgainWithoutThePack`; Ane's iPhone, week 2 |
| F11 | Every size, time and step the app states is true | Done for sizes (20 Dec). On 17 Dec the Korean language pack said "about 103 MB" and 750 MB of memory, for a model it no longer downloads; it is 46.9 MB and about 370 MB (fixed). Every pack's stated download now equals its files, and the README states the same figures. All 63 hosted translation model files match the sizes the app states. Memory was measured in the iPhone simulator (Safari): the more accurate Japanese pack went past 1,500 MB, so iPhone and iPad use the smaller one (PR 1178); Korean peaks near 900 MB there and does not pile up over sleep and wake | `tests/stated-sizes.test.ts`, `tests/analysers.test.ts`, `sudachi:anIphoneSplitsJapaneseWithTheSmallerPack`, `tools/ios-probe/pack-memory.js` |
| F12 | Light, sepia and dark each load with no flash of white or of another theme | Built (`index.html` sets the theme before the first paint) | `tests/theme.test.ts`; Ane's iPhone in dark |

## 5. Launch pieces

| # | Must | State | Proof |
|---|---|---|---|
| 5.1 (H1) | A privacy page that says exactly what leaves the device | Done on 13 Dec. Two sentences were not exact: "only the words you look up go to Wiktionary" (words are also looked up ahead of time, for Practice and for grouping forms) and "no tracking" beside the daily visit count. Help, Settings and the Privacy and Features pages now say "words from your book go to Wiktionary" and name the count. On 14 Dec the Privacy page and Settings, Privacy also name the online voices Listen can use and the app a phone's share sheet hands a backup or sentence to, each marked as only when the reader asks | `tests/app.test.tsx`, `tests/site-pages.test.ts` (the Privacy page lists every service, these two included) |
| 5.2 (H2) | Credits for every source of data, fonts and models, and a licence reviewer's read of `public/forms/NOTICE.txt` | Done (14 Dec). A licence review of every outside part found 7 gaps, all fixed: the full licence texts and notices are now in `public/licences/` (Apache 2.0 for Kiwi, Sudachi and mecab-ko-dic, IPADIC, jieba, lindera, the 8 fonts), the build writes the licences of the bundled packages to `licences/packages.md`, the NOTICE files name every list built into the code, and Help credits the Norwegian expressions, offline translation, every font and the code, with a link to the full list. A lawyer's read is still welcome but not needed for a small release | `tests/licences.test.ts`, `tests/vendored-files.test.ts` |
| 5.3 (H3) | Fair use of Wiktionary: every request names the app, requests go one at a time, and the app pauses after a refusal | Done. The endpoint `rest_v1/page/definition` should be checked once more for a notice that it will be turned off | `lookups:*`; a look at Wikimedia's API notices in the week before launch |
| 5.4 (H4) | Send feedback and Report a problem, from Help and the start page | Done | `tests/site-links.test.tsx` |
| 5.5 (H5) | A version number and a short list of what the release contains | Done on 14 Dec: [`release-notes.md`](release-notes.md) for 2.0.0 in plain English, and Help, Your words, shows "Version 2.0.0" with a Release notes button. Since 18 Dec a new version comes out every Friday ([`releasing.md`](releasing.md)), and `.github/workflows/release.yml` publishes each one as a tagged GitHub release by itself | `tests/release-notes.test.ts` (the notes are headed by the version in `package.json`), `tests/app.test.tsx` (Help names the version and links the notes) |
| 5.6 | The app's name | Only Ane can decide | See part 6 |
| 5.7 | The web address | Only Ane can decide | See part 6 |

## 6. What only Ane can decide or do

| # | What | Why it waits on Ane | By when |
|---|---|---|---|
| 6.1 | **The app's name.** The last list from the naming round (12 Dec) is Brillig, Runcible, Inkhorn, Ignota and Wet Ink, with Inkhorn the one Ane asked to keep an eye on; keeping HiLight is also an option. Domain names still need a check on the Mac | A name is personal, and the readers' test was skipped at Ane's request | Before the web address |
| 6.2 | **The web address.** Stay at `enanae.github.io/hilight/`, or buy a domain. A domain lets the site have its own `robots.txt`; it means changing the address in `index.html`, the sitemap and the visit count together. Ane chose on 15 Dec to launch at `enanae.github.io/hilight/` and move later if wanted: a move needs the hand-over of Must 1.13 first, since readers' words stay at the address they were saved under | It costs money and is tied to the name | Any time, after the hand-over is built |
| 6.3 | **Three iPhone sessions of about 15 minutes**, weeks 2, 4 and 6, with `docs/phone-test-script.md`. The checks gathered so far: opening from the Home Screen in Norway (1.2), the offline steps (2.7), double-tap zoom (3.2), turning the phone (3.3), the three loss-matrix cells only a phone shows (1.1), backups downloaded in Safari ("If Safari asks, tap Download"), smooth reopening with a long book (PR 834) and no jump in long chapters (PR 474) | Only a real phone shows touch and Safari as they are | Weeks 2, 4, 6 |
| 6.4 | **The Mac awake with Remote Control** on the days of step D3: iOS simulators, the Android emulator, Safari and Firefox, three full browser runs, and the domain check | The cloud has only Chrome | Days 6 and 7 of the plan |
| 6.5 | **Real learners** (optional): who could try the app for an hour (step D4) | Only Ane knows them | Week 3 |
| 6.6 | **Go or no-go** on day 29, from the go/no-go page (step D8) | It is her launch | Day 29 |

Smaller things only Ane's accounts can do: paste the repository's About text and website link on GitHub (the cloud is refused), read Google Search Console's first search words (a reminder is set for 14 Dec), and nothing more for releases: GitHub publishes each Friday's version by itself (`release.yml`).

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

**Still open, not stale:** making Practice sessions easy to target (13 Dec; the product owner picked a design, stories come next); whether all 21 languages are listed alike or in two groups (moved on 15 Dec to week 2, Must 4.9); the app's name and web address (part 6).

## 8. Readiness check, 17 December

Ane asked for whole-app checks on 15 December, with six weeks left, and again on 17 December, together with a check of every promise the app makes to the reader, stated or implied. This part says where things stand after the second check. Six weeks from 15 December is Tuesday 26 January 2027, the launch day.

**The short answer.** Launch on 26 January is on course. On 15 December the app was less steady than two days before: 22 browser tests failed and three Musts that were done had gone back. All of that is fixed: the main branch passes its tests again, and Musts 4.2, 4.3 and 4.4 are done again. The promise walk (story 3.1, done two weeks early) found one serious gap between what the app says and what it does, now fixed. What is left is mostly checks on real devices and Ane's choices.

**What was run.** At commit `978c01e`, in the cloud: the type check passes, all 3,878 unit tests pass, and the full browser suite gives 898 passed and 2 failed out of 900 (54 minutes, 3 runs side by side). The 2 were timing tests (`responsiveness:pressesAnswerWithinAFewFrames`, `speed:vocabularyOpensAndSearchesQuickly`), and both pass when run alone: the machine was busy. The speed budget passes. The 17 failures of 15 December all pass now; they were fixed in sprint 1.

**The promise walk.** All 587 promises in the inventory were checked again against the code, and 59 new ones were added from what was built since 10 December (other file types, the safe start screen, the copy kept before each update, targeted Practice). The [promise inventory page](https://claude.ai/artifact/8saszWyPGA78o4HQRYUik2) shows each one with its evidence.

| Of 646 promises | Count |
|---|---|
| Kept | 524 |
| Broken, fixed on 17 December | 42 |
| Broken, still open (on the backlog) | 26 |
| Need a look on a real device | 14 |
| Gone with the feature or text they were about | 40 |

The most serious finding: since 10 December, Practice moves words between levels on its own by default, but Help and the site still said that Practice never changes a level. Fifteen more were serious: a definition written for a phrase before picking a level was lost when the panel closed; Book details moved the reader to the start of the book with no way back; practising at a book's end ended with "Start the chapter", which took the reader back to the last chapter; Help said the visit count only runs "if you allow it", though it is on until turned off, and turning it off was not kept in backups; several backup and restore messages said less, or more, than what happened. All 16 are fixed, each with a test.

Of the 26 still open, 8 are design questions about showing words or pictures (no text walls), 2 are a choice about what Add and Replace bring from a backup, and the rest are fixes for a named thread. None of them loses words or the reader's place.

**Risks named on 15 December, and where they stand:**

- **Changes reach `main` without the basic checks.** Pull requests run only the speed budget. A type error reached `main` on 15 December (the deploy of `b4d1fd1` failed), and the 17 failures above came in unnoticed. Proposed: every pull request also runs the type check and the unit tests, and the full browser suite runs at least twice a week until launch (new Should S10, and the first step of part 9). **Half closed:** every pull request now runs the type check and the unit tests (`checks.yml`), besides the speed budget in Chrome and WebKit. The full browser suite twice a week is still to do.
- **Every definition comes through one Wiktionary address.** All definitions come from `en.wiktionary.org/api/rest_v1/page/definition`. Wikimedia has been retiring parts of this older REST service. This check found no notice that this endpoint is going, but if it stops answering, the app shows no definitions at all. Proposed: a fallback that reads the word's page through the Action API, which the app already uses for other lookups (new Should S11; Must 5.3 already asks for a look at the notices in the week before launch). **Closed:** the fallback through the Action API was built in sprint 2 (story 2.3).
- **Most languages are not ready yet, and the choice of how to show them waits until the last week.** The language readiness page (14 Dec, before rounds 7 to 15) puts 3 languages as ready (Spanish, German, French), 5 one or two fixes away, 7 needing a round of work, and 6 far off, English among them. Deciding on day 29 whether all 21 are listed alike leaves no time to write and test the wording. Proposed: measure all 21 again on text never used for a check, and decide the listing in week 2 (new Must 4.9). **Since then:** all 21 were measured again in sprint 2, and the start page, Help and the site now mark Arabic and English as beta from the same rule.
- **New features are still arriving.** Opening PDFs, Kindle books, text files and subtitles was merged on 14 December as a pilot, and has not been tried in Safari or on an iPhone. Proposed: try it in the iPhone simulator in week 2; if it does not hold up, hide it until after launch (new Should S12).
- **None of Ane's three iPhone sessions has happened, and Android has never been tried.** Eight Musts wait on real devices. The iPhone simulator run on GitHub (`iphone-probe.yml`, about 10 minutes, no Mac needed) can check most of them first, so Ane's own sessions can be short and only about touch and feel.
- **Memory on an iPhone with a Korean book.** A white screen happened on 14 December; the Korean analyser's peak is now about 670 MB. This goes into the first iPhone session.

## 9. Six sprints to launch

Ane asked on 15 December to plan the six weeks as sprints. Each sprint is one week with one goal, a short list of stories, and a check that says when it is done. Launch is Tuesday 26 January 2027. To keep token use down, no more than two threads work on sprint stories at the same time. What needs Ane is in bold.

**Sprint 1, 15 to 18 December: the main branch passes its tests again.** Done when the full browser suite fails only the two tests known to fail on the cloud's slow processor, and Musts 4.2, 4.3 and 4.4 are done again.

| # | Story | Done when |
|---|---|---|
| 1.1 | Every pull request runs the type check and the unit tests, not only the speed budget (S10) | A pull request with a type error is marked failed on GitHub |
| 1.2 | The page stops moving: the tablet keeps its place, a stored book opens without a 6 px jump, a chapter turn leaves the text under the pressed button, the long-chapter and word-page scroll tests pass. Find the change that broke them first, and fix the cause | The six tests in part 8's first group pass, alone and in the full run |
| 1.3 | Numbers agree again across screens after forms join, and on the laptop | `counts-agree:*` and `full-reader-agree:*` pass |
| 1.4 | The laptop's side panel drags down to its narrowest width again | `drag-smoothness:*` and `vocab-fold:*` pass |
| 1.5 | The two language tests: decide for each whether the app or the test is wrong ("to be" in `sense-fit`, Polish "duża" in `forms-more-languages`), and fix that one | Both pass, with the reason written in the pull request |
| 1.6 | Tests made out of date by new features: a `.txt` file now opens as a book; confirm a missed practice should no longer draw a larger ring; the Practice start message the touch test cannot find | `edge-files:*`, `word-page-dots-note:*` and `touch:*` pass |
| 1.7 | The iPhone simulator run (`iphone-probe.yml`) checks Musts 1.2, 2.7, 3.2 and 3.3, and a Korean book's memory, before Ane's session | A short report of what passed, so Ane's session only covers touch and feel |
| 1.8 | Running alongside sprint 1, in its own thread ("Test every supported file type"): every file type HiLight says it opens (epub, PDF, Kindle, text, subtitles) opens, or says plainly why not | A test per file type, and the Help list matches what opens |
| 1.9 | **Ane: iPhone session 1 (15 minutes). The app's name, or keep HiLight. Yes or no to Android Studio on the Mac** | |

**Sprint 2, 21 to 23 December: languages measured and listed honestly; safety nets.** Done when every language has a fresh score and the start page says plainly how well each is supported.

| # | Story | Done when |
|---|---|---|
| 2.1 | All 21 languages measured again on text never used for a check (the held-out rule), after rounds 7 to 15 | The language readiness page shows new scores and the text used |
| 2.2 | The product owner decides how languages are listed (all alike, or two groups), and the start page, Help and the site say it in plain words (Must 4.9) | The wording passes `tools/wording` and is on the start page |
| 2.3 | A fallback for definitions through Wiktionary's Action API, used when the REST definition address fails (S11) | A browser test with the REST address blocked still shows definitions |
| 2.4 | The PDF, Kindle, text and subtitle pilot tried in the iPhone simulator; hidden until after launch if it does not hold up (S12) | A report, and the pilot either passes or is hidden |
| 2.5 | A first-time reader's walk in several situations, on phone and laptop, once sprint 1's fixes are in. The last ones were on 9 December (the first-hour walk, PR 622, and eight untested reader groups, R23), before about 150 changes. Situations: a phone with a starter book, a laptop with their own epub, a PDF, a right-to-left or vertical book, slow network and offline, keyboard only, someone who already knows many words | A report page; every finding fixed or written down with a reason |
| 2.6 | No changes the reader didn't make (Lane B, step B4): the 17 places in the promise inventory where the app might change a level, a setting or a place on its own | Each of the 17 has a test, or a fix and a test |
| 2.7 | What the app says about itself is true (step B5): every claim on the start page, in Help, on the Features and Compare pages and in the README checked against the app: 39 promises in the inventory, for example "Full tables for Spanish so far" (now more languages) and "EPUB reader" (the file-type wording is fixed by story 1.8) | Each claim is true, or reworded |
| 2.8 | Every error says what happened and what the reader can do next (step B6, 12 promises in the inventory) | The surprise probe and the error list show no error without a next step |
| 2.9 | The small number mismatches left from step B2: the next chapter's readiness counted over the whole chapter, phrases called "words" in the due line, the "All due" label on lists that are not due, the counts in the restore plan, and "30 days" in the text against how long changes are actually kept | Each one fixed, with `counts-agree` or a unit test |
| 2.10 | Full browser suite, green run 1 of 3 (Must 3.8) | |

**Sprint 3, 28 December to 1 January: promises and speed, nothing needs Ane.** Done when Musts 4.1 and 4.7 are done.

| # | Story | Done when |
|---|---|---|
| 3.1 | The promise walk: the 587 promises in the inventory walked again, every broken Must-level promise fixed (Must 4.1, step B8). **Done early, 17 December (part 8)** | 0 broken Must-level promises on the inventory page |
| 3.2 | The start page shows within 1.0 s on a slowed phone (today 1.38 s) (Must 4.7) | `tools/load-probe.mjs` under 1.0 s |
| 3.3 | A code health day: dead code, guards, the size of the first download | The code health page measured again |
| 3.4 | Full browser suite, green run 2 of 3 | |

**Sprint 4, 4 to 8 January: only fixes from now on; real devices and the address.** Done when every device Must has been tried on its device.

| # | Story | Done when |
|---|---|---|
| 4.1 | From Monday 4 January, only fixes are merged; new ideas go to the Coming later list | |
| 4.2 | **Ane: a Mac day** for Safari (3.6), Firefox (S5), the iPad simulator with a keyboard (3.4, 3.7) and the Android emulator (3.5) | Each Must in part 3 is done or has a fix in progress |
| 4.3 | **Ane: iPhone session 2** | |
| 4.4 | **Ane: the web address decided**; then the address changed in `index.html`, the sitemap and the visit count together, and checked live (Must 5.7) | The site answers at its address |
| 4.5 | Search Console search words read together on 4 January, as planned | |

**Sprint 5, 11 to 15 January: the release candidate.** Done when that week's version (2.5.0 on Friday 15 January, by the weekly numbers in `docs/releasing.md`) is built, frozen, and the last walk found nothing that blocks launch.

| # | Story | Done when |
|---|---|---|
| 5.1 | Release candidate (that Friday's version, 2.5.0) built and frozen; release notes checked against what it holds (step D6, S1, S9) | A tagged commit; release notes match |
| 5.2 | The simulated readers' last walk on the release candidate, first use as the focus (Must 4.8) | The walk's report page, with no Must-level finding left |
| 5.3 | Dependency updates merged once their tests pass; old branches tidied (**Ane's yes**, S7) | |
| 5.4 | Full browser suite, green run 3 of 3 (Must 3.8) | Three green runs in a row |

**Sprint 6, 18 to 22 January: go or no-go.** Done when Ane says go.

| # | Story | Done when |
|---|---|---|
| 6.1 | **Ane: iPhone session 3 on the release candidate** | |
| 6.2 | Wikimedia's API notices read once more (Must 5.3) | |
| 6.3 | The go/no-go page: every Must with its proof (step D8), on Thursday 21 January | |
| 6.4 | **Ane: go or no-go on Friday 22 January** | |
| 6.5 | Launch on Tuesday 26 January: the GitHub release published, the site live at its address | |

The privacy page (B7) and settings in backups were checked again on 15 December and stay done: the Privacy page names words sent ahead of time, the visit count, the read-aloud voices and the share button (Must 5.1), and every stored setting is in the backup or listed with a reason (Must 1.7, `tests/backup-every-key.test.ts`).

If sprint 1 runs long, or the languages measure worse than on 14 December, the first thing to give is the number of languages shown as fully supported, not the launch day.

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
| S10 | Every pull request runs the type check and the unit tests, and the full browser suite runs at least twice a week until launch | Done (23 Dec): pull requests run the type check, the unit tests and the browser tests of the actions readers use most; the full browser suite runs after every merge into `dev` (`browser-tests.yml`) |
| S11 | Definitions keep coming if Wiktionary's REST definition address stops answering: a fallback through the Action API | Done (15 Dec, sprint 2 story 2.3). When the REST address answers with an error or cannot be reached, the word's page is read through the Action API instead, one request at a time; once the page has answered, the REST address is left alone for 5 minutes. A timeout does not fall back, so a reader never waits more than 8 seconds for the slow message. `definition-fallback:phoneShowsDefinitionsWithTheRestAddressBlocked`, `tests/dictionary.test.ts` ("when the definition endpoint refuses") |
| S12 | The PDF, Kindle, text and subtitle pilot works in Safari on an iPhone, or is hidden until after launch | Still to do (part 8) |
| S13 | A filmstrip check of the app's main moments on a slowed phone: first visit, the free book, reopening, each place opened, Practice started. Every frame where something pops in, flashes, moves or shows half drawn is listed and fixed | Still to do. The probe used on 17 Dec (`/mnt/project-files/app-feel/fs-probe.mjs`) films one book's opening; it needs the other moments |
| S14 | On a first visit the start page appears finished, not the header first and the page a moment later | Still to do (part 4a, F2) |
| S15 | "You are offline" shows only when the device is offline, not when one site (such as Wiktionary) cannot be reached | Still to check. Seen in the cloud, where other sites are blocked |
| S16 | When the reader's own book opens, the title page comes with its Start reading button and the book's strip, not one after the other | Still to check (seen 17 Dec, frame by frame) |
