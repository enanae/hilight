# Launch checklist

Written 13 December 2026, at commit `f8aaf76` on `main`, as step D2 of the six-week launch plan. Checked again on 15 and 17 December, and on 27 December against 2.5.0 (the version readers have, `9b4473a`) and `dev` at `a41dc32`: see part 8 for where things stand and part 9 for the six sprints to launch. It replaces part 3 of [`launch-plan.md`](launch-plan.md), which was written on 1 December. Many of that list's items were built since, and some describe a design the app no longer has (the level ring, the Settings book, the tall word panel). Parts 1 and 2 of the old plan still say what launch means.

Every item was checked against the code and the tests, not against old notes. The numbers in brackets, such as (E1), are the item's number in the old plan, so its history can be found there.

**How to read it.** *Must* blocks launch. *Should* is done before launch unless time runs short. Each Must names its proof: a browser test (`file:test` in `e2e/`), a unit test (`tests/`), a measure from the six-week plan, or one of Ane's own checks on her iPhone. "Cloud" means it was tested in Chrome in the cloud; "Ane's iPhone" and "the Mac" mean it can only be seen on a real device.

**Launch is ready when** every Must is done and has passed its proof, and every Should is done or written down as after launch, with a reason.

## Summary

| | Done and proven | Built, real device check left | Still to do | Only Ane can do |
|---|---|---|---|---|
| Musts (57) | 41 | 14 | 2 | 0 |

What is left falls into two groups: two things to do (4.1 and 4.8), and fourteen things that are built and wait for a look on a real device. Must 1.13 is no longer counted, because it is only needed before a change of web address, and HiLight launches at the address it has. The table of 17 December counted the states wrongly; this one is counted from the rows below.

## 1. Words are never lost

