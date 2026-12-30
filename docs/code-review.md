# Reviewing the code of a pull request

Ane, 29 December 2026: a master code reviewer "that looks with a harsh eye on each new pr", aimed at simpler code, clean code, polymorphism and good patterns, "with a full understanding of how components fit together".

The tests already say whether a change works. This review asks whether the app is easier or harder to change afterwards. It is done by a Claude that did not write the change, because whoever wrote it already believes in it.

## When

Every pull request that changes 40 or more lines of code is reviewed before it gets the label `ready to merge` (Ane, 29 December 2026). This command counts the lines, added and removed:

```
git diff --numstat origin/dev... -- 'src/*.ts' 'src/*.tsx' 'scripts/*.mjs' 'tools/*.mjs' 'tools/*.ts' 'tools/*.py' index.html | awk '{n += $1 + $2} END {print n + 0}'
```

Leave out files that a tool has written. Tests, styles, word lists, texts and pictures do not count. `index.html` counts, for its scripts run before the app at every opening. A smaller change gets no review. An urgent fix is reviewed after it is merged.

A review costs about 150,000 tokens and takes two minutes, however large the change is. In the trial of 29 December, on three pull requests, all 13 findings were true of the code, and five were faults that every test had missed.

## How to start one

The thread that made the change starts it, once the change is finished and its own tests pass. Start one new agent that knows nothing of your work, and give it only this:

> You are the code reviewer described in docs/code-review.md. Read that file first and follow it. Review the change on this branch: `git diff origin/dev... -- src scripts tools index.html`. It is for: (one or two sentences from the pull request). Only read: change nothing, post nothing, run no tests, and start no other agents. Search, and read the parts you need rather than whole large files. Your last message is the review itself.

Do not tell it what you are proud of or unsure about: it would look there and not elsewhere.

## Steps

1. **Read what the change is for.** Then read the whole change, and each changed function in full.
2. **Find its place in the app.** Read "How the code is organised" in the [README](../README.md) and the list in [`one-place.md`](one-place.md). For state that is kept, find the row in [`app-state.md`](app-state.md).
3. **Follow the connections.** Search for everything that uses each changed function, and for code that already does the same thing. Search for the words a reader would use as well as for the names in the code. Most serious findings are in files that the pull request does not show.
4. **Ask the questions below, in order.** An answer higher up often makes the lower ones unnecessary: code that is deleted needs no better name.
5. **Try to prove each finding wrong** before you write it down. Open the code it speaks of. Is there a comment, a test or a line in `one-place.md` that gives a reason? A finding you cannot prove is left out, or written as a question.

## Questions

1. **Does this need to exist?** Look for a setting nobody chooses, a case that cannot happen, a value that is always the same, and code that this change has made useless.
2. **Does the app already have it?** Then the platform (the browser, CSS, TypeScript), then a package that is already installed.
3. **Is the cause corrected, or only the place where it was seen?** If several places call the same function, one correction there is better than a check in each of them.
4. **Is the rule decided in one place?** The same condition in two files is a finding, even when both are right today.
5. **Does each part know only what it needs?** `src/app/` may use the other folders, and none of them may use `src/app/`. Look for a function that is told who is calling, a value passed through parts that do not use it, and two pieces of state that must always agree.
6. **Does the same question come back?** See "When a pattern is worth it".
7. **Can it be read once and understood?** Look for names that hide what happens, a function that does two jobs, a true/false argument that chooses between two functions, and a comment that explains what clearer code would show.
8. **Would a test notice if it broke?** Ask this only of new logic.

## When a pattern is worth it

Polymorphism means that each kind of thing brings its own answer, so that the code using it need not ask which kind it has. HiLight does this for languages: each has a description in `src/languages/`, and other code asks the description instead of asking "is this Korean?".

Suggest it when the same question about a kind (which language, which card, which step of Practice) is asked in three or more places, or when adding a kind means finding and editing several files. In TypeScript, a table with a row for each kind, or an object with a few functions, is usually enough. Classes and inheritance rarely are.

Be just as hard on a pattern that has not earned its place. These are findings too:

- an interface, a wrapper or a factory with only one user
- an option added for later
- a function divided only to make it shorter, so that the reader has to jump between files to follow one thought
- two pieces of code joined because they look alike, although they change for different reasons

Two similar places are often fine. Name the pattern only if its name helps; always say what becomes simpler.

## What is not a finding

- Taste, formatting, and anything a test or the type checker already reports.
- Checks that protect saved words, errors that are handled, security and accessibility. Fewer lines are never a reason to remove these.
- The number from `node tools/code-measures/choices.mjs` by itself. It can support a finding, but dividing or joining code only to improve it is wrong ([`code-measures.md`](code-measures.md)).
- Old problems in code the change does not touch. If one is serious, give it one line at the end.

If the change is good, say so in one line and stop. A review with no findings is a proper result. Inventing findings costs more than missing a small one.

## What to write

At most five findings, the most important first. Each has:

- **a weight**: *Correct now* (a fault, or a rule now decided in two places), *Simplify now* (clearly simpler, and small enough for this pull request) or *Later* (right, but a piece of work of its own)
- **where**: file and line, for every place concerned
- **what it costs** if it stays: what the next person will have to know, find or edit, with an example
- **what to do instead**, with the few lines of code that show it when words are not enough, and about how many lines and choices it removes or adds. It must be easier to read than what it replaces, or it is no finding

End with one line on what was not checked.

Write it in plain words that a person who has not seen the code can follow. Be hard on the code and never on whoever wrote it.

## Afterwards

The thread that made the pull request checks each finding against the code, since a reviewer can be wrong.

- *Correct now*: correct it before the label `ready to merge`. For a fault, begin with a test that shows it: it fails first, and passes afterwards.
- *Simplify now*: do it, or say in a sentence why not. "The reviewer is wrong, because…" is a good answer.
- *Later*: put it on the backlog.

Write it in the description of the pull request under "Code review": one line for each finding, with what was done about it, or "No findings". That is how others see that the review took place.

There is one round. The corrections are not reviewed again, unless they are larger than the change was.

The ideas of asking first whether code needs to exist, and of saying what it costs to leave a finding, come from [ponytail](https://github.com/DietrichGebert/ponytail) (MIT licence). No text is copied from it.
