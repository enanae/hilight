# Branches: dev and main

Ane, 20 Dec 2026: "let's use a dev branch consistently for better CI", and "we don't merge it to main before we're all done with the updates and know that it runs perfectly".

## The two branches

- **`main`** is what readers get. Every push to `main` is deployed to the live site by [`deploy.yml`](../.github/workflows/deploy.yml), and a change of version in `package.json` is published as a release by [`release.yml`](../.github/workflows/release.yml).
- **`dev`** is where the work of a sprint comes together. Nothing on `dev` reaches readers.

## How a change travels

1. Start a branch from the latest `dev`: `git fetch origin dev && git checkout -b <branch> origin/dev`.
2. Open the pull request **into `dev`** (base `dev`), never into `main`.
3. The pull request must pass the same checks as before: **Checks** (type check and unit tests) and, when it changes the app, the **Speed budget**, which compares the pull request with the `dev` commit it starts from. Plain-English text goes through the text check, and no test is left failing.
4. Merge it into `dev`. Each push to `dev` runs **Checks** again, together with the browser check of the built app that `deploy.yml` runs before it publishes. This is where pull requests that each passed alone first meet, so a red run on `dev` is fixed at once by the thread whose merge turned it red.
5. When the sprint's updates are all in `dev` and proven, one pull request takes `dev` into `main`. Only the coordinator opens and merges it, once:
   - every check on `dev` is green, including the browser check of the built app;
   - the full browser test suite has passed on `dev` (`node e2e/run.mjs`, one run at a time, on Ane's Mac);
   - the speed budget passes for the whole of `dev` against `main` (it runs on that pull request by itself).
   - every sentence a reader sees has been read by hand: the **unread-text** check lists any that has not (`tools/wording/unread.mjs`). Send those to the thread "Check every new sentence by hand"; once they are read and fixed, that thread runs `unread.mjs --mark-read` and commits `tools/wording/read-text.txt`.

   Merge it with a merge commit, not a squash, so `dev` and `main` keep the same history.

## Urgent fixes

Ane, 20 Dec 2026: "urgent fixes still go in on Fridays". A fix that readers need before the sprint is done (a crash, lost words, a promise the app breaks) does not wait for `dev`:

1. Start its branch from `origin/main` and open the pull request into `main`, with the same checks as any other.
2. Once it merges, merge `main` into `dev` at once (a pull request from `main` into `dev`), so `dev` has the fix too.
3. Its reader text is not held up by the unread-text check: send it to the thread "Check every new sentence by hand" straight after it merges.
4. On Friday, the week's urgent fixes on `main` come out as that week's version ([`releasing.md`](releasing.md)).

Anything that is not urgent goes into `dev`.

## After `dev` reaches `main`

`dev` carries on from where `main` now is: nothing needs to be reset, because the merge commit is on both. If `dev` and `main` ever drift apart, merge `main` into `dev`; never force-push either branch.