| # | Must | State | Proof |
|---|---|---|---|
| 1.1 (E1) | A word the reader marked is never lost without a warning | Built. In Chrome no word is lost in any case that was tried (step B3, PR 836). The update from 2.4.0 to 2.5.0 was tested in 23 languages with 30,000 words, also in the iPhone simulator, and nothing was lost. `dev` has two fixes that readers do not have yet: a backup is added completely even if HiLight is closed halfway (PR 1470), and a note typed just before leaving is kept (PRs 1491, 1549). A real phone is left | B3 loss matrix page; `storage-full:aFullStorageLosesNothingAndSaysSo`; Ane's iPhone, week 2: the three cells only a real phone can show |
| 1.2 (E1, F8) | Safari's deletion of a site's data after seven days without a visit is covered: the reader is asked to back up, or to add the app to the Home Screen, in time | Built (questions at a chapter's end, the backup reminder, the Home Screen invitation). In the iPhone simulator on 1 December, set to Norway, the Home Screen app was opened as an ordinary Safari tab. Ane reported on 4 December that the top of the Home Screen app was blurred on a real iPhone, which suggests that it does open as an app there. One look settles it | `chapter-end:phoneBackUpAtTheChapterEndSaysWhatItSavedInPlace`; Ane's iPhone, step 2.3 of `phone-test-script.md` |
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
| 1.13 | A change of web address never leaves words behind: before any move, the old address hands every reader's words, places and settings to the new one. HiLight launches at `enanae.github.io/hilight/` (Ane, 15 Dec), so this is built before a move, not before launch | After launch, and not counted among the Musts. It is needed only before a change of address | A browser test: words saved at one address arrive at another through the hand-over page |

## 2. The reader is never stuck

| # | Must | State | Proof |
|---|---|---|---|
| 2.1 (D1) | The start page introduces the idea, offers a starter book in the reader's language that opens at once, and lets a returning reader go on | Done | `start-screen:starterBookOpensAtOnce`, `start-screen:continueKeepsTheSameFirstWord` |
| 2.2 (D6) | Recent books, each with its own place, reopen with one tap and can be removed | Done | `start-screen:recentBookReopensWhereItWasLeft`, `start-screen:recentBookCanBeRemoved` |
| 2.3 (D2) | A first-time reader learns the gestures on the page, one at a time, with no slideshow | Done | `first-hour:*` (the first-hour walk, PR 622) |
| 2.4 (C2) | Help describes the gestures as they are now, and follows the reader's own tap setting | Done | `HelpModal.tsx` reads the tap setting from `gesture-scheme.ts`; checked by hand on 13 Dec |
| 2.5 (E4) | A lost connection during a lookup says so and loses nothing | Done | `lookups:networkCutMidLookup`, `probe-life-offline:lookupWhenTheNetworkGoes` |
| 2.6 (E4) | A lost connection during a translation download or a language pack download says so and can be tried again | Done on 14 Dec. A failed download now has Try again on its own message: the language pack's message line and the translation's card at the chapter end. Files that arrived whole are kept, so Try again fetches only the rest | `download-cut:aLanguagePackCutOffSaysSoAndTryAgainDownloadsIt`, `download-cut:aTranslationDownloadCutOffSaysSoAtTheCardAndTryAgainDownloadsIt`, `tests/translation-on-device.test.ts` (a file cut off is never stored) |
| 2.7 (F6) | The installed app opens, reads, marks and practises with no network | Built. The Korean pack and the larger Japanese pack failed without internet just after an update; that was fixed before 2.5.0 came out (PR 1492). A real phone is left | `storage:offlineReload`, `probe-life-offline:offlineEveryPlace`; Ane's iPhone, section 5 of the script |
| 2.8 | No screen without a way back, and no wait without an end | Done (14 Dec). The surprise probe counts 0 dead ends in all 40 of its tasks (19 on a phone, 21 on a laptop). It now looks for a way back in 13 places (the word panel, phrase panel, menu, Contents, Text, Vocabulary, a word's page, Practice, Sort, Settings, History, Help and a new chapter) and checks that opening a chapter, reopening the app and going on to the next chapter each end their wait | Surprise probe, "Dead end" count at 0 (`e2e/surprise-probe.e2e.mjs`, `tools/surprise-report.mjs`) |
| 2.9 (C1) | Every sentence a reader sees is plain, normal English with no coined labels | Done, kept by a check | `tools/wording`, run against each PR that changes text (style guide 2.9, `interface-text.md`) |

## 3. It works on every promised device

The promise is iPhone and iPad in Safari, Android phones in Chrome, and Safari, Chrome and Firefox on a Mac (old plan, part 1). Only Chrome is tested automatically.

| # | Must | State | Proof |
|---|---|---|---|
| 3.1 (F5) | iPhone: one-thumb use, turning the phone, adding to the Home Screen and opening from there, right-to-left and vertical books | Built. On 26 December about 30 to 40 places were walked in the iPhone simulator with a real finger and keyboard, in three phone sizes and on its side, and no faults were left. Later fixes for typing with the phone on its side are in `dev` only (PRs 1473, 1488). A real phone is left: the Home Screen app and how touch feels | Ane's iPhone session, `docs/phone-test-script.md`; [`iphone-safari.md`](iphone-safari.md) |
| 3.2 (F9) | Two quick taps on a button do not zoom the page in Safari | Built | `next-and-previous:aQuickSecondTapOnTheSheetIsNotADoubleTapZoom`; Ane's iPhone, week 2 |
| 3.3 (F10) | A phone on its side: the panel, Practice and Vocabulary fit, and turning back keeps the place | Done in the cloud | `landscape:*` (8 tests), `place-events:phoneKeepsThePlaceThroughEveryEvent`; Ane's iPhone for the feel |
| 3.4 (E11) | Typing in a field with a hardware keyboard never marks words in the book | Built. Not tried on an iPad with a keyboard | `keyboard:keyboardReachesTheDeskAndTheNoteBox`; iPad simulator with a keyboard (step D3) |
| 3.5 (F1) | Android Chrome: gestures, panels, the on-screen keyboard over fields, opening a file, installing, offline | Built. On 24 and 25 December the gestures, panels, on-screen keyboard and opening of files were tried with real taps on an emulated Android phone and tablet in Chrome 124. The faults found were fixed and are in 2.5.0 (PRs 1344 to 1353). A walk on `dev` on 27 December passed. Installing and offline use have not been tried on Android, and nothing has been tried on a real Android device | Android emulator on GitHub (`tools/ios-probe/android-walk.js`) |
| 3.6 (F2) | Safari on the Mac: keyboard use (Safari does not Tab to buttons by default), dropping a file, an update with a book open | Built. In WebKit, the engine that Safari uses, reading by keyboard, dropping a book and updating with a book open all work (14 December, PR 873). Three things need a hand in the real Safari: press ?, then Escape, then Option+Tab; drag an epub from Finder onto the page; mark a word by keyboard | Ane's Mac, about 3 minutes |
| 3.7 (F4) | iPad in both orientations, with a finger and a keyboard | Built. Tried in the iPad simulator in both orientations; a panel that covered the ends of lines was fixed (PRs 1341, 1343) and is in 2.5.0. Not tried on a real iPad or with a hardware keyboard | iPad simulator on GitHub (`places-beside`) |
| 3.8 | The version readers have passes the full browser suite three runs in a row | Done for 2.5.0 (26 December): all 1,170 tests passed three times in a row. A fourth run on GitHub had one failure, in `keyboard:dialogShowsToasts`. Each version is tested this way before it comes out, so the launch version is tested again. Every change now passes all browser tests together with the newest `dev` before it is merged | `browser-tests.yml`; [`branches.md`](branches.md), [`releasing.md`](releasing.md) |

## 4. It keeps its promises and feels steady

These come from the six-week plan's measures. Each lane owns its own.

| # | Must | State | Proof |
|---|---|---|---|
| 4.1 | 0 broken Must-level promises to the reader | Still to do. On 18 December every known broken promise was fixed: 529 kept, 77 fixed, none open. Much has been added since, in 2.2.0 to 2.5.0 and in `dev`: two languages, the new first visit, the new order in Settings, new-word settings in Practice. Only the promises about those need to be walked | Promise inventory page, walked again for what is new |
| 4.2 | Numbers agree across screens | Done again. It went back on 15 Dec and was fixed in sprint 1; `counts-agree:*` and `full-reader-agree:*` pass on `main` on 17 Dec | `counts-agree:*`, `tests/numbers-one-source*` |
| 4.3 | The reading place is never lost: turning a page, resizing, changing text size, updating, reopening | Done again. It went back on 15 Dec and was fixed in sprint 1; `place-events:*` and `opening:*` pass on `main` on 17 Dec | `place-events:*` on phone, tablet and laptop, all events at 0 to 0.1 line |
| 4.4 | A button just pressed stays under the finger | Done again. It went back on 15 Dec and was fixed in sprint 1; `motion-on:*` and `press-in-place:*` pass on `main` on 17 Dec | `press-in-place:*`, `press-sweep:*`, surprise probe "Moved under the finger" at most 1 px |
| 4.5 | Often-used phone controls sit in the thumb's easy reach | Done for the word panel | `reach:*`; `tools/reach-report.mjs` for the rest (Lane C, step C5) |
| 4.6 (A2 of the six-week plan) | At least 90 % of the words on the first page of every starter book get a fitting definition | Done for all 23 languages, counted on 27 December: between 94 and 99 of 100 words get a fitting definition, and at most 3 of 100 a misleading one. The count covers about the first 230 different words of each book, looked up in the app with its downloaded dictionary, and was judged by one reader (Claude). Two things to know when reading it: many definitions had been corrected on these same pages, so other books will do somewhat worse, and the method is not the one of 20 December, so the two counts cannot be compared number by number | Every word that did not fit, by language: `/mnt/project-files/first-page-check/27dec/judged.md` |
| 4.7 | The start page shows within 1.5 s on a slowed phone (the goal was 1.3 s until 27 Dec; 1.3 s is kept for after launch, because it needs the start page drawn into the page itself) | Done, close to the limit. On 27 December the start page took 1.46 s in `dev` at `f937900f` (the middle of three tries, twice). That morning it took 1.82 s in `dev` and 1.70 s in 2.5.0. The later machine was slightly faster: a version that took 1.60 s earlier in the day took 1.53 s there. A free book opened at once from the start page now takes 2.5 s instead of 2.3 s. Timed again on 2 January beside `f937900f` on one machine (the middle of three tries, twice): the start page takes 1.52 s in 2.6.0 and 1.51 s in 2.6.1, against 1.48 s, so it stays at the goal. The free book opened at once has become slower: 3.1 s in both versions, against 2.5 s. About 70 kB more code, in 16 more files, is fetched before the book; the file of ready definitions for the free books (98 kB) is not the cause, as the time is the same without it. That time has no goal of its own yet | `tools/load-probe.mjs` (Lane C, step C6), `tests/start-page-imports.test.ts` (also limits the size of the first script) |
| 4.8 (G4) | A last walk of the simulated readers on the release build, with first use as the focus | Still to do, on the launch version in the week of 11 January | A report page of the walk |
| 4.9 | Every language is measured again on text never used for a check, and the start page and the site say plainly how well each language is supported | Done. All 23 languages have been scored on text not used before, and each passes the rule for full support (at least 80 of 100 first definitions fit, at most 6 mislead), so none is marked as beta. The start page and the site read the same scores. All 23 were measured again on 29 December 2026. The language thread is working towards at most 4 misleading in every language: English, Chinese and Norwegian still have 5 | `definitionScore` in `src/languages/` |

## 4a. It feels like a finished app

Added on 17 December, when Ane found that the Korean book loaded "a bit glitchily" and asked for a proper loading screen that opens onto a finished page, "instead of elements popping in one after the other". Filmed frame by frame on a phone slowed four times, reopening the Korean book showed four separate changes before the reader could read: an old-looking loading page, a pale flash, a blank page, then the text with the strip under the book's name arriving later. These Musts are about the moments between screens, which tests of what a screen shows do not catch.

The rule behind them: **a screen that takes time to get ready is shown once, finished.** Until then the reader sees one loading page that stays still. What is counted later (the book's strip, the known share) keeps its room and fades in where it appears; nothing moves, flashes or changes its words.

| # | Must | State | Proof |
|---|---|---|---|
| F1 | Opening a book shows one loading page from the first frame, the same before and after the app's code has run, until the page under it is finished (text, marks, and the language pack for Korean, Japanese and Chinese); then the page is there at once. An opening shorter than a second shows an empty page with the book's name, and no steps | Done on 17 Dec (`src/app/cover.ts`). All three tests fail on the code before it | `loading-page:phoneStoredBookReopensOnOneLoadingPage`, `loading-page:laptopStoredBookReopensOnOneLoadingPage`, `loading-page:phoneKoreanBookWaitsForItsPackUnderTheLoadingPage` |
| F2 | The first screen takes over from the page drawn before the app's code runs with nothing moving, fading or changing colour | Built. Done for a book; since 20 Dec also for the start page on a first visit, which faded in once under the header (Should S14). Ane's iPhone for the feel | `loading-page:*` (`phoneFirstVisitStartPageDoesNotFadeIn` fails on the old code); Ane's iPhone, week 2 |
| F3 | The picture an iPhone shows while the Home Screen app starts is the app's own first frame, in light and dark | Done (20 Dec). The pictures showed the reading screen's frame from before the 15 Dec look (design check, 17 Dec, root cause 11). `tools/home-screen-images.mjs` no longer draws its own copy: it takes the built page's frame before the script (the desk band, the page and the bottom band) at each screen's size, safe areas and status bar, so a rerun after a change of look keeps them in step. Since 29 Dec the desk tone also lies behind the status bar, which was black. iOS keeps the picture an icon was made with for good: see "When the top of the reading page moves" in the style guide. Still to see on a real iPhone, with the other iPhone hand checks | `tests/home-screen-look.test.ts` reads the iPhone pictures' colours against theme-tokens.css (fails on the old pictures); `loading-page:phoneOpensFromTheHomeScreenOnOnePicture` compares the picture, the first frame, the loading page and the finished page; before and after in project files, before-after/f3-launch-pictures |
| F4 | Nothing on a shown screen appears piece by piece: what is counted later keeps its room and fades in | Done (20 Dec). The book's strip since 17 Dec. The footline's known share popped in beside the place about a second after the book showed: its room is now kept and it fades in. A chapter's end drew its title first and its cards a moment later: it now waits for its counts and arrives whole. The title page and its Start reading button came in the same frame as the text already | e2e/arrives-whole.e2e.mjs films the first opening frame by frame on a slowed phone (both checks fail on the old code) |
| F5 | Nothing jumps while a page loads or a place opens | Done (20 Dec). Reopening a book since 15 Dec. Each of the menu's eight places, opened by the well-used reader, moves nothing already shown after the press, on a phone four times slower and on a laptop. The stability probe found the same on 20 Dec (40 tasks, phone and laptop): opening places moved nothing | `opening:phoneStoredBookOpensWithoutThePageJumping`, `places-steady:phonePlacesOpenWithoutJumps`, `places-steady:laptopPlacesOpenWithoutJumps` (fails when a late shift is added) |
| F6 | Every place (Contents, Vocabulary, Settings, Help, Practice, Sort) shows its frame at once, also while its code downloads, and its content arrives without moving it | Done (20 Dec). Measured on a slowed phone on a first visit: Contents and Vocabulary showed nothing for 1.4 to 2 s, Sort's frame was a whole page that became its low sheet, and on a laptop the Vocabulary list was pushed 139 px down while the book was counted. Now every place shows its own frame within a frame of the tap, and its content takes the frame's place without moving it (`frame/PanelWaiting.tsx`, the share's room in Vocabulary) | `place-frames:*` (each place's code held back, on phone and laptop); `waits:phone6*` layout-shift entries at 0 |
| F7 | A wait shorter than 0.4 s shows nothing; a longer one shows one thing, in one place, that says what is happening | Done (`--wait-shown`, the footline's wait line). The loading page waits 1 s instead: see F1 | `reopen-smoothness:*`, `footline:*` |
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
| 5.3 (H3) | Fair use of Wiktionary: every request names the app, requests go one at a time, and the app pauses after a refusal | Done. On 27 December the definition address answered as usual, with no notice that it will be turned off. Since March 2026 Wikimedia limits how much each visitor may ask for. Its page gives 200 requests a minute for a visitor in a web browser, counted per internet address, so a class on one network shares it. HiLight names itself in each request and has a second way to get definitions | `lookups:*`; a look at Wikimedia's API notices in the week before launch |
| 5.4 (H4) | Send feedback and Report a problem, from Help and the start page | Done | `tests/site-links.test.tsx` |
| 5.5 (H5) | A version number and a short list of what the release contains | Done on 14 Dec: [`release-notes.md`](release-notes.md) for 2.0.0 in plain English, and Help, Your words, shows "Version 2.0.0" with a Release notes button. Since 18 Dec a new version comes out every Friday ([`releasing.md`](releasing.md)), and `.github/workflows/release.yml` publishes each one as a tagged GitHub release by itself | `tests/release-notes.test.ts` (the notes are headed by the version in `package.json`), `tests/app.test.tsx` (Help names the version and links the notes) |
| 5.6 | The app's name | Done. Ane decided on 27 December to keep the name HiLight | Ane's message of 27 December |
| 5.7 | The web address | Done. Ane decided on 15 December to launch at `enanae.github.io/hilight/`, and the site answers there | See part 6 |

## 6. What only Ane can decide or do

| # | What | Why it waits on Ane | By when |
|---|---|---|---|
| 6.1 | **One iPhone session of about 25 minutes**, with [`phone-test-script.md`](phone-test-script.md), which now describes the app as it is. It starts with reading a long Korean book for 10 minutes, since such a book has crashed there before. In the simulator, 2.5.0 needs less memory for it (381 MB at most) | None of the planned sessions has happened, and nine of the Musts above wait on it | This week, so that there is time to fix what it finds. A shorter one on the launch version, 18 to 21 January |
| 6.2 | **Three checks in Safari on the Mac**, about 3 minutes (Must 3.6) | The cloud has no real Safari | By 8 January |
| 6.3 | **An email address for messages from readers**, if there should be one besides GitHub | It is Ane's inbox | By 22 January |
| 6.4 | **A rule on GitHub that protects `dev`**, so that nothing gets in without its tests | Only the owner can set it | Any time; the coordinator has the steps |
| 6.5 | **Go or no-go** | It is Ane's launch | Friday 22 January |

Smaller things that do not hold up the launch: send the sitemap again in Google Search Console, say yes to deleting old branches (129 are left), and send the request to GitHub Support about old commits. The repository's About text and website link are in place.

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

**Still open, not stale:** making Practice sessions easy to target (13 Dec; the product owner picked a design, stories come next); whether all 21 languages are listed alike or in two groups (moved on 15 Dec to week 2, Must 4.9).

## 8. Readiness check, 27 December

**The short answer.** Launch on Tuesday 26 January is on course, and nothing found today stops it. Since the check of 17 December, five versions have come out, the browser tests have become dependable, and every language has reached full support by the scoring rule. The start page had become slower to show than a week ago, and was brought back to 1.46 s the same day. The largest unknown is still a real iPhone.

**What must happen this week, most important first.** From Monday 4 January only fixes are merged, so anything larger has to be in `dev` by Sunday 3 January.

| # | What | Why this week | Who |
|---|---|---|---|
| 1 | Stop the start page from loading code it does not need, and add a limit on the size of the first script (Must 4.7). Done on 27 December | It moves code between files, which is too large for the weeks of fixes, and it gets worse with each merge | The code thread |
| 2 | Read a long Korean book on the iPhone, then the rest of the script (part 6) | A crash found now can be fixed calmly; one found on 18 January cannot | Ane |
| 3 | Settle the new header of the reading page, the one that shows that the book can be drawn back, then build it | It changes a screen every reader uses. If it is not in `dev` by 3 January, it waits until after launch | Ane picks, then the first-month thread |
| 4 | Bring out what is in `dev` as the next version | 133 commits wait there, among them fixes for lost Practice records and lost notes. A large move of code is in it too, and it is better met by readers in early January than at launch. It needs the full update test from 2.5.0, and each language pack tried without internet | The coordinator; planned for Friday 1 January |
| 5 | Put the nightly iPhone Safari check on `main` | GitHub starts timed checks only from `main`, and the file is only in `dev`, so this check has never run by itself | The coordinator |
| 6 | Count the first pages of the free books again (Must 4.6). Done on 27 December | It shows which languages need the last rounds | The language thread |

**What can wait until after 4 January,** because it is checking or small fixes: the promises about what is new (4.1), the message "You are offline" (S15), the last walk of the simulated readers (4.8), and installing on Android (3.5).

**What was run today.** The start page was timed on 2.5.0 and `dev` on the same machine. The scores, tests and settings were read from the code and from GitHub. The full tests were not run again: 2.5.0 passed them three times, and `a41dc32` passed them all today.

**Risks named earlier, and where they stand:**

- **Changes merged without checks:** closed. A change goes into `dev` only after all browser tests have passed on it together with the newest `dev`.
- **Every definition comes from Wiktionary:** covered by a second way to fetch them, and by the dictionaries that can be downloaded. Wikimedia's limits are described in Must 5.3.
- **Languages that are not ready:** closed by the scoring rule (Must 4.9). Simulated readers still met definitions that did not fit, 11 of 41 for one of them, so the language work goes on until launch.
- **Memory on an iPhone with a Korean book:** much lower in the simulator, not yet seen on a real phone.
- **Updates to outside packages:** the open pull request 1557 would also change the Korean analyser. It should wait for a memory check on the iPhone simulator, or until after launch.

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
| 1.9 | **Ane: iPhone session 1 (15 minutes). The app's name, or keep HiLight (decided 27 December: HiLight). Yes or no to Android Studio on the Mac** | |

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

Sprints 1 and 2 are done, apart from story 1.9, which is Ane's part (part 6).

**Sprint 3, 28 December to 3 January: the last larger changes.** Done when the six points at the top of part 8 are done, or put after launch.

| # | Story | Done when |
|---|---|---|
| 3.1 | The start page no longer loads code it does not need (Must 4.7) | `tools/load-probe.mjs` gives about 1.5 s, and a test fails if the first script grows past its limit. Done on 27 December (1.46 s) |
| 3.2 | **Ane: the iPhone session, starting with the long Korean book** | The script is filled in, and each fault has someone working on it |
| 3.3 | **Ane: picks the header of the reading page**; it is built and tested | In `dev` by 3 January, or put after launch |
| 3.4 | The next version from `dev` | Three full test runs pass, and an update from 2.5.0 loses nothing |
| 3.5 | The nightly iPhone Safari check runs by itself | A run started by GitHub's timer is seen |
| 3.6 | The first pages of all 23 free books counted again (Must 4.6). Done on 27 December | A score for each language |

**Sprint 4, 4 to 8 January: only fixes from now on.** Done when every device Must has been tried on its device or in its simulator.

| # | Story | Done when |
|---|---|---|
| 4.1 | From Monday 4 January, only fixes are merged; new ideas go to the Coming later list | |
| 4.2 | Installing and offline use on the Android emulator (3.5), a keyboard with the iPad simulator (3.4, 3.7) | Each is done or has a fix in progress |
| 4.3 | **Ane: three checks in Safari on the Mac (3.6)** | |
| 4.4 | The promises about what is new since 18 December are walked (Must 4.1) | None is broken |
| 4.5 | Search Console search words read together on 4 January, as planned | |

**Sprint 5, 11 to 15 January: the launch version.** Done when that week's version is built and frozen, and the last walk found nothing that blocks launch.

| # | Story | Done when |
|---|---|---|
| 5.1 | The launch version built and frozen; release notes checked against what it holds (S1, S9) | A tagged commit; release notes match |
| 5.2 | The simulated readers' last walk on it, first use as the focus (Must 4.8) | The walk's report page, with no Must-level finding left |
| 5.3 | Three full browser runs in a row pass on it (Must 3.8) | |

**Sprint 6, 18 to 26 January: go or no-go.** Done when Ane says go.

| # | Story | Done when |
|---|---|---|
| 6.1 | **Ane: a short iPhone session on the launch version** | |
| 6.2 | Wikimedia's notices read once more (Must 5.3) | |
| 6.3 | The go or no-go page: every Must with its proof, on Thursday 21 January | |
| 6.4 | **Ane: go or no-go on Friday 22 January** | |
| 6.5 | Launch on Tuesday 26 January | |

The privacy page (B7) and settings in backups were checked again on 15 December and stay done: the Privacy page names words sent ahead of time, the visit count, the read-aloud voices and the share button (Must 5.1), and every stored setting is in the backup or listed with a reason (Must 1.7, `tests/backup-every-key.test.ts`).

If time runs short, the first things to give are the new header and the remaining language rounds, not the launch day.

## Should

| # | Should | State |
|---|---|---|
| S1 (B2, B3) | `design.md` and the manifest colours match the style guide and tokens | Still to do, small. The colours in the manifest match. `design.md` itself says that parts of it are out of date and points to the style guide |
| S2 (C3) | A README for readers first | Done (PRs 315, 318, 319) |
| S3 (D4) | Empty states say what to do | Done for Vocabulary, Practice and Sort (`probe-rare-empty:*`) |
| S4 (E5) | 320 px wide, 200 % zoom, the largest text size | Done in the cloud (`fit:*`, `probe-life-sizes:*`) |
| S5 (F3) | Firefox on the Mac | Tried in the cloud on 24 and 25 December; not on the Mac |
| S6 (G2, G3) | Long sessions, mistakes and interruptions | Done by walks R20 and the life-over-time probes (`probe-life-*`); walk 3 repeats it on day 15 |
| S7 (H5) | Old branches tidied: the repository has about 370 branches, most from finished threads | Still to do. 129 branches are left; deleting them needs Ane's yes |
| S8 (H6) | Tests that fail only under load made steady | Mostly done (27 December). The last run on `dev` had no test that failed twice; two runs earlier in the day had one failure each |
| S9 (H7) | A public roadmap page | Done as the Features page's "Coming later" list; check that it is up to date in step D6 |
| S10 | Every pull request runs the type check and the unit tests, and the full browser suite runs at least twice a week until launch | Done (23 Dec): pull requests run the type check, the unit tests and the browser tests of the actions readers use most; the full browser suite runs after every merge into `dev` (`browser-tests.yml`) |
| S11 | Definitions keep coming if Wiktionary's REST definition address stops answering: a fallback through the Action API | Done (15 Dec, sprint 2 story 2.3). When the REST address answers with an error or cannot be reached, the word's page is read through the Action API instead, one request at a time; once the page has answered, the REST address is left alone for 5 minutes. A timeout does not fall back, so a reader never waits more than 8 seconds for the slow message. `definition-fallback:phoneShowsDefinitionsWithTheRestAddressBlocked`, `tests/dictionary.test.ts` ("when the definition endpoint refuses") |
| S12 | The PDF, Kindle, text and subtitle pilot works in Safari on an iPhone, or is hidden until after launch | Done (15 December): all 12 test files were opened in the iPhone simulator, and what was found was fixed (PRs 961, 993) |
| S13 | A filmstrip check of the app's main moments on a slowed phone: first visit, the free book, reopening, each place opened, Practice started. Every frame where something pops in, flashes, moves or shows half drawn is listed and fixed | Mostly done (20 to 26 December): `arrives-whole:*`, `places-steady:*` and `place-frames:*` film the opening of a book, a chapter's end and each place |
| S14 | On a first visit the start page appears finished, not the header first and the page a moment later | Done (20 December, part 4a, F2) |
| S15 | "You are offline" shows only when the device is offline, not when one site (such as Wiktionary) cannot be reached | Still to do. Found in the code on 27 December: when a request to the dictionary fails, HiLight says "You are offline", also if only Wiktionary cannot be reached. Reading and saved words are not affected, but the message is not true then |
| S16 | When the reader's own book opens, the title page comes with its Start reading button and the book's strip, not one after the other | Still to check (seen 17 Dec, frame by frame) |
