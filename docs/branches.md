# Branches: dev and main

Ane, 20 Dec 2026: "let's use a dev branch consistently for better CI", and "we don't merge it to main before we're all done with the updates and know that it runs perfectly".

## The two branches

- **`main`** is what readers get. Every push to `main` is deployed to the live site by [`deploy.yml`](../.github/workflows/deploy.yml), and a change of version in `package.json` is published as a release by [`release.yml`](../.github/workflows/release.yml).
- **`dev`** is where the work of a sprint comes together. Nothing on `dev` reaches readers. It can be tried on [the dev site](dev-site.md).

## How a change travels

1. Start a branch from the latest `dev`: `git fetch origin dev && git checkout -b <branch> origin/dev`.
2. Before you open a pull request that changes the app, run `node tools/tests-for.mjs`: about five minutes of the browser tests that your change is most likely to break ([`e2e/README.md`](../e2e/README.md)).
3. Open the pull request **into `dev`** (base `dev`), never into `main`. If it changes the app, say in it how much complexity it adds and why: `node tools/code-measures/choices.mjs` counts it ([`code-measures.md`](code-measures.md#what-your-change-adds)).
4. The pull request must pass its checks: **Checks** (type check and unit tests), **Browser tests** (the actions readers use most) and, when it changes the app, the **Speed budget**, which compares the pull request with the `dev` commit it starts from. Plain-English text goes through the text check, and no test is left failing.
5. Put the label `ready to merge` on it: `gh api -X POST repos/enanae/hilight/issues/<number>/labels -f 'labels[]=ready to merge'`. It is then tested with the newest `dev`, by all the browser tests, and merged if they pass (the next section). Do not merge it yourself.
6. When the updates in `dev` are to go live, they go out from a release branch, as below. Only the coordinator, or the thread the coordinator hands the release to, does this.

## The line for merging

Ane, 26 Dec 2026: "why do our browser tests keep failing? can't we catch them at an earlier stage?" On 25 Dec, 27 of 37 full runs on `dev` failed. Seven causes failed every time, kept `dev` failing for 11 hours, and would all have been found by a full run before the merge. So the full run now comes first. GitHub's own merge queue is only for repositories owned by an organisation, so [`merge-line.yml`](../.github/workflows/merge-line.yml) and `tools/merge-line.mjs` do it.

It is in use since version 2.5.0 came out (27 Dec 2026).

1. **Joining the line.** Put the label on when the pull request's own checks are green. One whose checks failed or are still running is sent back.
2. **Testing.** Up to six pull requests are joined with the newest `dev`, oldest first, and get the type check, the unit tests, the check of the built app and all the browser tests. This takes about 15 minutes. One run goes on at a time.
3. **Merging.** If everything passes, they are merged in that order, and the answer is kept on `dev`. `dev` is then not tested once more: it holds exactly what was tested.
4. **When a test fails twice.** The failing tests are run on each of the pull requests alone. Those on which they fail are sent back, and the others are tried again. When the tests fail only on all of them together, the last one is sent back.
5. **Being sent back.** The label goes away, and a comment says why. Correct it, wait for the checks, and put the label on again.

- The line starts again by itself while any pull request waits in it. GitHub starts nothing for a label put on a pull request that conflicts with `dev`: merge `dev` into it first.
- A new push while the pull request is being tested sends it back, because something else would be merged than was tested. The others in that run are still merged, and `dev` is tested as it then is with the next in the line. Take the label off before you push.
- Two kinds are tested alone, and a comment then asks you to merge them by hand: a change of a workflow (`.github/workflows/`), which GitHub does not let a workflow merge, and `main` into `dev`, which needs a merge commit so that its history comes along. After that merge the tests are not run again, because `dev` holds just what was tested.
- A test that fails once and then passes does not stop a merge. It is kept in the list of tests that give different answers (`node tools/dev-gate.mjs changing`).
- A merge by hand while others are being tested sends the last of them back. Keep it for urgent fixes.

## When a browser test fails on `dev`

This is rare with the line above, but a merge by hand can still bring a failure. Nothing is merged into `dev` while a browser test keeps failing there, apart from the merge that fixes it. Every pull request into `dev` shows this as the status **All browser tests on dev**. While it is red, do not merge.

- **Which failures count.** A test that fails in the full run is run once more on the same machine. If it fails again, merging stops. If it passes the second time, merging goes on, but the job "Report" still fails and names the test: it gives different answers on the same code, and it is repaired by the thread that looks after the tests.
- **Merging the fix.** Put the label `fixes a failing test` on the pull request: `gh api -X POST repos/enanae/hilight/issues/<number>/labels -f 'labels[]=fixes a failing test'`. GitHub then runs only the failing tests on it, and the status turns green once one of them passes there. Undoing the merge that caused the failure is also a fix. A pull request that changes nothing about the failure does not get the label.
- **When merging starts again.** After each merge, the failing tests alone are run on `dev`. When they pass, the status turns green on every open pull request by itself, usually within ten minutes and before the next full run ends.
- **Which tests fail now.** The status on your pull request names them, and `node tools/dev-gate.mjs failing` lists them all. `node tools/dev-gate.mjs changing` lists the tests that passed only the second time.

The rule was written down on 20 Dec 2026, but nothing checked it: from 23 to 25 Dec, 34 of 44 full runs had a failure, and one test failed for ten hours while other changes were merged. The work is done by `tools/dev-gate.mjs`, `dev-gate.yml` and the end of `browser-tests.yml`.

## GitHub's machines

GitHub runs 20 jobs at once for this project, and everything shares them: each pull request's checks, the full tests on `dev`, and putting a version on the live site. On 23 Dec 2026 a deploy waited 27 minutes behind queued tests. So the long jobs of all runs together take at most 17 machines, and the rest stay free for deploys and short checks:

| Long job | At once |
|---|---|
| All browser tests (the line for merging, `dev` and release branches together) | 6 |
| Most used actions, on pull requests | 4 |
| WebKit speed check, on pull requests | 2 |
| WebKit memory checks, on pull requests | 3 |
| Only the failing tests, while a test fails on `dev` or in the line for merging | 2 |

A job over its number waits in line and starts by itself. This is done with `concurrency` groups in `browser-tests.yml`, `speed-budget.yml` and `dev-gate.yml`. A new job that takes longer than about five minutes gets such a group too, and a row here.

## Releasing from `dev`

`dev` is never closed for a release (Ane, 22 Dec 2026: "a lot of threads are waiting over 1h for the dev to release. can they not do something else meanwhile?"). The release is tested and goes live from a branch of its own, so that what lands in `dev` meanwhile does not change it.

1. Put the version and its notes into `dev` ([`releasing.md`](releasing.md)). Then make the branch at the commit to release: `git push origin <commit>:refs/heads/release/<version>`.
2. Open the pull request from `release/<version>` into `main`. The checks of the built app and the unread-text check run on it, and the speed budget compares it with `main`.
3. Before it merges, on that same commit:
   - every check is green;
   - the full browser test suite has passed. GitHub runs it by itself on every push to a `release/` branch (**Browser tests**);
   - the walk through the app in the iPhone's Safari has passed, and someone has looked at its pictures ([`iphone-safari.md`](iphone-safari.md)). It also runs by itself on every push to a `release/` branch (**iPhone Safari check**);
   - an update from the version live now, with a well-used reader's data, loses nothing, also after closing and opening the app again, and after going back to the version before.
4. A fix found on the way goes into `dev` as any other, and is cherry-picked onto the release branch. Nothing else is added to the release branch. The tests the fix touches are run again.
5. Merge it with a merge commit, not a squash. Check that the deploy, its live check and the release are green, then merge `main` into `dev`, also with a merge commit.

## Urgent fixes

Ane, 20 Dec 2026: "urgent fixes still go in on Fridays". A fix that readers need before the sprint is done (a crash, lost words, a promise the app breaks) does not wait for `dev`:

1. Start its branch from `origin/main` and open the pull request into `main`, with the same checks as any other.
2. Once it merges, merge `main` into `dev` at once (a pull request from `main` into `dev`), so `dev` has the fix too.
3. Its reader text is not held up by the unread-text check: send it to the thread "Check every new sentence by hand" straight after it merges.
4. On Friday, the week's urgent fixes on `main` come out as that week's version ([`releasing.md`](releasing.md)).

Anything that is not urgent goes into `dev`.

## After `dev` reaches `main`

`dev` carries on: nothing needs to be reset, because merging `main` into it gives both the same history. If `dev` and `main` ever drift apart, merge `main` into `dev`; never force-push either branch.
