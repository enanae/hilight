# Measuring the code

With each new version, HiLight's code and its tests are measured, and the numbers are added to [the table of measurements](https://github.com/enanae/hilight/tree/measurements). Nobody has to ask for them. They come from the code health plan of December 2026, and the first rows of the table are where the plan began and its goals.

To see today's numbers: `node tools/code-measures/measure.mjs`. It takes under a minute, and needs the `gh` command, signed in.

## What each column means

| Column | What is counted |
| --- | --- |
| Full browser test runs that passed | The runs of all the browser tests on `dev` in the last seven days that came to an end. A run fails when any test failed, even if that test passed the second time. |
| Longest time a test kept failing | From the first full run on `dev` where a test failed twice to the first answer where it passes ([`branches.md`](branches.md)). |
| Usual time from a merge to the full result | The median time from a merge into `dev` to the end of the first full run that holds that merge. |
| Functions over 300 lines, Longest function | Every function in `src/`, with the functions inside it. |
| Files lying loose in `src/app` | Code files in the folder itself, not in the folders inside it. |
| Files that ask which language it is | As in [`language-questions.md`](language-questions.md), without the files that belong to one language. |

Long functions are only a warning sign. What we want is that each file has one job.

## Two numbers that differ from the plan

- **From a merge to the full result.** The plan says 47 minutes at the start. That counted only the merges that got a run of their own. Most merges don't: when merges come close together, only the newest waiting one is run. Counted for every merge, it was 72 minutes.
- **Files that ask which language it is.** The plan says 67 at the start, because it counted only direct comparisons such as `lang === 'ko'`. Lists and tables with a row for some languages ask the same thing, and with those there were 117. The goals are still those of the plan.

One number of the plan is not measured here, because it can only be counted when it happens: how many code files have to be edited to add a language. It was 20 for Ukrainian.

## If the numbers are missing

The table is on a branch of its own, `measurements`, which holds nothing else. The job "measure" in [`release.yml`](../.github/workflows/release.yml) writes it after the release is published. To measure a version again, start the workflow "Release" by hand: its row is replaced.
