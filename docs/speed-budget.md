# The speed budget

Ane reads long books on an iPhone. On 13 Dec 2026 the reading page got laggy again after a day of merges, and nothing
had measured speed before those changes went out. The speed budget is that measurement. It runs on every pull request
that changes the app, and the pull request does not merge while it fails.

## What it measures

One reader's minute, on a phone-sized screen, with the full-size 17-chapter book and the well-used reader (4,000 saved
words, phrases, notes, practice) and the real tables of word forms:

1. reopen the app on the book,
2. tap a word,
3. press Next word four times,
4. press a level,
5. close the panel,
6. scroll the page three times with the finger,
7. tap another word and open it in Vocabulary.

For each step it keeps the **longest frame** (the longest time the page could not answer) and the **time blocked in
all** (each long frame's time past 50 ms, added up: what a reader feels as lag).

A second check in the same file scrolls the page with a laptop's wheel (`laptopWheelScrollingStaysSmooth`, 1440 × 900,
the same book and reader). It fails when the page puts a wheel listener that can cancel the scroll on the book or above
it (in text that runs across), because each turn of the wheel then waits for the page's code, and when 40 turns down
and back up make the page work (script, style and layout) longer than `WHEEL_BUDGET` at 4x slower. To see where that
time goes: `PROBE_PROFILE=1 node e2e/run.mjs --files=scroll-probe.e2e.mjs` (it also scrolls a long Korean book).

It runs in two browsers, because Safari and Chrome are slow at different things:

Reopening the app is judged by the shortest of its tries too: one frame draws the page then, and on a busy machine the
same build took anything from 198 to 574 ms (24 Dec 2026). A busy machine only ever adds time, so the shortest try is
the app's own; work added to that frame is in every try, the shortest one too. The app is reopened up to ten times, until one
try is within the budget. The median has a budget as well, for a slowdown that comes only some of the time.

| Check | Where | How it judges |
| --- | --- | --- |
| `e2e/speed-budget.e2e.mjs` | Chrome, processor slowed 4x, Long Animation Frames | each step against a fixed budget (`BUDGETS` in the file) |
| `tools/speed-budget-webkit.mjs` | WebKit (Safari's engine), gaps between frames | the pull request's build against its base's build, measured in turns on the same machine; a step may be at most 1.5x + 60 ms slower (frame) and 1.5x + 120 ms (blocked) |

| `tools/update-probe.mjs` | Chrome 4x slower (judged) and WebKit (reported) | an update as a reader lives it: the base build opens the reader's data (with names an earlier version glued onto ordinary words), the site switches to the pull request's build, the reader reads on while it downloads, then the app is opened again and the new version's first open, with its one-time work, must stay within `UPDATE_BUDGET`. Run three times beside three runs of an update that changes no code (the base build under a new service worker); the median passes within the budget, or up to 1,000 ms blocked above the no-change median (when the first two runs are within the budget, the median is too, and the rest are not run) (`--judge … --against …`): one run on a shared CI machine swung from 2.1 to 4.3 s, and a slower machine measured 4.8-5.1 s with no app change |

All three run in `.github/workflows/speed-budget.yml` on every pull request that touches `src/`, `public/` or the build.

A push that leaves the change to the app as it was is not measured again when that change passed within the last day:
more tests, documents, or the newest `dev` merged in. The job **same-change** compares it with the runs before
(`tools/same-app-change.mjs`), and the other checks then say "skipped", which counts as passed. So push such work
freely. A changed line in the app, or beside a line you changed, is measured.

## When many pull requests wait

On 25 Dec 2026 ten pull requests waited over 40 minutes each. The WebKit speed check took 15 minutes, and two run at a
time. It now takes about 8: the Korean pack's memory has moved to the memory checks, and of the six runs of the update
check the last four are made only when the first two do not settle it. Look at these before raising the number of
machines, which deploys share (`docs/branches.md`, "GitHub's machines").

## One-time work after an update

A change that adds work to run once on the reader's existing data (giving levels back, moving words, splitting
names) runs it on the first open after the update, while the reader is reading. That work must go in small pieces
(`slicePauses`, `runSliced`) or touch only what it changes; it must never split, mark or scan the whole chapter or
the whole vocabulary in one go. The update check above catches it. To try one by hand:
`npx vite build --outDir /tmp/old` on the old commit, the same for the new one, then
`node tools/update-probe.mjs --old /tmp/old --new /tmp/new --detail` (or `--profile p.cpuprofile`).

