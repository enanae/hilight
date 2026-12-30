# What HiLight loads and prepares ahead, and when

As of 23 December 2026. For anyone adding a language, a pack or a screen: what is loaded today, what starts it, what
stops it, and what the reader still waits for.

`src/app/prepare-ahead.ts` decides when anything is loaded or worked out before the reader asks for it. It does one step
at a time, the nearest need first, and starts nothing while a book is being opened. To add something, name it in
`NEAREST_FIRST` where the reader needs it, and hand its work to `prepareAhead`. The rows marked "in turn" below go through it.

## Files

| What | When | Where |
|---|---|---|
| Start page | At once | `src/main.tsx` |
| Reader | At once when a book was open last time, otherwise once the start page is drawn | `src/app/reading-part-loader.ts` |
| Word panel, then places and dialogs | In turn, one after another: 5 s after the page has loaded, or once a book is shown | `src/app/lazy.tsx` |
| All files for use without a connection | In turn, 3 s after a book has opened or the page has loaded | `src/app/service-worker.ts`, `src/service-worker.js` |
| Word lists of the languages on the shelf | In turn, after a book has opened, and when a book in another language is added | `src/app/keep-offline.ts` |
| A new version | In the background; only the files that changed | `vite.config.ts`, `src/service-worker.js` |
| Tables of forms and word families, which the word panel shows an article, what a form adds, and a word's parts from | In turn, once a book is open | `src/app/reading-part.tsx` |
| A rebuilt copy of a dictionary the reader downloaded | In turn, when a book in its language is opened | `src/app/open-book.ts`, `src/app/offline-dictionaries.ts` |
| Language pack | If the reader said yes: before the page is drawn when all it split of the book is kept on the device, otherwise once the book is shown | `src/app/analysers.ts` |
| Practice records | In turn, once a book is open; at once on the start page | `src/main.tsx`, `src/practice/store.ts` |

## Opening the last book

These are read at the same time, and the page is drawn once all are there: the saved words, the book, the typeface for
the characters around the place where the reader left, the word lists, and what the language pack split of the book. The
book is found among the kept splits by its id on the shelf, the length of its file and the code that splits text
(`src/app/shown-book-name.ts`), so its text is not read through first.
Any other book opened from the shelf goes the same way. A pack that is not ready in time (`KEPT_PACK_WAIT_MS`) is not
waited for: the book is shown without it, and its page is split again when the pack comes.

A book that a pack has not split before waits on the loading page for as long as the pack gets further
(`src/while-it-moves.ts`). A worker silent for 45 seconds is ended and a new one started; a pack that gets no further for a
minute counts as failed, and the book is shown with the message that says so and offers Try again.

What a pack split of a book is written with each word's senses once and its places as numbers
(`src/text/analysers/kept-format.ts`), and read back paragraph by paragraph as the page asks. Measure with books whose
pages all differ (`distinct` in `e2e/fixtures/long-books.mjs`): one that repeats a chapter hides what a real novel costs.

Wait only for what the first page needs: anything more goes through `src/app/prepare-ahead.ts`.

## Work on a book

| What | When | Stops when the book is closed |
|---|---|---|
| Splitting the whole book with a language pack | When the book is shown; kept on the device for the last four books of a language | Yes; what is done is kept |
| Reading the book through for its words | In turn, 1.5 s after it is shown, once its pack is ready; kept on the device with the book | Yes |
| Finding where the story starts and ends | In turn, 1.5 s after its length is known; once per book | No; the result is dropped |
| Comparing the books on the start page | While the start page is on screen, one book at a time; counts kept until a version splits text into words differently | Rests while a book is open |

## Definitions

All of these follow the setting for looking up ahead, the data saver of the browser, the connection and whether the tab
is on screen. None starts while a definition the reader asked for is on its way.

| Which words | When | Where |
|---|---|---|
| Unknown words on screen: 2 at a time, at most 12 for each page and 300 an hour | 1.5 s after the page last moved; 0.3 s after a chapter opens | `src/dictionary/fetch-ahead.ts` |
| The first 10 words of the next chapter | While the end of the chapter is on screen | `src/app/next-chapter-words.ts` |
| The next words after the one in the word panel: 2, more for a reader who presses quickly | Once its definition shows | `src/app/next-words-ahead.ts` |
| The next 5 cards in Sort | While Sort is open | `src/app/sort-ahead.ts` |

## What the reader still waits for

1. **After a new version that splits text into words differently, each book is read through again.** Until 23 December
   2026 every new version did that. A kept read now goes by a hash of the code, lists and language packs that split text
   (`splitting-code-plugin.ts`), which most versions leave as they are.
2. **A book its language pack has not split yet**, as the first one of a visit: its page shows only once the whole book
   has been split.
3. **The counts of a second long book in a language with a pack**: they come once the pack has split it.
4. **All panels are fetched and read by the browser**, also those the reader never opens.

## What does not go through the one place

Definitions have a queue of their own, since they keep to Wiktionary's limits. Splitting the book with a language pack
starts at once, as the page waits for it. The start page's comparisons rest while a book is open.
