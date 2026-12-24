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
| Form tables with the articles of nouns | In turn, once a book is open | `src/app/reading-part.tsx` |
| A rebuilt copy of a dictionary the reader downloaded | In turn, when a book in its language is opened | `src/app/open-book.ts`, `src/app/offline-dictionaries.ts` |
| Language pack | When a book in its language is shown, if the reader said yes | `src/app/analysers.ts` |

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
2. **The first book in a language with a pack**: its page shows only once the whole book has been split.
3. **The counts of a second long book in a language with a pack**: they come once the pack has split it.
4. **All panels are fetched and read by the browser**, also those the reader never opens.

## What does not go through the one place

Definitions have a queue of their own, since they keep to Wiktionary's limits. Splitting the book with a language pack
starts at once, as the page waits for it. The start page's comparisons rest while a book is open.
