# First-page check

Opens each starter book in the real app and records, for every different word from the first page on (at least 200
different words), what the word panel shows: Context, Define, Forms, the Fix list and its two tools. The phrases in
`phrases.json` are chosen with the mouse and recorded too. See `e2e/first-page.e2e.mjs`.

Record on a computer that Wiktionary answers (it refuses the cloud):

```bash
FIRST_PAGE_LANGS=de,ja,ar FIRST_PAGE_FETCH=1 FIRST_PAGE_OUT=<dir> FIRST_PAGE_CACHE=<dir>/wiktionary.json.gz \
  FIRST_PAGE_PHRASES=tools/first-page-check/phrases.json node e2e/run.mjs --files=first-page.e2e.mjs
```

Replay anywhere, with the same cache and without FIRST_PAGE_FETCH: answers not recorded are listed in each
`<lang>.json` under `missing`.