## Memory in WebKit

iOS closes a page at about 1,060 MB, and Safari keeps memory that Chrome gives back at once. So every pull request
that changes the app also runs `tools/webkit-memory.mjs` in WebKit, Safari's engine, for each stack that once grew
without end or might (the `webkit-memory` jobs of the workflow, two stacks in each):

| Stack | Fails when |
|---|---|
| Korean pack, a book of a million characters, 100,000 saved words, 120 Next words | more than 2,100 MB in all |
| Chinese pack, or Japanese pack, a long book, 30,000 words, 60 Next words | more than 2,100 MB in all |
| Translation on the device, 30 Next words | more than 1,850 MB in all |
| The Piper voice reading each word, 30 Next words | more than 2,050 MB in all |
| Adding a backup of 30,000 words | 450 MB more than on the start page |
| HiLight closed at five moments while that backup is added, and started again (`tools/backup-closed.mjs`) | 450 MB more than on the start page, or any part of the backup missing |

The first four are on all that WebKit's processes hold together on GitHub's machines, which is more than a page holds on
an iPhone: they catch a change, and do not say how near an iPhone is to closing the page. Each is about 150 MB above the
most seen in 25 runs of 24 and 25 Dec 2026. A new version of Playwright's WebKit may need new numbers. Until then the
limit was on how much more reading on held than opening the book, which gave different answers on the same code: a run
that happened to open the book with less memory failed.

These limits are on the most Safari's engine holds, so a run stops at the step that goes over one, and names that step.
The Chrome tests of a long book (`long-book-memory`) and of many photos (`book-pictures`) stop the same way. The tests of
what is left after clearing up (`long-session`, `long-stepping`, `pack-work-ends`) go on to their end: there a short
rise is no failure. The most held varies a lot between runs of the same code: adding 30,000 words took between 241 and
448 MB in 83 runs (24 and 25 Dec 2026), so compare several runs before looking for a cause in a change.

Found this way (21 Dec 2026): with the translation on the device, each word checked twice whether the engine and its
model were stored, and Safari loaded those 40 MB of files into memory at each check: about 80 MB more for each word,
up to 3 GB. Stored files are now looked up once a visit (`src/downloads/file-store.ts`). Rule: never read the Cache API for
a large file just to see whether it is there more than once a visit.

## The same work for a small and a large library

`node e2e/run.mjs --files=library-growth.e2e.mjs` (about a minute and a half) takes a reader's most used steps in the
same long book with 500 and with 30,000 saved words, and with 1 and 6 books on the shelf: tap a word, mark it, Next word,
close the panel, scroll, go to another chapter. It compares how many times each piece of the app's code runs, as Chrome
counts it, so a slow machine does not change the answer. It fails when a piece runs 10,000 times more for the larger
library, and names the file and line. Such code goes through all of the reader's words or books at that step: have it
look only at the words it needs, or stop once it has its answer.

## Every thread that changes the app

- Before asking to merge, check that the **Speed budget** checks on the pull request passed. Do not merge while either fails.
- Locally, in the cloud: `node e2e/run.mjs --files=speed-budget.e2e.mjs` (about 2 minutes). It prints each step's
  numbers and the script that held the page longest.
- `SPEED_DETAIL="scroll the page"` (or `all`) prints every long frame of that step with its scripts and their forced
  layout, which is usually enough to find the cause.
- WebKit cannot be installed in the cloud sessions; GitHub's machines run it. On Ane's Mac:
  `node tools/speed-budget-webkit.mjs --app http://127.0.0.1:4173/hilight/ --out head.json` and `--compare base.json head.json`.

## When a step fails

Find the cause and fix it; the failure message names the step and the script that held the page longest. If a change
really must make a step slower (a new feature that costs time), say so in the pull request and raise that step's budget
in `BUDGETS` in the same pull request, with the reason in a comment beside it.

## Found and fixed

- 13 Dec 2026: a touch or key on a page that had not moved laid out the whole chapter (read-past.ts).
- 13 Dec 2026: the first open after the update that gave back names glued to ordinary words split the whole chapter
  into words again in one go: 2.3 s at 4x slower. A correction now splits again only the paragraphs that hold its
  text (reader.ts `splitAgainWhere`), and an analyser that loads splits the chapter again a paragraph at a time, the
  screen first (`freshBlock`).

