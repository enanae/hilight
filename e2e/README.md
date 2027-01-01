# End-to-end tests

The built app in headless Chrome, driven the way a person uses it: real taps, long presses, clicks and keys, at phone size (375 × 812) unless a test says otherwise.

```bash
npm run e2e                     # build, then run every test
node e2e/run.mjs --reuse        # serve the last build (e2e/.artifacts/build); builds again if the app changed since
node e2e/run.mjs --most-used    # the actions readers use most, as every pull request runs them
npm run e2e -- --jobs=3         # three runs side by side, each with its own Chrome, server and copy of the build
node e2e/run.mjs --files=menus.e2e.mjs,keyboard.e2e.mjs   # only these test files
node e2e/run.mjs --dist         # serve dist/ as it is
node e2e/run.mjs gap vertical   # only tests whose "file:name" contains one of these
E2E_DEBUG=1 node e2e/run.mjs …  # print every DevTools command
```

It needs Google Chrome or Chromium: the macOS application, `google-chrome`, `chromium` or `chromium-browser` on the PATH, or `CHROME_PATH`. Without one it prints a message and exits with code 77, which CI can treat as skipped. Exit codes: 0 passed, 1 a test failed, 2 the setup failed, 130 interrupted.

## Before you open a pull request

`node tools/tests-for.mjs` runs the tests that your change is most likely to break: every test in the test files you changed, and about five minutes of others. `--list` only names them, `--minutes=20` takes more. It compares your work, committed or not, with where your branch left `dev`.

It knows which functions of the app each test runs, from a record of a full run (`used-code.json.gz`). Most of the app runs in nearly every test, so a changed function that few tests run counts for more. For a changed list of words it takes the tests that mention those words, and for a changed style those that mention the class. How they are chosen is in `lib/affected-tests.mjs`.

Measured on 14 faults that reached `dev` from 23 to 25 December 2026: five minutes found 9 of them, ten minutes 10. In two of these the failing test was in a file that the change itself touched. The others were missed mostly because the changed code is run by nearly every test. All browser tests therefore still run before a merge ([`docs/branches.md`](../docs/branches.md)).

The record still fits when lines have moved, but knows nothing of functions and tests that are newer than it. Renew it about once a month, from the app as it is on `dev` (about an hour and a half):

```bash
node e2e/run.mjs --used-code=/tmp/used-code --jobs=3
node tools/tests-for.mjs record /tmp/used-code
```

## Measuring drags

`node e2e/run.mjs --files=drag-probe.e2e.mjs` drags every edge, sheet, panel and handle with a 30,000-word chapter open and 3,000 saved words, on a laptop (mouse) and a phone (touch, processor slowed 4×), and prints one `PROBE` line per drag: the main thread's work, layouts and style recalculations per pointer move, the longest gap between frames, and how far the dragged thing still moved after the pointer stopped. `PROBE_PROFILE=1` adds the busiest functions of each drag. It is a measuring run, not a test (`export const onlyWhenNamed = true`), so a full run leaves it out.

## Measuring long chapters

