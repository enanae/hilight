# HiLight

Read epub books in the language you are learning, and see how well you know every word.

**[Open HiLight](https://enanae.github.io/hilight/)**: free, no account, works offline.

[Features](https://enanae.github.io/hilight/features/) · [Compare with LingQ, Readlang and Vocab Tracker](https://enanae.github.io/hilight/compare/) · [Help](https://enanae.github.io/hilight/help/) · [Privacy](https://enanae.github.io/hilight/privacy/)

<p>
  <img src="docs/readme/marking.gif" width="300" alt="Tapping words on a phone: a word's definition opens, it is marked Learning and turns highlighted, the next words are marked Known." />
  <img src="docs/readme/dark.png" width="300" alt="The same page in the dark scheme: new words underlined, a learning word highlighted, known words plain." />
</p>

<p>
  <img src="docs/readme/start.png" width="200" alt="The start page: pick the language you are learning and open a free starter book." />
  <img src="docs/readme/sort.png" width="200" alt="Sort words: one word at a time in a sentence from the book, Know it or Not sure." />
  <img src="docs/readme/practice.png" width="200" alt="A Practice card: the word in its sentence, three definitions to pick from, and its steps Recognise, Remember and Produce." />
</p>

Underlined: unknown. Highlighted: learning. Plain: known.

Tested with English, Spanish, French, German, Italian, Japanese, Korean, Chinese and Norwegian. A little take on [Vocab Tracker](https://chromewebstore.google.com/detail/vocab-tracker/dmnblpfefmpaflamlfgmimhkmdmhlcda), itself inspired by [LingQ](https://www.lingq.com/).

This is the hobby project of one person with a Claude subscription too big for themselves, so expect bugs and things to change. [Report a problem](https://github.com/enanae/hilight/issues) · [Say hello](https://github.com/enanae/hilight/discussions)

If you like HiLight, a star on GitHub (the Star button at the top of this page) helps other people find it.

The rest of this page is for developers.

## Features

- **Open any epub**: drag and drop, or browse. The book and your place in it are restored when you reload the page.
- **Click to learn**: each tap cycles a word from unknown (a tint and a solid line) to learning (a dashed line) to known (no mark) and back.
- **Dictionary popups**: long-press a word, or right-click it, to see its definition, with the dictionary form of an inflected word.
- **Review mode**, **vocabulary panel**, **Fix this word**, **name suggestions for Chinese**, **backup and restore**: described below.
- **Reference pane**: open a second epub or a PDF beside the book.
- **Many languages**: a separate vocabulary for each of 21 languages. The language is taken from the book's metadata when it names one.
- **Works offline** once opened, and can be added to a phone's home screen.
- **No server, no account**: your vocabulary stays in your browser (IndexedDB). Looking up a word, and grouping saved words by dictionary form, sends those words to the dictionary service (Wiktionary, unless you set your own). The font comes with the app. The app explains this in plain words under Privacy in Help, and in Settings > Data.
- **GitHub Pages ready**: deploy for free as a static site.

## Quick start

```bash
npm install
npm run dev
```

Open `http://localhost:5173/hilight/` and drop an epub file. Press `?` for the keyboard shortcuts.

A test epub with English, Spanish, Korean, Arabic and Chinese samples is at `public/test-multilingual.epub`.

Development commands are listed under [Development](#development).

## Reading

- **Tap** a word to move it along unknown, learning, known and back. **Long-press** it (or right-click with a mouse) to open its definition.
- **A phrase**: slide a finger along the line from a word (with a mouse, drag across the words) to select up to 12 words of one paragraph. A sheet shows the phrase, its translation (as for a sentence, below) and one line per word with its first meaning; a line opens that word's definition, with a way back. With a definition open, Shift+click or Shift with the forward or back arrow does the same from the keyboard. Moving a finger across the lines still scrolls.
- **Contents** (the toolbar's ☰ Contents, or a tap on the chapter and percentage at the right of the bottom bar) lists the chapters and jumps to one. A slider in the panel goes to any section.
- **Text** (the toolbar's Aa) opens a small sheet with the text size, colour scheme and line spacing, the same settings as in Settings; the page stays in view behind it, so each change shows at once.
- **The counts** in the bottom bar open the vocabulary panel showing the words of that level; the saved count opens it showing all words.
- **Mark known** (the K key, or the button at the foot of the vocabulary panel) marks every unknown word in the chapter on screen as known. Words set to learning stay as they are. A message with an Undo button follows. In a file that holds several chapters, only the one on screen is marked, and the message names it.
- **Focus mode** (the F key, or ◉ Focus under More) hides the header and toolbars. A faint button in the top corner of the text, or F again, brings them back.
- **Vertical text**: Settings > Reading > vertical text shows Japanese and Chinese books that the publisher set in vertical lines the same way. The page then scrolls sideways, from right to left. With the setting off, these books are shown in horizontal lines.
- **Review mode** (▶ Review, or Tab) outlines one highlighted word of the chapter at a time. Grade it with 1, 2 or 3, or with the buttons at the bottom of the screen on a phone. Words you already know are skipped, unless **All words** beside the exit cross (or the A key) is on.
- **With a definition open**, a level digit (1 for the first level) marks the word and closes the popup; N or the forward arrow opens the next word that is not known, P or the back arrow goes back to the word just left (whatever its level), within the chapter; Shift with a digit marks the word and opens the next. A word off screen is not scrolled to on the first press: the popup says where it is, and the same key again goes there.
- **Book language** is set in Settings, under "This book", while a book is open.
- **Backup reminder**: after 200 words have been saved or changed since the last backup, a message offers **Back up**. It comes once per 200 changes, and not while a dialog is open or during review.
- **Keyboard shortcuts**: press `?`, or open Help in the app, for the full list. It is generated from the same table that handles the keys.

## Word levels

Settings → Word levels sets what the marks on the page mean. Between Unknown and Known you can have up to four levels of your own (the default has one, Learning), add, remove and reorder them, and rename any level, Unknown and Known included ("Learning 2" can become "Useful nouns"). Each level is marked with a coloured line, a coloured tint or coloured text, in one of eight colours made for the light, sepia and dark schemes, or any colour from the colour picker; Known can also stay unmarked. A tap moves a word through the levels in order, review grades with the digits 1 to 6 by position, and the counts, the vocabulary filters and the popup's status buttons follow the levels and their names. Removing a level that has saved words asks which level they move to, and can be undone. The setting covers every language, and backups include it.

## Practice

**Practice** at the bottom of the vocabulary panel, or the Practice link on the start screen (no book needed), turns the saved words of the current language into cards. The first screen picks which levels to practise (all levels between Unknown and Known at first) and says how many cards are due. A card shows the word, its reading where the word analyser gives one, and a sentence with the word marked: from the chapter on screen when the word is in it, else the sentence where the word was last looked up, else the first sentence with it in the open book. The word counts in any form that shares its level, so a saved "comer" finds "comí". Space, Enter or **Show answer** reveals the definitions as the popup shows them; then **Did not know** (1) or **Knew it** (2). A word never looked up is looked up when its card comes, so that needs a network; a card with no definition can be skipped. With "Meaning first" the definitions come first, with the word blanked out in them and in the sentence.

Words move through five boxes. Knowing a word moves it to the next box, and it comes back after 1, 3, 7, 16 or 35 days. Missing it puts it back in the first box: it comes again three cards later in the same session, and first in the next session. Only the first answer to a word in a session moves it. Settings → Practice sets the direction (word first, meaning first, or the two in turn), whether cards show a sentence, the number of cards per session (20 at first), and whether knowing a word in the last box marks it Known (off at first). Practice never changes a level otherwise.

Each word's box and due date are kept in this browser's local storage (`hilight-practice`, per language), not in backups. A record of a word that is no longer saved is ignored, and dropped at the next session.

## Vocabulary panel

The 📚 Vocab button (or the Vocabulary link on the start screen, without a book) lists the saved words of the current language, or every word of the open book (a scan of the whole book, with a progress bar). It has:

- filters by level (unknown, learning, known), a search field, and an order by frequency or by alphabet
- words grouped by dictionary form, so that "corriendo" and "corre" show under "correr"
- the example sentences of a word from the book, and its definition
- a count of the names set aside (see below), which opens the name list in Settings
- for a Chinese book, **Find names in this book**, which runs the name search there and shows its progress; the names found are confirmed in Settings
- **Forget all** for the language
- **Back up** and **Import**, described under Backup and restore

## Fix this word

At the bottom of a definition, **Fix this word** opens a few buttons. Each change is stored per language, applies to every place the text occurs in every book, and has an Undo.

| Button | What it does |
|---|---|
| Join with previous, next, or next two | Treats neighbouring words as one word. For names and compounds the splitter cut in the wrong place. |
| Split | Cuts a word of several characters where you tap between them. |
| Dictionary form | Sets the form the word is saved and looked up under, when the splitter or the dictionary got it wrong. |
| This is a name | Sets the word aside as a name: it is not highlighted, not counted as unknown, and listed apart from the vocabulary. Works in every language. |

**Settings > Word corrections** lists every correction and name for the language, each with a button to remove it.

## Name suggestions for Chinese

A Chinese analyser does not know personal names, so 骆闻舟 comes out as three words. For a Chinese book, **Settings > Word corrections > Find names in this book** reads the whole book in the background and lists likely names: a surname followed by one or two characters, ranked by how often they occur. Each one is confirmed as a name (it becomes one word, set aside) or dismissed. Some of what it finds is not a name, so nothing is applied without confirmation. The search runs only while the Chinese word analyser is on, because the browser's own splitter cuts names differently.

## Dictionary lookup

Definitions come from the English Wiktionary. When the word as written has no entry, the lookup tries more:

- **Other forms of the word**, at most three, looked up at once (see `src/dictionary/fallback-forms.ts`). Arabic without vowel marks, without the prefixes و and ف, and without the article; German with a capital letter; Korean without a trailing particle (해리는 becomes 해리); Norwegian, Danish and Swedish without common noun, verb and adjective endings.
- **Pointers**: a Chinese or Japanese page that says "see" another spelling (电话 to 電話) is followed.
- **Inflected forms of Wiktionary entries**: an entry that is a form of another word shows the dictionary form, and the definitions of that form.
- **Search**: for Russian, Hindi, Finnish and Turkish, a word with no entry is searched for in Wiktionary's index of inflection tables, so that маленьком shows маленький. The popup then says "Matched from a related word form—double-check that this is the right meaning". The search was right for 12 to 19 of 20 missed forms in these languages and wrong for at most one; it found nothing useful for Norwegian, German and Arabic and is off there (`SEARCH_LANGUAGES` in `src/dictionary/wiktionary-search.ts`).
- **Compounds**: for Norwegian, Danish, Swedish and German, a word with no entry at all is cut into two words that have entries (krigsakademiet into krig and akademi), and both are shown.

Each of these steps costs requests, so a word with no entry takes longer to answer than one with an entry. Definitions are kept in the browser, so a word looked up once is shown without a network afterwards. **Settings > Dictionary > Look up words ahead** (Off, On Wi-Fi, Always; On Wi-Fi at first) looks up a few unknown words on screen once the page has been still for 1.5 s, two at a time and at most 12 per page and 300 requests per session, never with data saver on; where the browser does not say how it is connected, On Wi-Fi works as Always. You can replace Wiktionary with another dictionary for a language (see Dictionary setup).

## Languages

| Language | Splitting into words | Ending rules for lookup |
|---|---|---|
| Japanese, Korean, Chinese | Word analyser (optional download), else the browser | Korean particles, when no analyser is on |
| Arabic | The browser | Marks, prefixes, article |
| German | The browser | Capital letter, compounds |
| Norwegian, Danish, Swedish | The browser | Endings, compounds |
| Russian, Hindi, Finnish, Turkish | The browser | Search in Wiktionary |
| English, Spanish, French, Italian, Portuguese, Dutch, Polish, Vietnamese, Thai | The browser | None; the entries Wiktionary has for inflected forms |

"The browser" means `Intl.Segmenter`, which splits Thai and other scripts without spaces too. In French, Italian and Catalan, an elided article or pronoun ("l'", "qu'", "dell'") is split from its word. The analyser for each language is described under Word analysis. The language list is in `src/app/state.ts`.

## Backup and restore

In the vocabulary panel, **Back up** saves one JSON file with the saved words of every language, the corrections and names, and the reader's settings: language, the language chosen for each book and where each book was left, font size, vertical text, dictionary choices and whether each word analyser is on. **Import** reads such a file back, or an older export file that holds only a list of words, and says what it restored. Word analysers, stored definitions and the stored book are not in the file, because they are kept on the device and are downloaded or looked up again. Custom dictionary addresses are kept in the file but not restored from it, so that a file from someone else cannot send your lookups to their server; set them again under Settings. Some settings take effect when the page is loaded again, and the message says so.

## When storage is not available

Some browsers do not let a page store anything: private windows in some browsers, Safari with "Block all cookies", some apps' built-in browsers. hilight then still opens books and you can still mark words, but saved words and settings last only until the page closes, and a message says so once. When storage is full, or another hilight tab holds an older version of the word store open, hilight also says so once and keeps your changes in memory. In all these cases **Back up** in the vocabulary panel saves every word you marked in this session, so that you can import them later in a browser that keeps them.

## Word analysis

For Japanese, Korean and Chinese, hilight can download a word analyser: a dictionary that runs in your browser (WebAssembly) and splits text into words. In Japanese it joins a verb or adjective with its endings (食べなかった is one word, saved as 食べる). In Korean it joins a word with the particles and endings attached to it. In Chinese it splits text by dictionary words and shows pinyin and a short definition without a network request. Without an analyser, text is split by the browser's `Intl.Segmenter`.

The downloads are 17.8 MB for Japanese, 37.6 MB for Korean and 12.4 MB for Chinese. Nothing is downloaded until you agree: the app asks the first time you open a book in one of these languages. The file is kept in the browser's cache storage, and **Settings > Word data** shows whether it is on your device and has a **Remove data** button that deletes it.

Credits and licences:

- [lindera](https://github.com/lindera/lindera), the analyser engine (MIT)
- IPADIC, the Japanese dictionary (Nara Institute of Science and Technology, IPADIC licence)
- [CC-CEDICT](https://cc-cedict.org/), the Chinese dictionary (MDBG, CC BY-SA 4.0)
- Definitions come from Wiktionary (CC BY-SA)
- Korean verbs and adjectives the analysers would cut short (듯싶다, 가벼워지다) and the definitions of adjectives said twice (크디크다 "to be very big") are built from Wiktionary through the Wiktextract export (kaikki.org), CC BY-SA 4.0; see `tools/build-korean-headwords.ts`
- Definitions of Korean words Wiktionary has no entry for (고스란히, 능청스럽다) come from the Korean Learners' Dictionary (한국어기초사전) of the National Institute of Korean Language (krdict.korean.go.kr), CC BY-SA 2.0 KR; see `tools/build-korean-learner-glosses.mjs`; so do the Hanja of about 8,000 words in the Korean family file (`tools/build-families.mjs ko <kaikki> <krdict folder>`)
- Word families (the tree in a word's entry, Spanish, Korean and Norwegian) are built from Wiktionary through the Wiktextract export (kaikki.org), CC BY-SA 4.0, and for Norwegian compounds also from Bokmålsordboka's open data (Språkrådet and the University of Bergen, ord.uib.no); see `public/families/NOTICE.txt` and `tools/build-families.mjs`

## Sentence translation

**Translate sentence** in the definition popup translates the sentence the word is in, on the device: the text is not sent anywhere. The app tries, in this order:

1. The browser's own translator (desktop Chrome and Edge). The browser downloads a language pair itself the first time.
2. Mozilla's translation engine, Bergamot (the one Firefox uses), with Mozilla's translation models, in a Web Worker in the page. This works in any browser with WebAssembly SIMD (Chrome and Android Chrome 91+, Firefox 89+, Safari and iOS Safari 16.4+) and needs no special server headers. Each language has one model into English and one out of it; any other pair goes through English in two steps. The first time, the popup says how much will be downloaded (27 to 60 MB for a language into English, including the 5 MB engine) and how much memory it takes (130 to 330 MB, 270 MB for a two-step pair), and downloads only after you agree. The files are checked against their SHA-256, kept in the browser's cache storage (`hilight-translation-data`), and used offline afterwards. Chinese uses the Simplified model; Traditional text (as written in Taiwan) is turned into Simplified characters first, one character at a time (`src/text/simplified.ts`, table built by `scripts/build-simplified-table.mjs`).
3. Otherwise, a link that opens the sentence in Google Translate, and on a phone a button that hands it to a translation app.

Route 2 is only on when the build is told where the model files are, with `VITE_TRANSLATION_MODELS` (below). Without it the app behaves as if the engine did not exist.

### Hosting the models

The models are not part of the app's build (all twenty languages into English come to about 707 MB, English into them about 696 MB). To host them:

```bash
# All languages into English (about 707 MB), into ~/hilight-translation-models
node scripts/fetch-translation-models.mjs --to-english
# Or some languages, both directions, into a folder of your choice
node scripts/fetch-translation-models.mjs --out ../models es ja nb
```

The script reads the table in `src/translate/models.json`, downloads each file from Mozilla's own source (Remote Settings, collection `translations-models`), checks its size and hash, and writes `<folder>/<pair>/<file>` (for example `esen/model.esen.intgemm.alphas.bin`). It refuses to write into `public/`.

Upload that folder to a host that answers with `Access-Control-Allow-Origin` (a separate GitHub Pages repository does: it allows 1 GB per site and 100 MB per file; GitHub release downloads do not send the header), put a copy of the MPL 2.0 licence next to the files, and build with the folder's address:

```bash
VITE_TRANSLATION_MODELS=https://<user>.github.io/hilight-translation-models/ npm run build
```

When only some pairs are hosted, list them in `VITE_TRANSLATION_PAIRS` (comma-separated pair folders, for example `esen,jaen,ennb`). A pair that is not listed is treated as unavailable, so the app goes to the link instead of asking for a download that would fail. Without the variable, every pair in `models.json` is assumed to be hosted.

This project's models are in the repository `hilight-translation-models`, served by GitHub Pages, with 21 pairs: every language the app supports into English, and English into Norwegian (about 730 MB in all). `.env.production` and `.env.development` hold its address and that list, so `npm run build` and `npm run dev` use it without further setup. In the GitHub Actions workflow the same two variables can be set on the build step instead. `removeTranslationData()` in `src/translate/translator.ts` deletes the stored engine and models; Settings does not offer it yet.

Credits and licences:

- [Bergamot translator](https://github.com/mozilla/translations) (Mozilla, University of Edinburgh, Charles University and others; built on [Marian](https://marian-nmt.github.io/)), Mozilla Public License 2.0. The engine is Mozilla's Firefox build (release v0.6.0), shipped unmodified in `public/translation-engine/` with its licence and a `NOTICE` naming the source revision.
- [Firefox Translations models](https://github.com/mozilla/firefox-translations-models) (Mozilla), Mozilla Public License 2.0.

## Sounds and vibration

Settings → Sounds. Off by default: a reading app should not make a sound nobody asked for. When on, the moments a reader decides or opens something have a quiet sound from a writing desk, and reading itself stays silent:

- setting a word's or a phrase's level: a soft marker stroke, a short dab for Unknown and longer for each level after it; Known is a pencil tick
- saving a phrase: one long, slower stroke
- opening a word's meaning, and showing a practice card's answer: a page turning
- practice: a pencil tick for a known answer, the pen touching the paper for a missed one
- finishing a practice round: a page turning

On an iPhone the sounds follow the ring/silent switch and do not stop music playing in another app. Vibration (on by default, on phones that have it) is kept for two moments: a held finger opening the menu of levels, and a finished practice round. iPhone Safari has no vibration for web pages. The one way in is the small tick iOS 18 gives when a switch is flipped, and only while the reader's tap is being handled: so on an iPhone the finished round (which the last answer's tap finishes) can tick, and the held finger cannot (the menu opens from a timer while the finger rests, with no tap to carry it).

The sounds are four recordings, softened (low-passed at 800 Hz, faded in) and under 3 KB each, in `src/sound/clips/`. Credits (all CC0, from [Freesound](https://freesound.org/)): "Marker Circle" by TubbsMedia (sound 371330), "pencil_check_mark_2" by jakobhandersen (181056), "Putting a pencil on paper to write" by ani_music (632474), "Page Turn 01" by LilMati (397548).

## Offline use

After the first visit, hilight opens without a network. A service worker keeps the app's own files (the page, its scripts and styles, about 1 MB) in the browser, and everything else you use is already stored on your device. Without a network you have:

- the app itself, and the last book you opened, at the place you left it
- your saved words
- definitions you have looked up before
- word analysers you have downloaded

What needs a network: looking up a word for the first time (the popup says "Could not connect to the dictionary"), and downloading a word analyser. The font falls back to the system font if the browser has not kept Inter.

A new version is fetched in the background on a visit with a network, and is used from the next time hilight is opened after all its tabs were closed.

To install it on a phone: on Android, open the site in Chrome and choose **Add to Home screen** (or **Install app**) in the menu. On an iPhone or iPad, open it in Safari, tap the Share button and choose **Add to Home Screen**. It then opens in its own window, without the browser's address bar.

## Deploy to GitHub Pages

Push to `main` and the GitHub Actions workflow tests, builds and deploys the site. Set GitHub Pages to deploy from **GitHub Actions** in the repository settings.

Your site will be at `https://<username>.github.io/hilight/`.

## Dictionary setup

Definitions come from [Wiktionary](https://en.wiktionary.org/), which gives definitions in English for words of many languages. To use another dictionary for a language, click the gear icon, choose **Custom web link**, and enter a URL template with `{word}` (and optionally `{lang}`) as placeholders:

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
| `src/practice/` | Practice with cards: the boxes and due dates (`schedule.ts`, pure, time passed in), where they are stored (`store.ts`), and the practice settings. The cards themselves are `src/app/components/PracticeView.tsx`. |
| `src/dictionary/` | Lookups on Wiktionary or a custom URL, with a cache, and the dictionary forms of words. |
| `src/reader/` | The book on screen, without any framework: a chapter is inserted into a shadow root (so the book's CSS and the app's cannot affect each other), every word is wrapped in a span, and `reader.ts` handles navigation, taps and review mode. It exposes its state as signals. |
| `src/app/` | The interface. `state.ts` holds what is open and the settings, `actions.ts` the operations behind buttons and shortcuts, `shortcuts.ts` the one table that drives both the keyboard and the help dialog, `components/` the Preact components. |

Two reading rules follow from showing a chapter as one scrolling page. A book's own page layout is not applied, so Japanese books set vertically are shown in horizontal lines. And a word is whatever `Intl.Segmenter` finds in a block of text that contains a letter: numbers are not words, furigana is not text, and in French, Italian and Catalan an elided article or pronoun ("l'", "qu'", "dell'") is split from its word.

Book content is untrusted: chapters go through [DOMPurify](https://github.com/cure53/DOMPurify), scripts and inline styles are removed, and the book's stylesheets lose every `url()` and `@import`, so opening a book makes no network requests.

## Limits

- Definitions come from the English Wiktionary. A word it does not have, or a language it covers thinly, shows that no definition was found. A custom dictionary URL can fill the gap.
- A word analyser holds 75 to 300 MB of memory while it is in use (Chinese about 75 MB, Japanese about 115 MB, Korean about 300 MB). On an older phone, the Korean analyser can be too much, and the app warns before it is downloaded. **Settings > Word data** turns an analyser off and releases the memory.
- The first lookup of a word, and the download of a word analyser, need a network.
- A book's own page layout is not applied: a chapter is shown as one scrolling page.
- Name suggestions exist for Chinese only. In other languages, a name is set aside by hand with **This is a name**.

## Development

```bash
npm install
npm run language-packs  # Kiwi's Korean model and Sudachi's Japanese dictionary (about 120 MB, from PyPI), not in git; npm test and npm run e2e fetch them when missing
npm run dev          # dev server at http://localhost:5173/hilight/
npm test             # all tests once (Vitest)
npm run test:watch   # tests again on each change
npm run typecheck    # tsc --noEmit
npm run build        # typecheck, then build into dist/
npm run preview      # serve dist/ locally
```

`node scripts/make-test-epub.js` rebuilds the test epub.

Tests are in `tests/`, one file per area (`reader.test.ts`, `dictionary.test.ts`, `vocabulary.test.ts`). Files ending in `.test.tsx` render components with Testing Library and jsdom, some of them the whole `<App />`. IndexedDB is replaced by `fake-indexeddb`, and `tests/setup.ts` holds the shared set-up. The word analysers run in Node through the `-nodejs` builds of lindera in the dev dependencies. Network calls to Wiktionary are replaced by test doubles; no test needs a network.

`npm run e2e` runs the end-to-end tests in `e2e/`: it builds the app, serves it, and drives the installed Google Chrome or Chromium headless over the DevTools protocol, with real taps, long presses and keys at phone and desktop size. It covers what jsdom cannot check: where words and the popup are on screen, paging, vertical and right-to-left text, review's scrolling, the backup file, and the offline reload. It needs no npm packages and no network (Wiktionary is answered from canned files), takes about 30 seconds, and is not part of `npm test`. See `e2e/README.md`.

The build writes `dist/sw.js`, the service worker, from `src/service-worker.js` (see `offline-plugin.ts`). It lists every JavaScript and CSS file the build emits, so a part of the app that loads on demand is kept for offline use without further steps. The settings, help, vocabulary and contents panels and the analyser question are such parts, and `src/app/lazy.tsx` loads them.

### Chinese character table

The Chinese analyser shows pinyin and a short gloss for single characters from `src/text/analysers/hanzi-table.ts`, which is generated from CC-CEDICT. To rebuild it, download the CC-CEDICT text file and run:

```bash
node --experimental-strip-types scripts/build-hanzi-table.mjs <cedict file>
```

The header of the script says how readings are ordered.

## License

Copyright (C) 2020-2026 enanae.

HiLight's own code is free software under the GNU Affero General Public License, version 3 only (AGPL-3.0-only); the full text is in `LICENSE`. In plain words: anyone may use, study, change and share the code, but if they share a changed copy, or run a changed copy as a website or service for other people, they must offer their changes under the same licence.

Versions published before 14 December 2026 were released under the MIT licence. Copies of those versions that people already have stay under MIT. Everything in this repository is AGPL-3.0-only.

What HiLight is built from keeps its own licence and is not covered by the AGPL: the translation engine in `public/translation-engine/` (Mozilla Public License 2.0, see the `LICENSE` and `NOTICE` there), the language packs, fonts, word data and starter books. `public/licences/README.txt` lists each one with its licence and where its notices are.
