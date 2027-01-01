# What HiLight downloads, and what works without internet

Every file HiLight fetches while it is used, when it is fetched, and what a reader has without a connection. Written
from the code on 25 December 2026. Change this page in the same pull request as the code it describes.

## The rule

A file that is fetched and kept on the device goes through **one place**, `src/downloads/`. A kind of download says only
which files it needs; it does not fetch, check, store, count or remove them itself.

| Question | Where it is answered |
|---|---|
| Fetching a file, checking its size and hash, giving up when nothing arrives | `src/downloads/fetch-checked.ts` |
| Storing files, finding them again, removing them, one fetch for two who ask at once | `src/downloads/file-store.ts` (`createFileStore`) |
| Why a download failed | `src/downloads/download-failure.ts` |
| No room on the device | `src/downloads/no-room.ts`, said to the reader by `src/app/space.ts` |
| Small lists that are fetched from the site when first needed | `src/downloads/site-lists.ts` |
| How far a download is, and what its row on the Storage page says | `src/app/download-state.ts` |

What every download promises:

- **The connection is lost halfway.** Files that arrived whole stay. The next download fetches only the others.
- **Nothing arrives any more.** After 45 seconds the download fails, so that it can be begun again.
- **There is no room.** What needs no copy on the device works this time, and one message says that it will be downloaded
  again. A dictionary, which is of no use unless it is stored, says that there is not enough room, and its parts go.
- **It is asked for twice at once.** The file is fetched once.
- **It is removed while it downloads.** The download stops and nothing of it is stored.
- **A stored file has the wrong size.** It is deleted and downloaded again.

## What is downloaded

| What | When | Kept in | Without internet |
|---|---|---|---|
| **HiLight itself**: pages, code, book fonts, sounds, the app's own word lists | At the first visit and at each update | `hilight-app-…` (`src/service-worker.js`) | Everything in the app opens |
| **Language packs**: Japanese (18 MB, or 78 MB), Korean (47 MB), Chinese (12 MB) | When the reader says yes, once for each language | `hilight-word-data` (`src/text/analysers/download.ts`) | Works once downloaded. Without it the browser's simpler splitting is used |
| **Translation of sentences**: the engine and the models of a language | When the reader says yes, at the first translation | `hilight-translation-data` (`src/translate/files.ts`) | Works once downloaded |
| **Voices**: the voice of a language and the engine that speaks it | When the reader says yes, at the first Listen | `hilight-voice-data` (`src/voice/built-in-voice.ts`) | Works once downloaded. A voice of the device itself needs no download |
| **Dictionaries**: 23 languages, 0.6 to 37 MB | Only when the reader presses Download on the Storage page. A rebuilt one replaces it by itself | `hilight-dictionaries` (`src/dictionary/offline-dictionary.ts`) | Words are looked up in it. Without it, only words looked up before have a definition |
| **Word forms** ("fuimos" is a form of "ir") | When a book in the language opens, without asking, or on the Storage page | `hilight-form-tables` (`src/forms/download.ts`) | Works once a book in the language has been opened with internet |
| **Lists for the word page and for splitting**: word families, tables of forms, compounds, counting words, Thai and Chinese word lists | Word families and tables of forms once a book is open, the others when first needed, without asking | `hilight-data-files` (`src/service-worker.js`, `src/downloads/site-lists.ts`) | Works for each list that was used once with internet |
| **Starter books** | When the reader picks one | With the reader's books | Works once opened |
| **Definitions of a starter book's words**: 30 to 150 kB each, 430 kB for English | When the starter book opens, without asking | `hilight-data-files` (`src/dictionary/starter-definitions.ts`) | Every word of the book has its definition once the book has been opened with internet |
| **Code that opens PDF and Kindle files** | When such a file is first opened | `hilight-app-…` | Works once such a file has been opened with internet |

Definitions and word histories from Wiktionary are answers to look-ups and not files: they are kept with the
definitions (`src/dictionary/definition-memory.ts`).

## What differs on purpose

- **Files at once.** A language pack's files are fetched all at once, a dictionary's four at a time, and a voice's and a
  translation's one at a time, because an iPhone closes a page that holds several files of 40 to 145 MB in memory.
- **Lists of the site are looked for on the site first**, and the kept copy is used when the site does not answer in 3
  seconds: they change with each version of the site, and their addresses do not.
- **Word forms and lists say nothing when they fail** while the reader reads: the app does without them and tries again
  with the next book. The Storage page says it of word forms.

## Known gaps

- A list fetched in the first seconds of the very first visit, before the service worker is in charge of the page, is
  not kept until it is used again.
- The Storage page does not list the small lists; they are counted under "HiLight and your words".
- A download goes on only while HiLight is open.
