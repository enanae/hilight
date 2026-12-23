# What HiLight loads and prepares ahead, and when

As of 23 December 2026. For anyone adding a language, a pack or a screen: what is loaded today, what starts it, what
stops it, and what the reader still waits for.

## Files

| What | When | Where |
|---|---|---|
| Start page | At once | `src/main.tsx` |
| Reader | At once when a book was open last time, otherwise once the start page is drawn | `src/app/reading-part-loader.ts` |
| Word panel, places, dialogs | All of them, once the page is idle: 5 s after it has loaded, or once a book is shown | `src/app/lazy.tsx` |
| All files for use without a connection | 3 s after a book has opened or the page has loaded | `src/app/service-worker.ts`, `src/service-worker.js` |
| Word lists of the languages on the shelf | After a book has opened, and when a book in another language is added | `src/app/keep-offline.ts` |
| A new version | In the background; only the files that changed | `vite.config.ts`, `src/service-worker.js` |
| Form tables with the articles of nouns | Once a book is open and the page is idle | `src/app/reading-part.tsx` |
| Language pack | When a book in its language is shown, if the reader said yes | `src/app/analysers.ts` |

## Work on a book

| What | When | Stops when the book is closed |
|---|---|---|
| Splitting the whole book with a language pack | When the book is shown; kept on the device for the last four books of a language | Yes; what is done is kept |
| Reading the book through for its words | 1.5 s after it is shown, once its pack is ready; kept on the device with the book | Yes |
| Finding where the story starts and ends | 1.5 s after its length is known; once per book | No; the result is dropped |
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

## What is missing

Each row above has its own timer and its own idea of a good moment, so several can start together just after a book
opens. One shared place is planned, which starts them one at a time, the nearest need first, and stops those of a
closed book.
