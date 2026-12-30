# Checking the app in an iPhone's Safari

A cloud session has only Chrome. `.github/workflows/iphone-probe.yml` boots an iPhone simulator on a hosted Mac,
opens the app built from a branch with one of the scripts in `tools/ios-probe/` added, and prints what the script
measures (`REPORT` lines, Safari's memory each second) and its screenshots in the job's log.

## Asking for a run

Ane asked on 22 Dec 2026 that she no longer start these by hand. A thread asks for runs itself:

1. On its own `claude/` branch, write `tools/ios-probe/request.json`:

   ```json
   {
     "branch": "claude/project-thread-xyz",
     "why": "what the runs are for",
     "runs": [
       { "probe": "long-book.js", "pack": "ko" },
       { "probe": "long-book.js", "pack": "ko-fresh" }
     ]
   }
   ```

   `branch` must be the branch pushed. `probe` is a script in `tools/ios-probe/`; `pack` is what the script reads from
   `?pack=` (see the top of each script). `app`, if given, is a full 40-character commit: that version of the app is
   built and measured with this branch's probes, for example what is live (`main`) beside a release candidate. `from`, if
   given, is another full commit: the version the site has first, for `update-walk.js`. `device` is `iPhone` (when
   left out), `iPhoneSmall` (iPhone SE), `iPhoneLarge` (iPhone 16 Pro Max), `iPad`, `AndroidPhone` or `AndroidTablet`. `mac` is `macos-15-intel` (when left out), with iOS 26, or `xcode-27`, with iOS 27. At most eight runs are started; each takes a hosted Mac for 15 to 40 minutes.
2. Commit and push. The runs start within a minute.
3. To run the same again, change the file (for example `why`) and push again.

Apart from the check of every night and every version, nothing else starts it: not a push that leaves the file as it was, not a request that is in `dev` already, not a merge that brings in another branch's
request (the file then names the other branch), not the first push of a new branch, and not a push to `dev` or `main`.
`tools/ios-probe/runs-asked.mjs` decides, and `tests/iphone-probe-runs.test.ts` holds it to that.

The **Run workflow** button on the workflow's page still works, with the inputs `probe` and `pack`.

## Acting with a real finger

A tap that a script in the page makes is not a tap to Safari: no keyboard opens, and the page is never enlarged or moved. A
probe that must see what a reader sees uses `window.hand` (`tools/ios-probe/finger/page.js`) or `window.walk`
(`finger/walk.js`): `hand.tap(element)`, `hold`, `drag`, `type`, `keyboardDone`, `turn('side')`, `leave` and `comeBack`.
The page works out the place on the screen, the server writes the order in a file, and a UI test in the simulator
(`finger/Finger.swift`, built by the workflow for these probes only) does it and answers. Start with
`hand.findThePage()` and finish with `hand.end()`.

`home-screen-top.js` puts HiLight on the Home Screen with this hand and opens it there, where iOS blurs the top of the page
itself. `pressed-look.js` looks whether the bottom bar's buttons still look pressed after a tap. The end of `pack` is the
colour scheme (`es-dark`); a pack begins with two letters, or no run is started.

**Two quick taps cannot be tried in the simulator.** The page never gets the second touch, with a pause of 0.05 to 0.25 s
between the taps, and Safari often enlarges the page instead, once on an empty page with one button too. On Ane's iPhone
two quick taps on Next word do not enlarge the page (27 December 2026), so ask for a try on a real phone.

`typing.js` and `safari-walk.js` are built on it. They run every night and before each version: see
[`iphone-safari.md`](iphone-safari.md). Both take `?only=` to try one field or place alone.

## Reading the results

```sh
gh api "repos/enanae/hilight/actions/workflows/iphone-probe.yml/runs?branch=<branch>&per_page=4" \
  --jq '.workflow_runs[]|"\(.id) \(.status) \(.conclusion)"'
gh api repos/enanae/hilight/actions/runs/<run id>/jobs --jq '.jobs[]|"\(.id) \(.name)"'
gh api repos/enanae/hilight/actions/jobs/<job id>/logs | grep REPORT
```

Each report has two figures of the Safari page's memory in the simulator. **Read `footprintPeakMb` and
`footprintNowMb`**: the physical footprint, which iOS closes a page by. `memoryPeakMb` and `memoryNowMb` are the
resident size, which also holds memory Safari has given up but macOS has not taken back, and files shared with other
programs: with the Korean pack's worker ended, the footprint fell from 392 to 46 MB at once and the resident size stayed
at 707 MB (23 Dec 2026). Figures written down before 23 December 2026 are resident sizes, about 500 MB higher for a long
Korean book, so compare a footprint only with a footprint. The "1,060 MB" those notes give as an iPhone's limit was not
measured on an iPhone either.

GitHub drops lines from a log written fast, so a report may be missing though the run finished: the last step prints
the highest footprint of each page process again (`HIGHEST`).
If `report.jsonl` is missing and the memory reads 0, Safari never opened the page: ask for the run again.
Safari is now asked to open the page again, up to three times, when no page has asked for the probe within three minutes.

Before reading a low figure as a saving, check that the language pack loaded: a line `PACK NOT LOADED` in the log, or
"Could not download the … language pack" in a report's `messages`, means the run measured the app without it. On 22 Dec
2026 runs that served Kiwi a file of another size than the app expected were read as a 400 MB saving for that reason.

## Closing the page as iOS does

`close-partway.js` (pack `ko`) has the server kill Safari's page processes, as iOS does with a page that holds too much
memory, each time the Korean pack has kept another part of a long book's first split. Safari loads the page again by
itself, or the server opens it as a reader would. Each `visit` report says what the crash guard decided (`inUse`), the
message shown (`toastsFirst`), how much of the book was kept (`keptAtStart`) and how many words on screen show a level.

## Two tabs with language packs

`two-tabs.js` opens a long book in each of two tabs of Safari. The pack names both languages and what the first tab does
when the second is opened: `ko-ja-busy` (it is still splitting its book) or `ko-ja-idle` (its book is just split). `ko-zh`
and `ko-ko` work the same way. With `-closed` at the end, the server ends the first tab's process while it is out of
sight, as iOS does when memory runs short. Every report names the tab, and `pages` gives the footprint of each page
process, so add those up for what both tabs hold.

The simulator has a Mac's memory: it neither freezes nor closes a tab out of sight, so it cannot show which of two tabs
a real iPhone closes. Firefox and WebKitGTK can be measured in a cloud session itself (geckodriver and WebKitWebDriver).

To leave out a part, add to the pack: `-nosw` (no service worker), `-nofetch` (it answers no requests), `-nokeep` (it
stores no word lists when the page asks), `-later` (the first tab stays in sight for 30 s once its book is split) and
`-still` (the probe does nothing in the first tab while it is hidden). The log's `FILE` lines name every large file and
everything the service worker asked for by itself.

On 26 and 27 December 2026 a hidden tab with a finished Korean book grew by anything from nothing to about 235 MB while
the other tab loaded Japanese. The cause was not found, but these were ruled out. It is not the service worker: a run
without one grew from 121 to 282 MB, and a run with all of it stayed at 118 MB. It is not only the probe: with `-still`,
two runs gave figures, and they grew by 10 and 85 MB. HiLight's own code does almost nothing in the hidden tab: in
Chrome its memory stayed at 63 MB. So this is probably memory that Safari itself holds. A tab that was hidden within
about 10 s of its book being ready mostly grew little.

## The eight actions readers use most

`eight-actions.js` times continuing to read, scrolling, tapping a word, giving it a level, Next word, closing the
panel, the next chapter and opening a word in Vocabulary, from the press to the frame drawn after the answer shows.
Safari cannot be slowed down as Chrome can, so these are the times of a fast phone. The slow phone's times come from
`e2e/press-steps-probe.e2e.mjs`.

A slow time can be the app's or the Mac's. A `stall` report names the clock that stopped: `worker` means Safari's whole
process did, `page` without `worker` means that something kept the page busy, and `frames` alone means that Safari did
not draw. The clock has started when a `stall` report says `"started":true`. `MAC PAUSED` in the server's log is the Mac
itself. A `code` stall names a call that took more than 200 ms and where in the built app it was made. When a page asks
for `/probe/beat`, the log has a `SILENT` line for each time that it fell silent, with the processor time that Safari's
process got meanwhile. About as much as the silence: the page was busy. Far less: the Mac was overloaded.
The workflow waits up to 10 minutes for the Mac to calm down before it opens Safari, and its log shows the load.

## An iPad, upright and on its side

`places-beside.js` with `"device": "iPad"` opens Vocabulary, Practice and Contents beside the book, turns the iPad and
opens them again. `covered` in each report is how many pixels of the lines lie under the place, and must be 0.

## An Android phone or tablet

`android-walk.js` with `"device": "AndroidPhone"` or `"AndroidTablet"` walks a reader's steps in Chrome on an Android
emulator. Unlike the iPhone's, its taps, swipes, typing and Back button are real input (`tools/ios-probe/android.mjs`,
which a probe asks for at `/probe/input`). An emulator draws on a processor, without a graphics chip, so its frame
times are slower than a real phone's.

