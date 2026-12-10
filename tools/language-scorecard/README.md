# Language scorecard

How well each of HiLight's 21 languages works for a reader, on the same columns for every language (story A1 of the
six-week launch plan, 10 Dec 2026): words split right, a definition on the starter's first page, phrases with a
dictionary entry, form table, word family, word history, sentence translation on the device, starter book, book font,
Listen voice, and right-to-left or vertical text.

```bash
npm ci && npm run kiwi-model
node tools/language-scorecard/run.mjs            # about 10 minutes from the cloud
```

Each run goes into `runs/<date>/`: the first page of each starter as the app shows it (`first-page/<lang>.json`, from
`e2e/first-page.e2e.mjs` with `FIRST_PAGE_SPANS_ONLY=1`), the measures (`coverage.json`, `paradigms.txt`,
`families.txt`, `splits.txt`), the merged `scorecard.json` and the page.

| File | What it does |
|---|---|
| `kaikki-digest.mjs` | Shrinks a language's Wiktextract export (English Wiktionary, kaikki.org) to entries, flags and forms. |
| `coverage.ts` | First-page words with a definition, with a word history, known to the dictionary; first-page phrases with an entry. Uses the app's own word keys, fallback rules and phrase look-up forms. |
| `facts.json` | Hand-kept facts and judged numbers (split slips read one by one, fitting shares from the first-page reviews, starter books, fonts), each with its source. Update it when a story changes one. |
| `build.mjs` | Merges everything into `scorecard.json` and names each language's three weakest columns against the targets. |
| `page.mjs` | Draws the page. |

What the cloud can't measure, and why: whether a definition fits (needs the app's live Wiktionary answers; Wiktionary
refuses the cloud, so they are recorded on the Mac with `tools/first-page-check`), how good the on-device translation
is (the model files are on GitHub Pages, out of the cloud's reach; `tools/mac-morning/translation-check.sh`), Listen
voices (the reader's device), and Thai's first page (no starter book).

"Definition found" is an upper bound: a definition found can still be the wrong sense. Where a person judged the fit,
the scorecard colours the cell by the fitting share.
