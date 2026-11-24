# hilight

Free, open-source epub vocabulary builder. Open an epub, and every word is highlighted. Click words to mark them as **learning** or **known**; your vocabulary is saved in your browser, per language. Like LingQ, but free and self-hosted.

## Features

- **Open any epub**: drag and drop, or browse. The book and your place in it are restored when you reload the page.
- **Click to learn**: each click cycles a word from unknown (purple) to learning (blue) to known (a faint dotted underline) and back.
- **Dictionary popups**: long-press a word, or right-click it, to see its definition. For an inflected form ("corriendo"), the popup also shows its dictionary form ("correr").
- **Review mode**: press Tab to move from word to word with the keyboard and grade each one with 1, 2 or 3.
- **Vocabulary panel**: every saved word, or every word in the open book, with filters, search, words grouped by dictionary form, example sentences from the book, and export and import as JSON.
- **Reference pane**: open a second epub or a PDF beside the book.
- **Many languages**: separate vocabularies per language, with word splitting for Chinese, Japanese, Korean, Thai, Arabic and other scripts (`Intl.Segmenter`). The language is taken from the book's metadata when it names one.
- **No server, no account**: your vocabulary stays in your browser (IndexedDB). Looking up a word, and grouping saved words by dictionary form, sends those words to the dictionary service; the page loads its font from Google Fonts.
- **GitHub Pages ready**: deploy for free as a static site.

## Quick start

```bash
npm install
npm run dev
```

Open `http://localhost:5173/hilight/` and drop an epub file. Press `?` for the keyboard shortcuts.

A test epub with English, Spanish, Korean, Arabic and Chinese samples is at `public/test-multilingual.epub`.

```bash
npm test          # unit and component tests (Vitest)
npm run typecheck
npm run build     # typecheck, then build into dist/
```

`node scripts/make-test-epub.js` rebuilds the test epub.

## Word analysis

For Japanese, Korean and Chinese, hilight can download a word analyser: a dictionary that runs in your browser (WebAssembly) and splits text into words. In Japanese it joins a verb or adjective with its endings (食べなかった is one word, saved as 食べる). In Korean it joins a word with the particles and endings attached to it. In Chinese it splits text by dictionary words and shows pinyin and a short definition without a network request. Without an analyser, text is split by the browser's `Intl.Segmenter`.

The downloads are 17.8 MB for Japanese, 37.6 MB for Korean and 12.4 MB for Chinese. Nothing is downloaded until you agree: the app asks the first time you open a book in one of these languages. The file is kept in the browser's cache storage, and **Settings > Word analysis** shows whether it is on your device and has a **Remove data** button that deletes it.

Credits and licences:

- [lindera](https://github.com/lindera/lindera), the analyser engine (MIT)
- IPADIC, the Japanese dictionary (Nara Institute of Science and Technology, IPADIC licence)
- mecab-ko-dic, the Korean dictionary (Apache 2.0)
- [CC-CEDICT](https://cc-cedict.org/), the Chinese dictionary (MDBG, CC BY-SA 4.0)
- Definitions come from Wiktionary (CC BY-SA)

## Deploy to GitHub Pages

Push to `main` and the GitHub Actions workflow tests, builds and deploys the site. Set GitHub Pages to deploy from **GitHub Actions** in the repository settings.

Your site will be at `https://<username>.github.io/hilight/`.

## Dictionary setup

Definitions come from [Wiktionary](https://en.wiktionary.org/), which gives definitions in English for words of many languages. To use another dictionary for a language, click the gear icon, choose **Custom URL**, and enter a URL template with `{word}` (and optionally `{lang}`) as placeholders:

```
https://api.example.com/{lang}/{word}
```

The API should return JSON; hilight tries to parse common response formats.

## How the code is organised

TypeScript, [Preact](https://preactjs.com/) with signals for the interface, Vite for the build. `src/types.ts` holds the types the modules exchange.

| Folder | What it does |
|---|---|
| `src/epub/` | Opens an epub (unzip, metadata, reading order, table of contents) and returns each chapter as sanitised HTML plus the chapter's own CSS. No rendering. |
| `src/text/` | The one rule for what a word and a sentence are (`Intl.Segmenter`) and how a word is normalised. |
| `src/vocab/` | Word levels (0 unknown, 1 learning, 2 known). `vocabulary.ts` keeps each language's saved words in memory and writes changes through to IndexedDB (`db.ts`); everything else reads levels from it and subscribes to its changes. Also whole-book scans and grouping by dictionary form. |
| `src/dictionary/` | Lookups on Wiktionary or a custom URL, with a cache, and the dictionary forms of words. |
| `src/reader/` | The book on screen, without any framework: a chapter is inserted into a shadow root (so the book's CSS and the app's cannot affect each other), every word is wrapped in a span, and `reader.ts` handles navigation, taps and review mode. It exposes its state as signals. |
| `src/app/` | The interface. `state.ts` holds what is open and the settings, `actions.ts` the operations behind buttons and shortcuts, `shortcuts.ts` the one table that drives both the keyboard and the help dialog, `components/` the Preact components. |

Two reading rules follow from showing a chapter as one scrolling page. A book's own page layout is not applied, so Japanese books set vertically are shown in horizontal lines. And a word is whatever `Intl.Segmenter` finds in a block of text that contains a letter: numbers are not words, furigana is not text, and in French, Italian and Catalan an elided article or pronoun ("l'", "qu'", "dell'") is split from its word.

Book content is untrusted: chapters go through [DOMPurify](https://github.com/cure53/DOMPurify), scripts and inline styles are removed, and the book's stylesheets lose every `url()` and `@import`, so opening a book makes no network requests.

## License

MIT