## Updating to a new version

`update-walk.js` (pack `ar`, or another language of `e2e/fixtures/long-books.mjs`) starts on the version named by `from`,
adds the backup with a long book and 30,000 saved words, opens the book and gives a word another level. The new version
is then put on the site, and Safari is closed and opened again, as a reader does. The `updated` and `reopened` reports
say which build runs (`build`), whether the place and the levels on screen are the same (`samePlace`, `otherLevels`)
and whether any saved word is missing (`lost`, `changed`). Example:
`{ "probe": "update-walk.js", "pack": "ar", "from": "<commit that is live>", "app": "<commit of the release branch>" }`.

## What opening a book is made of

`open-book.js` (pack `es`) opens the well-used reader's book the first time, again after Home, and by loading the app
with the book open. For each it reports when the page naming the steps, the first word, the first highlight and the end
of the marking came, and what was waited for meanwhile: files, answers of the database, and long gaps between frames.

To compare two versions, let them take turns on one Mac:
`{ "probe": "open-book.js", "pack": "es-turns", "from": "<earlier commit>", "app": "<commit measured>" }`. The earlier
version is on port 4173 and the other on 4174, each with its own storage, and Safari goes from one to the other after
every load. `version` in each report is `earlier` or `now`. Do not compare figures from two Macs: on 25 December 2026
the same version was half as slow again on a busier one.

