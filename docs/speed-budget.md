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

It runs in two browsers, because Safari and Chrome are slow at different things:

| Check | Where | How it judges |
| --- | --- | --- |
| `e2e/speed-budget.e2e.mjs` | Chrome, processor slowed 4x, Long Animation Frames | each step against a fixed budget (`BUDGETS` in the file) |
| `tools/speed-budget-webkit.mjs` | WebKit (Safari's engine), gaps between frames | the pull request's build against its base's build, measured in turns on the same machine; a step may be at most 1.5x + 60 ms slower (frame) and 1.5x + 120 ms (blocked) |

Both run in `.github/workflows/speed-budget.yml` on every pull request that touches `src/`, `public/` or the build.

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

## Known costs inside the budgets (13 Dec 2026)

- The word family file (`families.ts`, `parseFamilies`) is read in one piece once the browser is idle after reopening:
  about 400 ms at 4x slower. It often falls in the Next word step.
- Closing the word panel with Escape runs the shortcuts' key handler for about 150 ms at 4x slower.