`node e2e/run.mjs --files=long-chapter-probe.e2e.mjs` opens the full-size book for the well-used reader at phone size (processor slowed 4×) and laptop size, as Chrome takes it and as Safari does (Safari's vendor and no scroll anchoring), and prints one `PROBE` line per case: the book reopened at its place, scrolling back up from there, the next chapter from Contents, scrolling back up after a jump far down, and plain scrolling. Times are from the press or reload to the first frame with the chapter's words on screen and to the end of the marking; a jump is how far the text moved beyond the scroll. `long-chapters.e2e.mjs` is the test that keeps the jumps at zero. On a Mac, `node tools/long-chapter-webkit.mjs` takes the same cases in WebKit, Safari's own engine (see its header).

## Measuring a mark

`node e2e/run.mjs --files=mark-probe.e2e.mjs` marks words with the low word panel on a phone with motion on, in a short chapter and in the 30,000-word one, and prints for each mark the gaps between frames in the 600 ms after the press, the long frames and what ran in them, and, frame by frame, how far the word's strike and its drawn mark had got. `PROBE_SLOWER=4` slows the processor (the default; 1 for none), `PROBE_PROFILE=1` adds the busiest functions, `PROBE_READS=1` lists the reads of the layout that took over a millisecond, with where they came from. `mark-motion.e2e.mjs` is the test that keeps the mark drawn at once and the stroke and strike together.

## Measuring Next word

`node e2e/run.mjs --files=step-probe.e2e.mjs` taps the first word of a chapter and presses Next word again and again, reading each definition for a moment, with every dictionary answer held back as on a phone on a mobile network, and prints how long each press waited for its definition and a `PROBE` line with the median, the worst and how many showed at once. `PROBE_LATENCY` (ms per request, default 400), `PROBE_SERVER_MS` (up to this many ms more per answer, spread evenly), `PROBE_READ_MS` (how long each definition is read, default 1500), `PROBE_CHAPTER` (a Contents entry of the German starter) and `PROBE_EVERY_WORD=1` (every word has an entry, for chapters the recorded dictionary does not cover). The run behind the next words looked up ahead (src/app/next-words-ahead.ts): `PROBE_SERVER_MS=1500 PROBE_READ_MS=800 PROBE_CHAPTER="Tingi und die Kühe" PROBE_EVERY_WORD=1`.

`node e2e/run.mjs --files=sort-ahead.e2e.mjs` shows the definition of twelve words in a sort and gives levels to eight words a tap marked, with every dictionary answer held back (`PROBE_LATENCY`, default 600 ms) and each card read for `PROBE_READ_MS` (default 1500), and prints a `PROBE` line per place with each card's wait for its definition and how many requests were out at once. It is also the test that keeps those definitions ready before their cards come (src/app/sort-ahead.ts). Before the look-ahead (14 Dec 2026) a card's median wait was about 1.3 s; after it, about 0.12 s, which is the test's own polling.

`PROBE_LANGUAGE=ar node e2e/run.mjs --files=chapter-ahead-probe.e2e.mjs` reads a starter book chapter after chapter as a new reader: it taps a chapter's first word, steps on with Next word, stays at the chapter's end a moment, goes on with the button under the text, and prints how long each word waited for its definition and a `PROBE` line with the median for a chapter's first word and for all words. Answers come from the recorded dictionary, and a request not recorded is answered from Wiktionary's rendered page and kept in `PROBE_RECORD` (default a copy in /tmp), so run it twice for times: the first run waits for Wiktionary. `PROBE_CHAPTERS`, `PROBE_WORDS`, `PROBE_STAY_MS` (at the chapter's end, default 2500), `PROBE_LOOK_MS` (before the first tap, default 800), `PROBE_LOG=1` (every request). The run behind the next chapter's first words looked up at a chapter's end (src/app/next-chapter-words.ts, 18 Dec 2026).

## How soon every press shows

`node e2e/run.mjs --files=answers-probe.e2e.mjs phoneData` presses every button of a part of the app, one by one, with every save, file, request and worker held back (`lib/answers.mjs`), and prints an `ANSWER` line for each: `LATE` showed nothing until they were let go, `PART` showed a little at once and much more later. The parts are `WordPanel`, `Vocabulary`, `Study`, `Settings`, `Data`, `Places`, `Book` and `Start`, each as `phone…` and `laptop…`. Pictures of the `LATE` and `PART` presses go to `ANSWERS_OUT` (default `e2e/.artifacts/answers`). `ANSWERS_MODE=slow` holds nothing back and slows the processor four times instead, and prints how long each press took, the longest time the page was `held` in one piece, and how long all its work took `in all`. `answers-at-once.e2e.mjs` is the test.

`node e2e/run.mjs --files=press-steps-probe.e2e.mjs phonePlaces` films the big steps (opening Vocabulary, splitting a word, the next chapter) on a device four times slower, with the well-used reader, and prints a `STEP` line for each, in ms from the moment the finger comes down: `first` is the first change on screen, `result` the first picture that shows most of what the press leads to, `done` the last change. The parts are `WordAndVocabulary` and `Places`, each as `phone…` and `laptop…`; `STEPS_ONLY=split,undo` takes single steps, `STEPS_ROUNDS=3` repeats them and `STEPS_PROFILE=1` prints where the time went. Run nothing else meanwhile. `STEPS_FILM=<folder>` keeps the pictures of every press, and `python3 tools/film-presses.py <folder> <out.mp4> "tap-a-word=Tap a word" …` puts them together as one film, each press as it happened and then four times slower.

## Devices tested least

`node e2e/run.mjs --files=other-devices-probe.e2e.mjs foldOpen` walks every place at the size of an Android phone or tablet, a folding phone, an iPad in split view, a zoomed Windows laptop or a very large screen (the names are in the file), then turns, folds or splits the screen with a word and with Contents open. It prints a `PROBE` line for what does not fit, what cannot be pressed and how far the book moved. `DEVICE_SHOTS=<dir>` writes the screens, `DEVICE_TURNS_ONLY=1` leaves out the places. `turned-screen.e2e.mjs` is the test. It is Chrome at those sizes, so what only Safari's or Firefox's engine does wrong does not show in it.

`weak-device-probe.e2e.mjs weakPhone` times a reader's usual presses with the processor eight times slower. For a browser that is no longer updated, set `CHROME_PATH` to an old Chromium: Google keeps every build at `commondatastorage.googleapis.com/chromium-browser-snapshots/Linux_x64/<revision>/chrome-linux.zip` (1036826 is Chrome 106, 972732 is Chrome 100; as root it needs a small script that adds `--no-sandbox`).

## How it works

1. `run.mjs` builds the app with `vite build` into `e2e/.artifacts/build` (not `dist/`, which may hold other files), serves it with `vite preview` on a free port, and writes the test books into a temp folder (`fixtures/books.mjs`, texts written for the tests).
2. It starts Chrome headless with a throwaway profile and talks to it over one WebSocket with the DevTools protocol (`lib/cdp.mjs`, Node 22's built-in `WebSocket`; no npm packages).
3. Each test gets fresh tabs with the app's storage cleared (`ctx.newPage`). Books are opened through the app's own file input (`DOM.setFileInputFiles`).
4. Every request is intercepted (`lib/network.mjs`): the app's origin goes to the server, Wiktionary is answered from `fixtures/wiktionary.json`, Google Fonts with nothing, and anything else is failed and fails the test.
5. A failed test leaves a screenshot and a log (stack, console errors, blocked requests) in `e2e/.artifacts/failures/`. Chrome, the server and the temp folders are removed at the end, also after Ctrl-C.

## Screenshots for a design review

`npm run screens -- --out <dir>` (`e2e/screens.mjs`) uses the same library to walk through every screen state (upload, reading, popups, panels, Settings, Help, review, toasts, Japanese, Chinese, Arabic, reference pane, focus rings) and writes one PNG per state at phone size (375 × 812, scale 2, touch) into `<dir>/phone/` and at desktop size (1280 × 800, scale 1) into `<dir>/desktop/`, with an `index.md` that says what each file shows and which states were skipped and why. The default `<dir>` is `e2e/.artifacts/screens`. It uses the test books unless given real ones with `--book-es`, `--book-ja`, `--book-zh` and `--book-ar` (read where they are, never copied); the Chinese states need `--book-zh`. Google Fonts are let through to the network; `--live-dictionary` also lets the few Wiktionary lookups through, one at a time, instead of the canned answers (`live` in `lib/network.mjs`). `--reuse` skips the build, `--only <scene,...>` and `--sizes phone|desktop` narrow the run while trying something out. `--sizes` also takes the sizes in between, which are not part of the default run: `phone-landscape` (667 × 375, the phone's scenes), `tablet` (768 × 1024), `desktop-narrow` (900 × 700) and `desktop-1024` (1024 × 768), with the desktop's scenes. `--no-fonts` answers Google Fonts with nothing, as the tests do, so that two runs can be compared pixel by pixel. `--theme light|sepia|dark` stores that colour scheme before the app loads; without it the app follows the system, which is light in headless Chrome. Each scene starts on a new tab with a new reader, so a scene taken alone with `--only` shows the same screen as in a full run. The `well-used` scene restores the well-used reader with the full-size book (`fixtures/full-book.mjs`) from a backup, for the places whose look depends on how much a reader has: the start page, Contents, Vocabulary and a word's page, Practice, Sort, History and the backup reminder. When a scene cannot reach its screen, the page as it was is saved as `failed-<size>-<scene>.png`, and `SCREENS_DEBUG=1` prints the stack.

`npm run screens:compare -- <before-dir> <after-dir> [--diff <dir>]` (`e2e/compare-screens.mjs`) compares two such runs file by file and prints how many pixels differ in each; `--diff` writes the after image of each file that differs with the differing pixels in magenta. Two runs of an unchanged app agree on most screens but not all (a few vary with timing: `04-focus-mode` and `22-toast-undo` at desktop size, `09-more-menu`, `10-contents`, `13-vocab-detail`, `19-review`, `22-toast-undo` and `32-ar-contents` at phone size), so compare against two runs before a change to know which differences are noise.

## Adding a test

Export an `async function` from a file `e2e/<area>.e2e.mjs`; tests run in the order they are written. It receives `ctx`:

- `ctx.newPage({ width, height, mobile })` opens a tab (phone size and touch by default) with a new reader's settings. A test of one setting passes it: `gestures: 'ring'` for a tap that marks a word, `moveOn: false` for a panel that stays on its word after a level. Every page starts with reduced motion, so that a position read is where a thing comes to rest; `ctx.newPage({ motion: true })` leaves motion on, as most phones have it (`motion-on.e2e.mjs`), and `page.setReducedMotion(reduced)` changes it later. The `Page` (`lib/page.mjs`) has `goto`, `reload`, `evaluate(fn, ...args)`, `waitFor(fn, options, ...args)`, `click(x, y)` (a finger tap on a phone-size page), `longPress`, `rightClick`, `key(name, { shift })`, `clickButton(name, { within, partial })`, `wordRect(text, nth)`, `markWord(text, level)` (open a word's panel, with a tap on a phone or a right-click with a mouse, then press a level there, as a new reader marks one), `openBook(path)`, `counts()`, `tapOutsidePopup()`, `setOffline`, `clearStorage`, `allowDownloads(dir)`, `screenshot(path)`, `memory()`. A press clears only the messages that came at least half a second before it (`READ_BEFORE_STEP_MS` in `src/app/state.ts`), as a reader reads a message before going on: a test that checks a press takes a message away waits that long after the message first (`page.settled({ atLeast: 600 })`).
- `ctx.books` (`spanish`, `arabic`, `japanese`, `large`, `fullBook`, `fullProfile` and the others in `fixtures/books.mjs`), `ctx.appUrl`, `ctx.server` (`stop()`; it is started again after the test), `ctx.tempDir()`, `ctx.measure(name, value, unit)` for numbers printed at the end.

In the page, `window.__e2e` has small helpers for the reader's shadow root: `words(text)`, `rect(el)`, `inView(el)`, `firstVisible()`, `counts()`, `levelsOf(word)`, `button(name, within)`, `popup()`.

**Is there a test already?** Search for what the reader presses or reads: `grep -rlF "Back up now" e2e`. The file names say the place, and the first comment in each file says what it holds true. `lib/most-used.mjs` lists the files by what readers do most.

**Easy to get wrong:**

- `page.click` waits a moment between two clicks, as a reader does, so two clicks in a row are not a double press. For that, give the second one `{ quick: true }`.
- Chrome writes a second download of the same name over the first in these tests. A test that counts the files in the folder finds one, also when the app made two. Count them as the page hands them over (`URL.createObjectURL`, as in `backup-notice.e2e.mjs`).
- See a new test fail without your fix before you trust it.

**A test that fails now and then:** make it fail often, and then look for the cause.

```bash
node e2e/run.mjs --reuse --files=notes.e2e.mjs --slow=5 --times=8 aNoteTypedJustBeforeAReloadIsKept
```

It runs the test 8 times in a page slowed down 5 times. On 25 December 2026, five of seven such tests failed within minutes this way, though each passed alone every time. Four looked or pressed before the page had come to rest: wait for what the reader would see, not for a time. The fifth had found a real fault, a note lost on a slow phone. So do not call a test unsteady before you know why it failed.

Find elements by role, accessible name and data attributes (`.hl-word`, `data-level`, `data-name`, `role="dialog"`), not by layout classes. A test that shows an app defect stays as it should be and is listed in its file's `knownDefects` export with the reason: it is reported as `KNOWN` and does not fail the run, and once it passes it is reported as `FIXED?` and fails the run until the entry is removed.

## The full-size book and a well-used reader

The other test books are short and every test starts as a new reader, so a list never grows past its screen and a long book's numbers are never compared. `fixtures/full-book.mjs` makes a Spanish novel of 17 chapters and about 82,000 words (a title page and a dedication before the chapters, an editor's note after them, and a Contents that lists the chapters under the book's title, as many real downloads do) and a backup of a reader with months of use: 4,000 saved words in five levels, 120 phrases, 150 notes, lookups, practice, two months of reading, chapters 1 to 8 read and the place in chapter 9. Both are made from a fixed seed at run time (`ctx.books.fullBook`, `ctx.books.fullProfile`). `lib/full-reader.mjs` opens them as a reader moving to a new device does (Restore from backup on the start screen, then Continue reading).

- `full-reader-phone.e2e.mjs` and `full-reader-laptop.e2e.mjs`: every place of the menu scrolled to its end and back with a finger or the wheel (the part that scrolls must get most of the height, its end must come into view uncovered), a word's page, every edge that can be dragged dragged both ways, and the book left where it was after each place closes. `full-reader-laptop-scan.e2e.mjs` does the same at 1024, 1280 and 1920 px; with `HILIGHT_FULL_SHOTS=<folder>` it also photographs each place at its top and scrolled, in light, sepia and dark.
- `full-reader-agree.e2e.mjs`: every screen that names or counts chapters, pages left or how far through the book agrees with the others (Contents, the bottom bar in each setting, Practice, Vocabulary and a word's page, History, the start page, the chapter's end).

`node tools/full-book.mjs --out <folder>` writes the book and the backup into a folder, for a simulated reader's device ([`docs/simulated-readers.md`](../docs/simulated-readers.md), `seed-reader-state.mjs --backup … --book …`) or a look by hand.

## On GitHub

`.github/workflows/browser-tests.yml` runs these tests by themselves:

- **After every merge into `dev`, and on a `release/` branch: all of them**, divided over six machines, with three runs side by side on each (`--jobs=3`; the tests mostly wait for the page, and take as long beside others as alone). The job "Report" gives one result for the whole set and names each failed test. Merges that come while a run is going wait for it, and only the newest of them is run. A failed test is run once more at the end (`--repeat-failures`). While a test that failed both times is on `dev`, only its fix is merged ([`docs/branches.md`](../docs/branches.md)).
- **On every pull request: the actions readers use most.** `lib/most-used.mjs` lists those files by action.

- **All of them three times on the same commit, when a pull request gets the label "all tests three times"** (`browser-tests-three-times.yml`), to find tests that give different answers. "Report" names each such test. It takes about an hour.

A failed job keeps the screenshots and logs of its failures as an artifact named `failures-…`. To repeat one machine's share here: `node e2e/run.mjs --machine=2/6`.

No file should take more than about seven minutes, because a run cannot be shorter than its longest file: divide a longer one, with what the parts share in `lib/`. The files are divided by how long each took when last timed (`file-times.json`); a file that is not in there yet is guessed from its length. When the six machines drift apart, download the `results-…` artifacts of a run on `dev` into one folder and run `node e2e/summarise-results.mjs <folder> --machines=6 --update-times`.

## The nightly run

`node tools/nightly.mjs` runs the slow checks once a night instead of for every pull request: `npm ci`, the full suite with `--jobs=3` (press sweep, rough edges and the timing tests included), then the rough-edges check again with screenshots in all three themes, then the full-size book's laptop scan with screenshots (`full-book-shots/`). It runs on a worktree of `origin/main` and writes `report.md`, `report.json`, the logs, the failure screenshots and the shots into `hilight-nightly-results/<date>/` beside the checkout (`--results=<dir>` to change it). A failure is called new when the last report did not have it; for each new failure the report names the pull requests merged since the last report that changed the test's file, or else the app. Tests listed in `knownDefects` are reported apart and do not count. The package audit runs as its own nightly GitHub Action (`.github/workflows/nightly-audit.yml`), not in the deploy.

## The library of current screenshots

`node tools/screen-library.mjs --only <scene or state,...>` takes those screens with `screens.mjs`, in light, sepia and dark (`--themes` for fewer), and puts them into the project's shared library (`/mnt/project-files/current-screens/`, or `--library <dir>`, or `$HILIGHT_SCREEN_LIBRARY`) in place of their old pictures. `INDEX.md` there lists every state of the catalog (`screens-catalog.mjs`) with, per size and scheme, its file, when it was taken, the commit and whether that commit is on main. `--all` takes every screen, `--from <dir>` stores an earlier `screens.mjs` run (it writes `results.json` beside its `index.md`), and `--list` prints what the library holds, oldest first. A state that cannot be reached keeps its old picture, marked in the index with why the new one failed.