- 14 Dec 2026: laptop scrolling was a little laggy (Ane). A wheel listener meant for vertical text was on the
  scroller for every book, so each turn of the wheel waited for the page's code (scroller-watch.ts now listens only in
  vertical text). While scrolling, the bottom bar measured the whole chapter for "pages left" on every frame (now only
  when the chapter's size, layout or laid-out paragraphs change), the message line looked for footers several times a
  frame (now once a frame, and only when one can move), and finding the words on screen read the screen's size again for
  each word. Work while scrolling: about 1,050 ms to 550-690 ms at 4x slower.
- 15 Dec 2026: Vocabulary's first open took 0.9-1.3 s at 4x slower, over the speed test's 1.2 s. Its rows were styled
  twice: once closed and hidden, to give the slide-in a place to start from, then all over again when shown
  (comes-in.ts now leaves the panel's contents out of the closed pass). The book's 7,800 words were sorted with the
  language's collator, slow next to comparing numbers, once to group them and again for every order of the list and
  each key typed in the search (name-order.ts now puts them in order once). The list was grouped again three to five
  times while opening, for changes that changed nothing (an empty map of forms replaced by another, the notes coming
  in), and each row's level was worked out up to three times. First open after: 620-815 ms.
  Then each of the first 300 rows read its definition in a transaction of its own, twice for a word with no entry
  under the current key: the rows asked for at the same moment are now read in one transaction, once each, and handed
  back a few at a time (db.ts `definitionRow`). "open Vocabulary" blocked: 782 to 514 ms.
- 18 Dec 2026: the WebKit check's "Next word" step was about 100 ms blocked in some rounds and 340 ms in others, in
  the base build as much as in the pull request, so it could fail any change. A few seconds after reopening, once the
  book had been read, its "% known" (the bottom bar and the top strip) was counted for the first time in one piece: 200
  to 300 ms at 4x slower, wherever the reader was then. It is now counted in slices once the browser is idle
  (`CoverageTally.inSlices`, book-coverage.ts), and the book's phrases found later change only the strip's words inside
  them (`setPhrases`). Next word at 4x slower: 750-880 to 530-560 ms blocked.
- 18 Dec 2026: Practice's Start froze the page for 1.9 s at 4x slower on the full-size book before the first card:
  every sentence of the book was read in one task for the cards' sentences (`examplesBySection`, which now pauses
  between blocks), and Practice now starts that reading when it opens, not at the press.

- 23 Dec 2026: each time a definition was closed and the reader stayed on the page, all the saved words and all the words
  of the book were counted, to see whether the reader was new to the language (beginner-slip.ts). Ten saved words now
  answer that, and only they are looked at. Found by the first run of the check with 500 and 30,000 words.

## Moves and flashes: the stability probe

Speed is one half of a smooth page; the other is that nothing on it moves, flashes or changes size unless the reader
asked. `node e2e/run.mjs --files=stability-probe.e2e.mjs stability-probe` runs the surprise probe's tasks (phone in the
dark theme, laptop in the light one) and notes every frame where each control, heading and some of the book's words
are, and their text size (e2e/lib/stability.mjs): a small move to a new resting place (0.5-8 px), a move that comes
back within 600 ms, a change of text size, and anything shown or hidden for under 200 ms. It also films each task, and
`python3 tools/flash-frames.py <out>/frames/<size>` looks in the film for frames unlike those either side (flashes).
`STABILITY_ONLY=<task name pattern>` runs only some tasks; `STABILITY_SLOWDOWN=1` runs the phone at full speed, which
separates real moves from frames a slowed page took long to draw. A one-frame finding needs checking in the film: the
probe reads the page at the start of a frame, before the app's own callbacks in that frame may put things back.
First run (18 Dec): no flashes. Fixed: laptop Sort's list rows moved up 8 px after each answer (a row's "Seen 16 times"
wrapped under a long word, "Known" did not; the answer column now keeps the room of the longest); Contents rows moved
0.8 px when "Viewing" came under a chapter's name. Meant, and left: the word's knock when it is marked, sheets sliding,
text size and line spacing changes, Sort's named Undo changing width.

## Known costs inside the budgets (13 Dec 2026)

- The word family file (`families.ts`, `parseFamiliesInSlices`) is read once the browser is idle after reopening:
  about 400 ms at 4x slower in all, now in slices.
- Closing the word panel with Escape runs the shortcuts' key handler for about 150 ms at 4x slower.
