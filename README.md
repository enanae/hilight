# HiLight

Read books (EPUB, PDF, Kindle, text and subtitle files) in the language you are learning, and see how well you know every word.

**[Open HiLight](https://enanae.github.io/hilight/)**: free, no account, works offline.

[Features](https://enanae.github.io/hilight/features/) · [Compare with LingQ, Readlang and Vocab Tracker](https://enanae.github.io/hilight/compare/) · [Help](https://enanae.github.io/hilight/help/) · [Privacy](https://enanae.github.io/hilight/privacy/)

<p>
  <img src="docs/readme/marking.gif" width="300" alt="Tapping words on a phone: a word's definition opens, it is marked Learning and turns highlighted, and the next words are marked Known or Learning." />
  <img src="docs/readme/dark.png" width="300" alt="The same page in the dark scheme: new words underlined, a learning word highlighted, known words plain." />
</p>

<p>
  <img src="docs/readme/start.png" width="200" alt="The start page: pick the language you are learning and open a free starter book." />
  <img src="docs/readme/sort.png" width="200" alt="Sort words: one word at a time in a sentence from the book, with a level to choose: Unknown, Learning or Known." />
  <img src="docs/readme/practice.png" width="200" alt="A Practice card: the word in its sentence, three definitions to pick from, and a dot for each card of the round." />
</p>

Underlined: unknown. Highlighted: learning. Plain: known.

Works in 23 languages. A little take on [Vocab Tracker](https://chromewebstore.google.com/detail/vocab-tracker/dmnblpfefmpaflamlfgmimhkmdmhlcda), itself inspired by [LingQ](https://www.lingq.com/).

This is the hobby project of one person with a Claude subscription too big for themselves, so expect bugs and things to change. [Report a problem](https://github.com/enanae/hilight/issues) · [Say hello](https://github.com/enanae/hilight/discussions)

If you like HiLight, a star on GitHub (the Star button at the top of this page) helps other people find it.

The rest of this page is for developers.

## Features

How to use the app is in its own Help (⋯, then Help) and on the [Help page](https://enanae.github.io/hilight/help/). In short:

- **Open your own books**: EPUB, PDF, Kindle books that are not locked (MOBI, AZW3), text files and subtitles, or a free starter book in your language. Your last six books are kept on the device, and HiLight remembers your place in every book.
- **Words marked by how well you know them**: unknown words are underlined, learning words highlighted, known words plain. On a phone, a tap on a word opens the definition, and a long press lets you slide up to a level (in Settings you can make a tap mark the word instead). With a mouse, a click opens the definition and a right-click changes the level (in Settings you can swap the two).
- **Definitions** from Wiktionary, with the dictionary form of an inflected word, its other forms and, in most languages, its word family. A sentence or phrase can be translated, on the device where the browser allows it.
- **Phrases**: slide along a line (or drag with a mouse) to select up to 12 words and save them as one phrase.
- **Practice** with flashcards in up to four steps (pick the definition, remember it, pick the word, remember it), with spaced repetition.
- **Sort words**: go through a book's most common words, or the words you read past, a few at a time.
- **Vocabulary**: all your saved words and phrases, by language, with filters, search and each word's page.
- **Levels of your own**: up to four between Unknown and Known, with your own names and looks.
- **23 languages**, each with its own vocabulary. HiLight takes the language from the book file when the file names one, and otherwise from the text.
- **Works offline** once opened, and can be added to a phone's home screen.
- **No server, no account**: your words stay in your browser (IndexedDB). Words from your book go to the dictionary (Wiktionary, unless you set your own), including words on your page that are looked up ahead (Settings can turn this off). Once a day an anonymous visit count goes to GoatCounter (Settings can turn this off too). Help and Settings, on the Data tab, explain this in plain words.
- **Backups**: a file with your words and settings, made and restored from Backups (in the ⋯ menu, and on Home). A weekly reminder offers one when 20 or more words changed.

## Quick start

```bash
npm install
npm run dev
```

Open `http://localhost:5173/hilight/` and drop a book file on the page. Press `?` for the keyboard shortcuts.

A test epub with English, Spanish, Korean, Arabic and Chinese samples is at `public/test-multilingual.epub`.

Development commands are listed under [Development](#development).

## Dictionary lookup

Definitions come from the English Wiktionary. When the word as written has no entry, the lookup tries more:

- **Other forms of the word**, at most three, looked up at once (see `src/dictionary/fallback-forms.ts`). Arabic without vowel marks, without the prefixes و and ف, and without the article; German with a capital letter; Korean without a trailing particle (해리는 becomes 해리); Norwegian, Danish and Swedish without common noun, verb and adjective endings.
- **Pointers**: a Chinese or Japanese page that says "see" another spelling (电话 to 電話) is followed.
- **Inflected forms of Wiktionary entries**: an entry that is a form of another word shows the dictionary form, and the definitions of that form.
- **Search**: for Russian, Hindi, Finnish and Turkish, a word with no entry is searched for in Wiktionary's index of inflection tables, so that маленьком shows маленький. The search was right for 12 to 19 of 20 missed forms in these languages and wrong for at most one; it found nothing useful for Norwegian, German and Arabic and is off there (`SEARCH_LANGUAGES` in `src/dictionary/wiktionary-search.ts`).
- **Compounds**: for Norwegian, Danish, Swedish and German, a word with no entry at all is cut into two words that have entries (krigsakademiet into krig and akademi), and both are shown.

Each of these steps costs requests, so a word with no entry takes longer to answer than one with an entry. Definitions are kept in the browser, so a word looked up once is shown without a network afterwards. **Download definitions ahead** in Settings, on the Data tab (always, on Wi-Fi, never; on Wi-Fi at first), looks up a few unknown words on screen once the page has been still for 1.5 s, two at a time and at most 12 per page and 300 requests an hour, never with data saver on; where the browser does not say how it is connected, On Wi-Fi works as Always. You can replace Wiktionary with another dictionary for a language (see Dictionary setup).

## Languages

| Language | Splitting into words | Ending rules for lookup |
|---|---|---|
| Japanese, Korean, Chinese | Language pack (optional download), else the browser; Chinese also uses jieba's word counts | Korean particles, when no analyser is on |
| Arabic | The browser | Marks, prefixes, article |
| German | The browser | Capital letter, compounds |
| Norwegian, Danish, Swedish | The browser | Endings, compounds |
| Russian, Hindi, Finnish, Turkish | The browser | Search in Wiktionary |
| Thai | The browser, then a Thai word list that joins pieces it cut | None |
| Vietnamese | Syllables joined into words from a word list | None |
| Indonesian | The browser | The word a verb is made from (membuat: buat), -nya, -ku, -mu and doubled words |
| Ukrainian | The browser | The verb behind a participle (зроблений: зробити) and behind a verb in -ся (планується: планувати) |
| English, Spanish, French, Italian, Portuguese, Dutch, Polish | The browser | None; the entries Wiktionary has for inflected forms |

"The browser" means `Intl.Segmenter`, which splits Thai and other scripts without spaces too. In French and Italian, an elided article or pronoun ("l'", "qu'", "dell'") is split from its word. The analyser for each language is described under Word analysis. The language list is in `src/app/languages.ts`.

## Backup and restore

**Back up now** in Backups (the ⋯ menu, or Home) saves one JSON file with the saved words of every language, the corrections and names, and the reader's settings: language, the language chosen for each book and where each book was left, font size, vertical text, dictionary choices and whether each word analyser is on. **Restore from backup** reads such a file back, or an older export file that holds only a list of words, and says what it restored. It also holds the books on the shelf with their files. Word analysers and stored definitions are not in the file, because they are downloaded or looked up again. Custom dictionary addresses are kept in the file but not restored from it, so that a file from someone else cannot send your lookups to their server; set them again under Settings. Some settings take effect when the page is loaded again, and the message says so.

## When storage is not available

Some browsers do not let a page store anything: private windows in some browsers, Safari with "Block all cookies", some apps' built-in browsers. hilight then still opens books and you can still mark words, but saved words and settings last only until the page closes, and a message says so once. When storage is full, or another hilight tab holds an older version of the word store open, hilight also says so once and keeps your changes in memory. In all these cases **Back up now** in Backups saves every word you marked in this session, so that you can import them later in a browser that keeps them.

## Word analysis

For Japanese, Korean and Chinese, hilight can download a word analyser: a dictionary that runs in your browser (WebAssembly) and splits text into words. In Japanese it joins a verb or adjective with its endings (食べなかった is one word, saved as 食べる). In Korean it joins a word with the particles and endings attached to it. In Chinese it splits text by dictionary words and shows pinyin and a short definition without a network request. Without an analyser, text is split by the browser's `Intl.Segmenter`.

The app calls these language packs. Korean uses Kiwi (46.9 MB to download); Japanese uses lindera with IPADIC (17.8 MB) or, as a choice in Settings, Sudachi (77.7 MB, not on an iPhone or iPad, where it needs more memory than Safari gives a page); Chinese uses lindera with CC-CEDICT (12.4 MB). Nothing is downloaded until you agree: the app asks the first time you open a book in one of these languages. The files are kept in the browser's cache storage, and Settings, on the Data tab, lists each download with a button that removes it.

Credits and licences:

- [lindera](https://github.com/lindera/lindera), the analyser engine for Japanese and Chinese (MIT)
- [Kiwi](https://github.com/bab2min/Kiwi), the Korean analyser, with its model (Minchul Lee, Apache-2.0)
- [Sudachi](https://github.com/WorksApplications/Sudachi), the other Japanese analyser, with its dictionary (Apache-2.0)
- IPADIC, the Japanese dictionary (Nara Institute of Science and Technology, IPADIC licence)
- [CC-CEDICT](https://cc-cedict.org/), the Chinese dictionary (MDBG, CC BY-SA 4.0)
- Definitions come from Wiktionary (CC BY-SA)
- For English words, the simple definitions shown first come from [Simple English Wiktionary](https://simple.wiktionary.org/), through the Wiktextract export (kaikki.org), under CC BY-SA 4.0; see `public/dictionaries/NOTICE.txt` and `tools/build-simple-english.py`
- Korean verbs and adjectives the analysers would cut short (듯싶다, 가벼워지다) and the definitions of adjectives said twice (크디크다 "to be very big") are built from Wiktionary through the Wiktextract export (kaikki.org), CC BY-SA 4.0; see `tools/build-korean-headwords.ts`
- Definitions of Korean words Wiktionary has no entry for (고스란히, 능청스럽다) come from the Korean Learners' Dictionary (한국어기초사전) of the National Institute of Korean Language (krdict.korean.go.kr), CC BY-SA 2.0 KR; see `tools/build-korean-learner-glosses.mjs`; so do the Hanja of about 8,000 words in the Korean family file (`tools/build-families.mjs ko <kaikki> <krdict folder>`)
- Word families (the family tree beside a definition, in 21 languages) are built from Wiktionary through the Wiktextract export (kaikki.org), CC BY-SA 4.0, and for Norwegian compounds also from Bokmålsordboka's open data (Språkrådet and the University of Bergen, ord.uib.no); see `public/families/NOTICE.txt` and `tools/build-families.mjs`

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

This project's models are in the repository `hilight-translation-models`, served by GitHub Pages, with 23 pairs: every language the app supports into English, and English into Norwegian (about 730 MB in all). `.env.production` and `.env.development` hold its address and that list, so `npm run build` and `npm run dev` use it without further setup. In the GitHub Actions workflow the same two variables can be set on the build step instead. `removeTranslationData()` in `src/translate/translator.ts` deletes the stored engine and models; Settings does not offer it yet.

Credits and licences:

- [Bergamot translator](https://github.com/mozilla/translations) (Mozilla, University of Edinburgh, Charles University and others; built on [Marian](https://marian-nmt.github.io/)), Mozilla Public License 2.0. The engine is Mozilla's Firefox build (release v0.6.0), shipped unmodified in `public/translation-engine/` with its licence and a `NOTICE` naming the source revision.
- [Firefox Translations models](https://github.com/mozilla/firefox-translations-models) (Mozilla), Mozilla Public License 2.0.

## Built-in voices

**Listen** reads a word aloud with the device's own voice. Where the device has no voice of its own for the book's language (an online voice sends the text to its maker, so it does not count), or where the reader chose HiLight's voice in Settings, Reading, it uses a voice built into HiLight instead (`src/voice/`). The first time, the reader is asked before the download (about 63 MB for most Piper voices, 23 MB for the Ukrainian one, 145 MB for Supertonic, plus about 34 MB of engine, shared by all voices). The files are checked against their SHA-256, kept in the browser's cache storage (`hilight-voice-data`), used offline afterwards, and listed with a Remove button on Settings, Data.

- Piper voices (VITS, one voice per language), run with ONNX Runtime Web; espeak-ng (in `@diffusionstudio/piper-wasm`) turns the text into phonemes. About 0.2 to 0.5 s for a word or sentence on a laptop, about 250 MB of memory while it speaks.
- The Ukrainian voice comes with a list of the stressed vowel in about 129,000 common words (`scripts/voice-stress/uk.txt`, made from Wiktionary by `tools/build-voice-stress.py`): without the list, espeak-ng puts the stress in the right place in only 61 of every 100 of the 3,000 commonest words. `src/voice/stress.ts` moves the stress before the voice speaks.
- Supertonic 3 for Arabic, Hindi, Italian, Japanese and Korean, which have no Piper voice with an open licence, and for Finnish, Polish, Portuguese, Russian, Spanish, Swedish and Ukrainian, where the Piper voices read single words badly (on an iPhone or iPad, which has no room for Supertonic, these seven still use Piper: `onIPhone` in `voices.json`). It takes about 2 s a word on a laptop, at its normal quality (8 steps; fewer steps sound clearly worse), so the sound of the opened word and of the next words is made ahead for a reader who listened in the last five minutes, and a word the reader asks for goes in front of them (`src/voice/speech-turns.ts`), and about 450 MB of memory.
- Chinese and Thai have no voice yet: no open-licence voice was found.

The voice runs in a worker that ends after 30 s unused. It, a language pack's worker (Korean, Japanese) and the on-device translation engine take turns and never run at the same time (`src/big-workers.ts`), since together they would pass what an iPhone allows a page. The translation engine ends a minute after its last translation.

The feature is only on when the build is told where the voices are, with `VITE_VOICES`: the voice sites' addresses, in order, separated by commas. Without it, Listen uses the device's voices only.

### Hosting the voices

```bash
node scripts/fetch-voices.mjs --out ~/hilight-voices          # downloads, checks and sorts the voices into site-1/, site-2/
node scripts/fetch-voices.mjs --out ~/hilight-voices --write-table   # also rewrites src/voice/voices.json
```

`bash scripts/publish-voices.sh` does all of the below in one go (on a computer signed in to GitHub with `gh`), and prints the `VITE_VOICES` line.

The script downloads each voice from the sherpa-onnx releases (tag `tts-models`), keeps the files each needs with its model card or licence, and fills sites of at most 950 MB (GitHub Pages allows 1 GB per site and 100 MB per file; GitHub release downloads do not send `Access-Control-Allow-Origin`). Upload each `site-<n>` folder to its own GitHub Pages repository, add the Supertonic model's own licence (OpenRAIL-M, from its Hugging Face page) to `site-2/supertonic-3/`, and build with:

```bash
VITE_VOICES=https://<user>.github.io/hilight-voices/,https://<user>.github.io/hilight-voices-2/ npm run build
```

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

- the app itself, and your last six books, each at the place you left it
- your saved words
- definitions you have looked up before
- word analysers you have downloaded
- word families and grammar tables you have opened before (the service worker keeps a copy of each language's file)

What needs a network: looking up a word for the first time (the panel says it could not reach the dictionary, and you can still mark words), and downloading a language pack. The fonts come with the app.

A new version is fetched in the background on a visit with a network, and is used from the next time hilight is opened after all its tabs were closed.

To install it on a phone: on Android, open the site in Chrome and choose **Add to Home screen** (or **Install app**) in the menu. On an iPhone or iPad, open it in Safari, tap the Share button and choose **Add to Home Screen**. It then opens in its own window, without the browser's address bar.

## Deploy to GitHub Pages

Work goes into the branch `dev`, and `dev` goes into `main` when a version is ready (see `docs/branches.md`). A push to `main` makes the GitHub Actions workflow test, build and deploy the site. Set GitHub Pages to deploy from **GitHub Actions** in the repository settings.

Your site will be at `https://<username>.github.io/hilight/`.

## Dictionary setup

Definitions come from [Wiktionary](https://en.wiktionary.org/), which gives definitions in English for words of many languages. For an English word, simple definitions from [Simple English Wiktionary](https://simple.wiktionary.org/) are shown first. To use another dictionary for a language, open Settings, the Data tab, press **Use another dictionary**, choose **your own dictionary link**, and enter a URL template with `{word}` (and optionally `{lang}`) as placeholders:

```
https://api.example.com/{lang}/{word}
```

The API should return JSON; hilight tries to parse common response formats.

## How the code is organised

TypeScript, [Preact](https://preactjs.com/) with signals for the interface, Vite for the build. Vitest runs the unit tests.

The folders in the repository:

| Folder | What it holds |
|---|---|
| `src/` | The app itself (next table) |
| `public/` | Files the site serves as they are: starter books, dictionaries, word families, tables of word forms, and the pages for Help, Privacy and so on |
| `tests/` | Unit tests |
| `e2e/` | Browser tests, and the tools that take and compare screenshots |
| `tools/` | Scripts run by hand: they build the data in `public/` and `src/`, measure how well a language works, and check releases |
| `scripts/` | More build scripts, for the Chinese and Vietnamese word tables, the translation models, the voices and the test book |
| `docs/` | How we design, write, test and release |
| `.github/workflows/` | What GitHub runs on each pull request, after each merge and each night |

Build steps for Vite, such as the service worker (`offline-plugin.ts`) and the content security policy (`csp-plugin.ts`), are at the top of the repository.

### The folders in `src/`

| To change... | Look in |
|---|---|
| how an epub is opened, cleaned and divided into chapters | `src/epub/`. It draws nothing on screen. |
| how a PDF, Kindle, text or subtitle file becomes a book | `src/import/`, which writes each of them out as an epub |
| the page of the book: showing a chapter, turning pages, keeping the reader's place, taps and swipes on words | `src/reader/`. It uses no interface framework. |
| what counts as a word or a sentence, and how each language's text is split | `src/text/`, with the language packs in `src/text/analysers/` and the lists of grammar words in `src/text/grammar/` |
| what HiLight knows about each language, one file per language. The questions move here one at a time | `src/languages/` |
| looking up a word: Wiktionary, the downloadable dictionaries, which definition comes first | `src/dictionary/` |
| tables of word forms, and which dictionary word a form belongs to | `src/forms/` |
| the family tree and the parts of a word | `src/families/` |
| phrases, fixed expressions and grammar patterns, and finding them in the text | `src/phrases/` |
| saved words and their levels, the books kept on the device, and counts over a whole book | `src/vocab/` |
| the reader's own levels: their names, their looks and their order | `src/levels/` |
| the word panel a reader has put together: what can be on it, and where | `src/word-panel/` |
| notes on words | `src/notes/` |
| Practice: which card comes next, when a word is due, the wrong answers to choose from | `src/practice/` |
| Sort words: which words wait, and one round of sorting | `src/pile/` |
| the reading history | `src/diary/` |
| translating a sentence on the device | `src/translate/` |
| HiLight's own voices for Listen | `src/voice/` |
| sounds, vibration and the device's own voice | `src/sound/` |
| colours, type and spacing | `src/styles/`. `app.css` lists every style sheet in the order the browser reads them, and a later sheet wins over an earlier one. |
| fetching, checking and storing downloads, in one place for every kind (`docs/downloads.md`) | `src/downloads/` |
| screens, buttons, messages, settings and backups | `src/app/` (next section) |

A few files lie directly in `src/`. `main.tsx` starts the app, `types.ts` holds the types the folders share, and `storage.ts` is the way to localStorage. The others are small helpers.

**One rule holds between the folders:** `src/app/` may use all the others, but none of them may use `src/app/`. When code in another folder needs something from the app, the app hands it over. A test checks this (`tests/guards/general-code.test.ts`).

### Inside `src/app/`

The screens are in `src/app/components/`. Its folders are `word-panel/`, `vocab/`, `practice/`, `sort/`, `settings/`, `diary/` (History), `copies/` (Backups) and `frame/` (what every panel shares). The start page is `StartScreen.tsx`, Contents is `TocPanel.tsx` and Help is `HelpModal.tsx`.

The code behind the screens lies side by side in `src/app/`. Most files have one job, described in the comment at the top. These are good places to start:

| Job | Start with |
|---|---|
| The reading page, joined to the rest of the app | `book-reader.ts` (makes the one reader the whole app uses), `reading-part.tsx` (what is drawn while a book is open) |
| What is on screen, and the reader's settings | `state.ts`, which passes on everything from the files that hold it, such as `what-is-open.ts` and `reading-settings.ts`. New state goes into the file for its job. |
| Opening a book | `open-book.ts`, `book-language.ts`, `reading-place.ts` |
| What a tap, a click or a drag on a word does | `taps.ts`, `gesture-scheme.ts`, `phrase-selection.ts` |
| Opening a definition | `open-word.ts`, `definition-card.ts`, `pressed-word.ts` |
| Going from word to word | `word-mode.ts`, `next-words-ahead.ts` |
| What follows when words, the language or the book change | `actions.ts` |
| Chapters: names, counts, how far the reader is | `book-chapters.ts`, `chapter-place.ts`, `chapter-end.tsx`, `reading-tracker.ts` |
| Keyboard shortcuts | `shortcuts.ts`, the one table that the keys and the Help page both use |
| Messages and Undo | `toasts.ts`, `offer-undo.ts`, `message-words.ts` |
| Backups | `backup.ts`, which passes on what `make-backup.ts`, `restore-backup.ts` and `preview-backup.ts` do |
| Language packs | `analysers.ts` |
| Work done ahead of time | `prepare-ahead.ts`, the one place that decides when |

### What happens when a reader marks a word

This path goes through most of the parts above:

1. `src/reader/gestures.ts` turns the touch into a tap on a word.
2. `src/app/taps.ts` decides what a tap does under the reader's settings. It opens the definition, or gives the word a level.
3. The level is set in `src/vocab/vocabulary.ts`, usually on the word's dictionary form, so that its other forms get it too. The saved words of each language are kept in memory.
4. `vocabulary.ts` tells everything that listens. The reader draws the new highlight (`src/reader/level-paint.ts`), and counts and lists follow.
5. Then the change is written to the browser's database (`src/vocab/db.ts`). If that fails, the reader is told, and the change is tried again.

### Rules for showing a book

Two reading rules follow from showing a chapter as one scrolling page. A book's own page layout is not applied, except vertical text: a Japanese or Chinese book set in vertical lines is shown that way, unless the reader chooses Across for it. And a word is whatever `Intl.Segmenter` finds in a block of text that contains a letter: numbers are not words, furigana is not text, and in French and Italian an elided article or pronoun ("l'", "qu'", "dell'") is split from its word.

Book content is untrusted: chapters go through [DOMPurify](https://github.com/cure53/DOMPurify), scripts and inline styles are removed, and the book's stylesheets lose every `url()` and `@import`, so opening a book makes no network requests.

## Limits

- Definitions come from the English Wiktionary. A word it does not have, or a language it covers thinly, shows that no definition was found. A custom dictionary URL can fill the gap.
- A language pack holds 75 to 700 MB of memory while it is in use (Chinese about 75 MB, Japanese about 115 MB, or 700 MB with Sudachi, Korean about 370 MB). On an older phone the larger ones can be too much. Settings, on the Data tab, removes a pack.
- The first lookup of a word, and the download of a word analyser, need a network.
- A book's own page layout is not applied: a chapter is shown as one scrolling page.
- Name suggestions exist for Chinese only (**Find names in this book**). In other languages, a name is set aside by hand with **Ignore** in the word's panel (the I key).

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

Unit tests are in `tests/`, one file per area (`reader.test.ts`, `dictionary.test.ts`, `vocabulary.test.ts`). `tests/guards/` checks the code itself, for example that no function grows too long. Files ending in `.test.tsx` render components with Testing Library and jsdom, some of them the whole `<App />`. IndexedDB is replaced by `fake-indexeddb`, and `tests/setup.ts` holds the shared set-up. The word analysers run in Node through the `-nodejs` builds of lindera in the dev dependencies. Network calls to Wiktionary are replaced by test doubles; no test needs a network.

`npm run e2e` runs the browser tests in `e2e/`: it builds the app, serves it, and drives the installed Google Chrome or Chromium headless over the DevTools protocol, with real taps, long presses and keys at phone and desktop size. It covers what jsdom cannot check: where words and the popup are on screen, paging, vertical and right-to-left text, word-by-word stepping, the backup file, and the offline reload. It needs no npm packages and no network (Wiktionary is answered from recorded files), and is not part of `npm test`. There are more than 1,000 of these tests, and all of them together take two to three hours on one computer. While you work, run only the files your change touches:

```bash
node e2e/run.mjs --files=menus.e2e.mjs,keyboard.e2e.mjs   # only these files
node e2e/run.mjs --most-used                              # what readers do most
```

GitHub runs the second set on every pull request. After each merge into `dev` it runs all of them, divided over six machines. See `e2e/README.md`.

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
