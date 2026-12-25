# Branches: dev and main

Ane, 20 Dec 2026: "let's use a dev branch consistently for better CI", and "we don't merge it to main before we're all done with the updates and know that it runs perfectly".

## The two branches

- **`main`** is what readers get. Every push to `main` is deployed to the live site by [`deploy.yml`](../.github/workflows/deploy.yml), and a change of version in `package.json` is published as a release by [`release.yml`](../.github/workflows/release.yml).
- **`dev`** is where the work of a sprint comes together. Nothing on `dev` reaches readers.

## How a change travels

1. Start a branch from the latest `dev`: `git fetch origin dev && git checkout -b <branch> origin/dev`.
2. Open the pull request **into `dev`** (base `dev`), never into `main`.
3. The pull request must pass its checks: **Checks** (type check and unit tests), **Browser tests** (the actions readers use most) and, when it changes the app, the **Speed budget**, which compares the pull request with the `dev` commit it starts from. Plain-English text goes through the text check, and no test is left failing.
4. Merge it into `dev`. Each push to `dev` runs **Checks** again, together with the browser check of the built app that `deploy.yml` runs before it publishes. It also runs all the **Browser tests**, divided over six machines; the job "Report" names each test that failed. This is where pull requests that each passed alone first meet, so a red run on `dev` is fixed at once by the thread whose merge turned it red, and nothing else is merged until then.
5. When the updates in `dev` are to go live, they go out from a release branch, as below. Only the coordinator, or the thread the coordinator hands the release to, does this.

## GitHub's machines

GitHub runs 20 jobs at once for this project, and everything shares them: each pull request's checks, the full tests on `dev`, and putting a version on the live site. On 23 Dec 2026 a deploy waited 27 minutes behind queued tests. So the long jobs of all runs together take at most 15 machines, and the rest stay free for deploys and short checks:

| Long job | At once |
|---|---|
| All browser tests (`dev` and release branches together) | 6 |
| Most used actions, on pull requests | 4 |
| WebKit speed check, on pull requests | 2 |
| WebKit memory checks, on pull requests | 3 |

A job over its number waits in line and starts by itself. This is done with `concurrency` groups in `browser-tests.yml` and `speed-budget.yml`. A new job that takes longer than about five minutes gets such a group too, and a row here.

## Releasing from `dev`

`dev` is never closed for a release (Ane, 22 Dec 2026: "a lot of threads are waiting over 1h for the dev to release. can they not do something else meanwhile?"). The release is tested and goes live from a branch of its own, so that what lands in `dev` meanwhile does not change it.

1. Put the version and its notes into `dev` ([`releasing.md`](releasing.md)). Then make the branch at the commit to release: `git push origin <commit>:refs/heads/release/<version>`.
2. Open the pull request from `release/<version>` into `main`. The checks of the built app and the unread-text check run on it, and the speed budget compares it with `main`.
3. Before it merges, on that same commit:
   - every check is green;
   - the full browser test suite has passed. GitHub runs it by itself on every push to a `release/` branch (**Browser tests**);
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
