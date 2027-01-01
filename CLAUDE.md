# Working on HiLight

## Design

Before any design, mockup, build of a screen, or design audit, and before you ask Ane how the app should behave, read:
- [`docs/design-sessions.md`](docs/design-sessions.md): how to work: finding ideas, drawing, testing with readers, and showing Ane the options. Its short version and its checklist are for small changes too.
- [`docs/design-guidelines.md`](docs/design-guidelines.md): the principles behind HiLight's design, each with a check question. Name the principles a design relies on in its brief or studies page, and run the check questions on every screen you change.
- [`docs/style-guide.md`](docs/style-guide.md): what HiLight looks like, where things go, and why. Where the two disagree on a detail, the style guide wins.

Every drawing or mockup uses the app's own sizes, icons and parts, and passes `node tools/drawing-check.mjs` before Ane or a
reader sees it: see [`docs/drawing-check.md`](docs/drawing-check.md).

A design for the phone that is pressed often (the word panel, Practice, Sort) is compared with what is there today by
`node tools/thumb-simulation.mjs`: see [`docs/thumb-simulation.md`](docs/thumb-simulation.md) for what its numbers can and
cannot tell.

How far the eyes have to go, and past how much that looks alike, is compared by `node tools/eye-simulation.mjs`: see
[`docs/eye-simulation.md`](docs/eye-simulation.md). It cannot tell how annoying a split text is.

A key that is added or changed is tried in every country's layout first by `node tools/keyboard-simulation.mjs --layouts`,
since some layouts lack letters and signs: see [`docs/keyboard-simulation.md`](docs/keyboard-simulation.md).

Text a reader sees follows style guide 2.9 and [`docs/interface-text.md`](docs/interface-text.md): plain, familiar words in full sentences, and no coined labels.

## One place for each rule

A rule that a reader can notice is decided in one file, and everything else asks that file (Ane, 25 Dec 2026: "we don't
want important things like this to be spread out a million different places across the code"). Before you write a rule,
look for it in [`docs/one-place.md`](docs/one-place.md), which says where each rule is and what to do when it is not
there yet.

## Simplifying is part of every change

Every feature also makes the code it touches simpler, and every pull request that changes the app says how much
complexity it adds and why (Ane, 28 Dec 2026). Run `node tools/code-measures/choices.mjs` and put its last line in the
pull request, with the reason in a sentence if the number went up. Before you add a case, look for one that can go. No
test stops a high number, and dividing a function does not lower it. See
[`docs/code-measures.md`](docs/code-measures.md#what-your-change-adds).

## Code review

Every pull request that changes 40 or more lines of code is reviewed by a new agent before it gets the label
`ready to merge`, and faults it finds are corrected first (Ane, 29 Dec 2026). How to count the lines, start the review and
answer it: [`docs/code-review.md`](docs/code-review.md).

## Screenshots

There is one shared library of current screenshots: `/mnt/project-files/current-screens/`. It holds the latest picture of every screen, on phone and laptop, in light, sepia and dark, and its `INDEX.md` says what each picture shows and the commit it was taken at.

- To look at a screen, use its picture in the library. Take a new one only if the screen changed after the commit named in `INDEX.md`.
- To check your own change, take only the screens it touched: `node tools/screen-library.mjs --only <scene or state,...> --by "<thread title>"` (the names are the scenes and states of `e2e/screens.mjs`). This replaces those pictures in the library and leaves the rest as they are.
- Take the whole app again (`--all`) only after a change that reaches every screen, such as shared colours, type or spacing.
- Walkthroughs and audits start from the library and walk by hand only the screens or steps that changed since their pictures were taken.
- Walkthroughs with simulated readers use the device in [`docs/simulated-readers.md`](docs/simulated-readers.md). It measures what every walk asks of the thumb, the fingers on the keys and the eyes. Put those results in the report (Ane, 27 Dec 2026).
- To find what would get in readers' way in a version or a drawing, run a heuristic walkthrough: [`docs/heuristic-walkthrough.md`](docs/heuristic-walkthrough.md).

## Branches

Every pull request goes into `dev`, not `main`: start branches from `origin/dev` and open pull requests with base `dev`. `dev` goes to `main` only when a sprint's updates are done and proven, and only the coordinator does that. Before you open a pull request that changes the app, run `node tools/tests-for.mjs`: about five minutes of the browser tests your change is most likely to break. Do not merge into `dev` yourself: put the label `ready to merge` on the pull request when its checks are green, and it is merged once all browser tests pass on it together with the newest `dev`. See [`docs/branches.md`](docs/branches.md).

## Speed

Every pull request that changes the app must pass the **Speed budget** checks before it merges (Ane, 13 Dec 2026: the
page got laggy after a day of merges and nothing caught it). See [`docs/speed-budget.md`](docs/speed-budget.md). Run
`node e2e/run.mjs --files=speed-budget.e2e.mjs` yourself for any change to reading, the word panel, opening a book,
or anything that runs in the background while reading.

## Versions

A new version comes out every Friday, with reader-facing notes in `docs/release-notes.md`; GitHub publishes it as a release by itself. See [`docs/releasing.md`](docs/releasing.md). An urgent fix between Fridays raises only the last number.
