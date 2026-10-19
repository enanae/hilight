# hilight

Free, open-source epub vocabulary builder. Open an epub, and every word is highlighted. Click words to mark them as **learning** or **known**; your vocabulary is saved in your browser, per language. Like LingQ, but free and self-hosted.

## Features

- **Open any epub**: drag and drop, or browse.
- **Click to learn**: each click cycles a word from unknown (purple) to learning (blue) to known (a faint dotted underline) and back.
- **Dictionary popups**: long-press a word, or double-click it, to see its definition. For an inflected form ("corriendo"), the popup also shows its dictionary form ("correr").
- **Review mode**: press Tab to move from word to word with the keyboard and grade each one with 1, 2 or 3.
- **Vocabulary panel**: every saved word, or every word in the open book, with filters, search, words grouped by dictionary form, example sentences from the book, and export and import as JSON.
- **Reference pane**: open a second epub or a PDF beside the book.
- **Many languages**: separate vocabularies per language, with word splitting for Chinese, Japanese, Korean, Thai, Arabic and other scripts (`Intl.Segmenter`).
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
npm test
```

## Deploy to GitHub Pages

Push to `main` and the GitHub Actions workflow tests, builds and deploys the site. Set GitHub Pages to deploy from **GitHub Actions** in the repository settings.

Your site will be at `https://<username>.github.io/hilight/`.

## Dictionary setup

English uses the free [dictionaryapi.dev](https://dictionaryapi.dev/) by default; every other language uses [Wiktionary](https://en.wiktionary.org/), which gives definitions in English for words of many languages. To use another dictionary for a language, click the gear icon, choose **Custom URL**, and enter a URL template with `{word}` (and optionally `{lang}`) as placeholders:

```
https://api.example.com/{lang}/{word}
```

The API should return JSON; hilight tries to parse common response formats.

## How it works

1. **Tokenizer** (`tokenizer.js`): the one rule for words and sentences, using `Intl.Segmenter` with a regex fallback for scripts written with spaces.
2. **Vocabulary** (`vocabulary.js`): the one owner of word levels (0 unknown, 1 learning, 2 known). It stores each change in IndexedDB (`vocab-store.js`) and sends a change event that the page, the vocabulary panel and the counts listen to.
3. **Epub reader** (`epub-reader.js`, `book-view.js`): renders the book with [epub.js](https://github.com/futurepress/epub.js) inside an iframe, styles it with `book-theme.css` and `book-words.css`, and handles taps, clicks and paging.
4. **Highlighter** (`highlighter.js`): wraps each word in a clickable `<span>` coloured by its level, and shows the definition popup.
5. **Dictionary** (`dictionary.js`, `lemma-fetcher.js`): looks words up, caches definitions, and finds each word's dictionary form on Wiktionary.

## License

MIT
