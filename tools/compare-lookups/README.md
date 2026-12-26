# Compare looking words up, before and after a change

`src/dictionary/lookup.ts` finds a word's definitions in many ways, one after another. A change that only moves its
code must give every word the same definitions as before, in all 23 languages. This tool checks that:

```bash
node tools/compare-lookups/compare.mjs                       # the working folder against origin/dev
node tools/compare-lookups/compare.mjs --only de,ar          # two languages, while working on a change
node tools/compare-lookups/compare.mjs --base <commit> --out <folder>
```

It takes about eight minutes for all languages.

It looks the same words up with the code before and after the change, and compares each answer and the requests made for
it, in their order. It prints one line per language, shows the first differences, and ends with exit code 1 when there are
any. A change that is meant to change definitions can use it too: the list of differences is then what the change does.

## What is looked up

About 320 words a language (`words/<language>.json`): the first 300 different words of the starter book, as the reader
meets them, and the words of `hard-words.json`, each of which is found in a way of its own. For most languages also about
20 phrases. Each word is looked up in 20 situations, among them:

- for the first time, a moment later, in another session, twice at once, and with "Try again"
- when Wiktionary is too busy to answer some requests
- when the reader leaves while the first, second or fourth request is being made, and looks it up again
- offline, with and without the downloaded dictionary, and online again afterwards
- in a dictionary the reader set up instead of Wiktionary

## Where the answers come from

Nothing is sent to the network (`answers.ts`), so both versions get the same answers, and so does every run. The clock that work in
slices looks at stands still (`browser-parts.mjs`), so that a busy computer gives the same result as a quiet one:

- Wiktionary's real answers, recorded for some of the words: `recorded.json.gz` here, and those of the first-page check
- for other words, the definitions of the downloaded dictionary, in the format Wiktionary uses

A word that is new to the list works at once with the second kind. To record Wiktionary's own pages for it, add it to
`hard-words.json`, make the lists again (`words.ts`) and run `record.mjs`. Each file says how at its top.

## What it does not check

- the refresh, in the background, of definitions kept from an earlier version of the app (unit tests do)
- how long a look-up takes (`e2e/speed-budget.e2e.mjs` does)
- which definition is chosen for a sentence, and everything else that happens after the look-up