## HiLight left and opened anew in the same tab

`leave-and-return.js` (pack `es-turns`, with an earlier version in `from`) marks a word or types a note, leaves HiLight at
once and opens it anew: 22 times in each version, from a page of another site, a page of the same site, by Back,
after another app was opened and Safari closed, and in a second tab beside the first. Safari keeps the page that was
left, frozen. Each `visit` report says whether the book opened (`opened`), and whether the word, the note and the place
were kept; a `back` report says whether Safari showed the frozen page again (`frozen`) and whether marking still worked.
Pack `es-notes` types 40 notes, each in the moment of leaving. Pack `es-notes-turns` does so in two versions that take
turns at every visit, 0 to 600 ms after the last key; its `lot` reports hold eight visits each. The trace says when, in ms
after the last key: `put` (the save was begun), `complete`, `pagehide-kept` (Safari keeps the page). A busy Mac takes a
second or more to go to the next page, and the note is saved meanwhile. Pack `es-notes-typing-turns` therefore goes on
typing until the page is gone, so that no save ends before it.

`leave-while-saving.js` (pack `es-turns`, with an earlier version in `from`) leaves HiLight 20 to 1,500 ms after a backup
of 4,000 words is added, and counts the stored words when HiLight is opened anew or shown again by Back (`saved`: all of
them or none, and after Back all). `held` means that the page left behind still holds a database.

## Moves, held still, and HiLight on the Home Screen

`cards-move.js` opens and closes places, Home and a book. It reports where the cards are in every frame of each move,
played ten times slower (a hosted Mac draws only two or three frames of a move at its own speed), and holds each move
partway for a picture. Practice is held every 25 ms: its pictures, put after each other, are a film of it. With pack `es-home` the
hand puts HiLight on the Home Screen and opens it from there (`hand.openFromHomeScreen()`).

`sort-definition.js` films the simulator's screen while "Show the definition" is pressed in Sort, for what jumps at its own
speed: `/probe/film?start` answers once the simulator films, which can take ten seconds, and `/probe/film?name=` ends the
film and puts each picture that differs from the one before among the run's pictures (`film-pictures.swift`).

## Opening HiLight from its icon

`openings.js` puts HiLight on the Home Screen, opens a book, and then opens HiLight from its icon again and again. Each
step of an opening lasts only a moment, so `openings.mjs` holds back the files it waits for while a picture is taken: iOS's
launch picture, the page before the script, the loading page and the finished page. One more opening is filmed at full
speed; the film is in the log as numbered `FILM` lines. The pack ends in the colours and `-nosw`: `es-dark-nosw`,
`es-light-nosw`. With `from`, HiLight is put on the Home Screen from that version and opened three times after the update.
