# Test report: 11 real epubs, and the plan that follows from it

Date: 2026-11-24. Branch: `rewrite` at `3ed512f`. Browser: the Chromium pane of the Claude desktop app, dev server.

## What was tested

Eleven books from `~/Documents/Personal/Reading` (the iCloud Books folder could not be read; macOS denies the app access to iCloud Drive).

| Book | Language | Sections | Notes on the file |
|---|---|---|---|
| Harry Potter 1 (Seizansha) | Japanese | 43 | furigana on most kanji, vertical-writing CSS |
| Harry Potter 1 (Futabasha) | Japanese | 25 | no furigana, Calibre conversion |
| Harry Potter 1 | Arabic | 24 | right-to-left |
| Ficciones, Borges | Spanish | 99 | scanned book, one section per print page, table of contents with one entry |
| Les Misérables IV | French | 7 | very long sections (up to 29,600 words) |
| Fjerde ving | Norwegian | 51 | |
| Why We Sleep, The Science of Trust, The Hiking Book From Hell, Expecting Better, Cribsheet | English | 38 to 49 each | many images, footnote links, URLs |

Three kinds of test:

1. **Parser sweep.** Every section of every book was loaded, sanitised and its text extracted (449 sections).
2. **Scripted functional tests in the running app, per book.** Open the book, page through every section, follow table-of-contents entries, cycle a word, mark a section known and undo, scan the whole book for the vocabulary panel. Plus dictionary lookups for 20 real words per language.
3. **Hands-on session.** Reading the Spanish book with mouse and keyboard (clicks, right-click definitions, vocabulary panel), then the Norwegian and one English book at phone width (375 px).

## What works

- All 11 books open. All 449 sections load with no errors. Opening takes 25 to 300 ms.
- The language is read correctly from every book (ja, ar, es, fr, nb, en).
- Every table-of-contents entry points at a section that exists (424 entries, none dead).
- No image is broken (363 images).
- Speed holds on the largest section (29,600 word spans): showing it takes 0.2 to 0.4 s, cycling a word that occurs 653 times takes 22 ms, marking the section known 130 ms, a review step 3 ms. Scanning a whole book for its 7,000 to 15,500 distinct words takes 30 to 130 ms.
- Arabic is laid out right to left (23 of 24 sections carry the direction).
- Cycling, undo, mark-known, definitions with dictionary forms ("provocaron" shows "provocar"), grouping by dictionary form ("lluvia" + "lluvias"), resume after reload, phone layout: all behave as intended.
- In Latin-script books the words highlighted on the page and the words the vocabulary panel lists for the same section are identical (checked on three chapters).

## Discrepancies

Severity: **high** = wrong data for a whole language or content the reader cannot reach; **medium** = visible daily, with a workaround; **low** = cosmetic or rare.

### Words

| # | Finding | Evidence | Severity |
|---|---|---|---|
| W1 | **Furigana is treated as text.** The small reading aids above kanji (`<rt>` inside `<ruby>`) are highlighted as words of their own, and they split the kanji word they sit on: 翌朝 becomes 翌 and 朝, with よく, あ, さ as three more "words". | Seizansha edition: 11,239 ruby elements. In one chapter 20 words exist only on the page and 93 only in the panel's scan, so the page and the panel disagree. | high (Japanese) |
| W2 | **A word is cut wherever the book's markup changes inside it**, because each text node is split into words separately. W1 is the common case; a drop cap (`<span>O</span>nce`) would be another. | Cause read from `highlighter.ts`. Not seen in the Latin-script books tested. | medium |
| W3 | **Numbers count as words.** "1", "1001", "4.2", "2023" are highlighted, can be saved, and fill the top of the vocabulary panel's list. | 71 to 638 number-only "words" per book. | medium |
| W4 | **French elisions are one word with their article or pronoun.** "l'insurrection", "d'un", "s'empare" are stored separately from "insurrection", "un", "empare", and none of the three has a Wiktionary entry. | 3 of 4 elided forms tried: not found. | medium (French, Italian, Catalan) |

### Dictionary

| # | Finding | Evidence | Severity |
|---|---|---|---|
| D1 | **The most common short words have no definition outside English.** For pages with entries in very many languages, Wiktionary's definition service returns the English entry only. | Spanish "a" and Norwegian "i": the response contains the key `en` and nothing else. | medium |
| D2 | **Arabic lookups mostly fail.** Words carry the article ال or the conjunction و as a prefix, and Wiktionary lists the bare word. | 6 of 20 found (French 19, Spanish 19, Norwegian 18, English 17 of 20). | medium (Arabic) |
| D3 | **Japanese inflected forms are not found.** 聞かせた and きっぱりと fail; dictionary forms (起きる, 学校) succeed. The browser's word splitter decides the pieces. | 6 of 8 found. | low, needs a spike |
| D4 | **A slow lookup is reported as "Could not connect".** A first lookup takes 0.4 to 4 s; under several parallel lookups some pass the 8 s limit. | 4 of 60 lookups in one run. | low |

### Navigation and reading

| # | Finding | Evidence | Severity |
|---|---|---|---|
| N1 | **Picture-only pages are skipped** when paging with Space, the arrows or the chapter buttons, because a section without words counts as empty. They can only be reached from the table of contents. | The Hiking Book: 10 sections, each holding one photo or the cover. Seizansha Harry Potter: 22 of 43 sections. | high |
| N2 | **Nothing shows where you are in the book**, and there is no way to jump except the table of contents. | Ficciones has 99 sections and a table of contents with one entry. | medium |
| N3 | **Right-to-left books page the wrong way round.** The right edge and the right arrow mean "forward" and "next word"; in Arabic the next word is to the left. | Read from `gestures.ts` and `shortcuts.ts`; touch not tested. | medium (Arabic, Hebrew) |
| N4 | **The vocabulary panel lists a book's 7,000 to 15,500 words alphabetically.** A learner looking for what to study next gets digits first (W3), then "a…". There is no order by frequency. | Hands-on session. | medium |
| N5 | A table-of-contents entry that points at an id on `<body>` scrolls to the top of the section. This is the right place, reached by accident. | Futabasha edition, all 17 entries. | low |
| N6 | "Next chapter" and "Mark chapter known" say "chapter" where the book's sections are print pages. | Ficciones. | low |
| N7 | Japanese books that ask for vertical writing are shown horizontally. This suits a scrolling page; it is a choice that was never made on purpose. | Both Japanese editions. | decision needed |

### Appearance

| # | Finding | Severity |
|---|---|---|
| A1 | At 375 px outside focus mode the toolbar clips "Contents" and hides the book title. | low |
| A2 | "Forget in book" and "Forget all" look disabled while they are enabled. | low |
| A3 | Unknown (purple) and learning (blue) are hard to tell apart at a glance on the dark background. | low, subjective |

### Not covered

Real touch input, a PDF in the reference pane, export and import, books in languages whose code is not in the app's list (a Norwegian book tagged `no` rather than `nb` would not select Norwegian), and the iCloud Books folder. Key presses sent by the test tool were sometimes dropped; presses that arrived behaved correctly, so this is recorded as a limit of the tool.

## Plan

Two one-week sprints. Points are relative size (1 = an hour or two, 3 = about a day, 5 = two to three days). Every story ends with unit tests for the new behaviour, and the fixture `public/test-multilingual.epub` gains the markup that exposed the problem (ruby, a drop cap, a picture-only section, an elision).

### Sprint 1: the page shows the right words, and all of the book

Goal: for every tested language, the spans on the page are the words a reader would name, and paging reaches every section.

| Story | Fixes | Points | Done when |
|---|---|---|---|
| 1.1 Split text into words per block of text, then map the pieces back onto the text nodes; ignore `<rt>` and `<rp>`. The book scan uses the same function. | W1, W2 | 5 | 翌朝 with furigana is one span group with one `data-word`; furigana has no span; page words and scanned words are equal on the Seizansha chapter that now differs by 113. |
| 1.2 A token made only of digits and separators is not a word. | W3 | 1 | No number-only entry in any of the 11 books' scans. |
| 1.3 Paging skips a section only when it has neither words nor images. | N1 | 2 | Paging forward through The Hiking Book visits 44 of 44 sections. |
| 1.4 French, Italian and Catalan: split a leading elided article or pronoun (l', d', s', n', qu', j', m', t', c') from the word. | W4 | 3 | "l'insurrection" yields "l'" and "insurrection"; lookup of the latter succeeds. |
| 1.5 Decide vertical writing (N7): keep horizontal and record it in the README, or honour `writing-mode` with a sideways-scrolling page. | N7 | 1 for the decision | Written down. |

Sprint total: 12 points.

### Sprint 2: lookups succeed more often, and the reader can find their way

Goal: definition coverage of at least 15 of 20 in every tested language, and a reader always knows where they are.

| Story | Fixes | Points | Done when |
|---|---|---|---|
| 2.1 When the definition response lacks the book's language, fetch the page through the MediaWiki parse API and read that language's section. | D1 | 5 | Spanish "a" and Norwegian "i" return definitions. |
| 2.2 Lookup fallbacks per language: Arabic without ال, و, ف, ب, ل prefixes and without vowel marks; tried only after the exact form fails. | D2 | 3 | Arabic sample reaches 15 of 20. |
| 2.3 Spike: Japanese inflected forms. Options are a lookup fallback through Wiktionary's search, or a morphological splitter in place of `Intl.Segmenter`. | D3 | 2 (time-boxed) | A written recommendation with bundle-size cost. |
| 2.4 A timed-out lookup says "The dictionary is slow to answer" and offers a retry. | D4 | 1 | Message and button present; test with a delayed fetch. |
| 2.5 Progress in the bottom bar ("section 50 of 99, 48 %") and a slider in the contents panel to jump to any section. | N2 | 3 | Works on Ficciones. |
| 2.6 Vocabulary panel, book mode: order by how often the word occurs in the book, with a toggle back to A to Z. | N4 | 3 | The scan returns counts; the first rows of the Spanish book are common words, not digits. |
| 2.7 Right-to-left sections mirror edge taps and the left and right arrows. | N3 | 2 | In the Arabic book the left arrow moves to the next word in review mode. |
| 2.8 Small fixes: toolbar at 375 px, enabled-button contrast, "section" wording when the table of contents has fewer entries than a fifth of the sections, body-id fragments resolved on purpose. | A1, A2, N5, N6 | 2 | Screenshots at 375 px; unit test for the body id. |

Sprint total: 21 points. If that is too much for a week, 2.6 and 2.8 move to a third sprint.

### Later

- A colour pass on unknown versus learning (A3), with a light theme.
- Language codes outside the list: map `no` to `nb`, and offer the book's language even when the app has no entry for it.
- A test session on a phone, and the checks listed under "Not covered".

## Sprint 1 result (2026-11-24)

All five stories are done. Checked against the books that exposed each problem:

| Story | Check | Before | After |
|---|---|---|---|
| 1.1 Words per block, furigana ignored | Seizansha Harry Potter, one chapter: words on the page that the scan lacks, plus the reverse | 113 | 0 |
| | Furigana spans in that chapter | several thousand | 0 |
| | 翌朝, 叩く, 分厚い | split at each furigana | one word each |
| 1.2 Numbers | Number-only "words" in four books | 71 to 638 per book | 0 |
| 1.3 Picture pages | Sections reached by paging: The Hiking Book / Seizansha Harry Potter | 34 of 44 / 21 of 43 | 44 of 44 / 43 of 43 |
| 1.4 Elisions | "l'…", "d'…", "qu'…" forms among Les Misérables' words | present | none; "aujourd'hui", "quelqu'un", "prud'homme" stay whole |
| | Lookup of "insurrection" | "l'insurrection" not found | found |
| 1.5 Vertical writing | Decision | open | horizontal, recorded in the README |

Speed is unchanged: the 27,700-word section is wrapped in 64 ms.

Two things changed that the plan did not name:

- A book now opens on its cover when the first section is a picture. Before, it opened on the first section with text.
- A footnote mark stays apart from the word before it ("primer" and "21", where joining text across markup would have produced "primer21").

The checks ran against the app's modules in the browser. The browser pane was hidden during this run, which stalls on-screen rendering, so the on-screen look of the changes (in particular a Japanese page) was not looked at.

## Spike 2.3: Japanese inflected forms (2026-11-24)

**Question.** Lookups of forms such as 聞かせた fail. Is the cure a lookup fallback, or a different way of splitting Japanese into words?

**What was measured.** A ten-sentence passage from the Harry Potter chapter, split by the browser's `Intl.Segmenter`, and each distinct piece looked up on Wiktionary.

**Findings.**

1. The splitter cuts every inflected verb into pieces that are not words. 言い聞かせた ("told himself") becomes 言 | い | 聞 | か | せ | た. 覚ました becomes 覚 | ま | した. 開けなかった becomes 開 | け | なか | っ | た. Nouns, names and particles come out whole (翌朝, 魔法使い, 学校, ハリー, は, を).
2. 59 of the 71 distinct pieces have a Wiktionary page, but that number says little: the pages found for か, せ, た and ま describe single syllables, which is no help to someone who wanted "told himself".
3. A lookup fallback cannot repair this, because the click lands on a fragment and the app never sees the whole verb. Wiktionary's search does map きっぱりと to きっぱり, which helps adverbs with a trailing particle and nothing else.
4. Separate from splitting: Wiktionary's definition service answers "not found" (HTTP 404) for pages that exist, among them 固, 閉, 開, まだ and 大きな. Story 2.1's fallback now covers this case too.

**Options.**

| Option | What it gives | Cost |
|---|---|---|
| A. A morphological analyser for Japanese (lindera-wasm with the IPADIC dictionary, maintained, last release September 2026; or kuromoji.js, last release 2022) | Verbs and adjectives as one word each, plus each word's dictionary form and reading. The dictionary form serves lookup and grouping directly, with no Wiktionary request. | About 18 MB of dictionary data (size of the npm package unpacked; smaller over the wire once compressed), downloaded the first time a Japanese book is opened and then cached. The tokenizer becomes "prepare a language, then split", because loading is asynchronous. Roughly 5 to 8 points. |
| B. Glue a kanji piece to the hiragana pieces after it, except known particles | Whole verbs most of the time, with no download. | Wrong joins wherever a particle list is not enough, and the result is still an inflected form with no dictionary form, so lookups keep failing. Roughly 3 points for a partial result. |
| C. Leave it | Nouns and names work; verbs do not. | None. |

**Recommendation: option A, loaded only for Japanese.** It is the only option that gives both whole words and dictionary forms, and the 18 MB is paid by Japanese readers alone, once. The same "prepare a language" hook would later take a Chinese or Korean analyser. If the download size is not acceptable, choose C over B: B costs about half as much work and leaves lookups broken.

This is a product decision (a large download for one language), so it is not scheduled.

## Sprint 2 result (2026-11-24)

All stories are done except 2.3, which was a spike (written up above). 221 tests pass.

| Story | Check | Before | After |
|---|---|---|---|
| 2.1 Read the page when the definition service leaves the language out or answers 404 | Spanish "a", Norwegian "i", Japanese 固 | not found | found |
| 2.2 Arabic fallback forms | 20 words from one chapter | 6 found | 13 found (8 of them through a fallback form; 2 of the 7 misses are the names Harry and Hagrid) |
| 2.4 Slow answers | Timeout, rate limit (429) and server errors | "Could not connect" or "No definition found" | "The dictionary is slow to answer." with a Try again button |
| 2.5 Position and jumping | Ficciones, section 50 | nothing shown | "50 / 99 · 49%" in the bottom bar; a slider in the contents panel; the current contents entry is marked |
| 2.6 Frequency order | Ficciones, vocabulary panel | digits, then A to Z | "de ×2544, la ×1607, el ×1478 …", switchable to A to Z |
| 2.7 Right to left | Arabic book, review mode, left arrow | previous word | next word (which lies to the left) |
| 2.8 Small fixes | Phone toolbar, button contrast, "section" wording, body-id links, Norwegian tagged `no` | see findings | fixed; unit tests for each |

Short of target: Arabic reached 13 of 20, and the goal was 15. Inflected forms with attached pronouns (ساقها, "her leg") and plurals (العملات) are still missed.

What the live Wiktionary check added to the plan:

- Pages such as "a" and "i" are split over subpages ("a/languages A to L"), so finding Spanish "a" takes five requests. An ordinary fallback takes three.
- Japanese まだ is still not found: its entry is only a pointer to 未だ.

Found during the on-screen check and fixed: the bottom bar's key hints wrapped onto a second line next to the new position indicator, and the vocabulary panel still said "chapter" in a book of sections.

# Test round 2: 21 books, three new languages (2026-11-24)

State under test: the working tree after sprints 1 and 2. Books from the iCloud Books folder, now readable.

| Books | Language | What they add |
|---|---|---|
| 해리 포터와 마법사의 돌, 아몬드, 코스모스, 달빛조각사 01 | Korean | a new script; words carry particles and endings |
| Korean Stories for Language Learners | Korean and English | two languages in one book, tagged English; 66 tables |
| 默读 (three editions) | Chinese | 187 and 205 sections; one edition tagged `und` |
| Der Sinn des Denkens | German | capitalised nouns, long compounds |
| Harry Potter y la Piedra Filosofal, Maskiner som tenker | Spanish, Norwegian | regression checks |
| Moby-Dick, The Chronicles of Narnia (40 MB), Principles of Neural Science (129 MB, 1,331 contents entries) | English | size |
| Getting Clojure, NLP with Transformers, Category Theory for the Sciences | English | code listings, 700 `pre` blocks, 405 formula images, no readable table of contents |
| Book.epub | English | a publisher's template with dead links |

Method as in round 1: a parser sweep over every section (1,900 sections), scripted functional tests in the running app, 16 dictionary lookups per new language, and a look at the screen for the unusual books. Testing ran in a second dev server on its own port so that it could not touch the storage of a tab the app was being used in.

## What works

- All 21 books open; no section fails to load; no image is broken (1,400 images).
- Paging reaches every section in every book tested this way (30/30, 14/14, 187/187, 20/20).
- The sprint 1 and 2 changes hold on new material: Korean, Chinese and German pages are split into words and highlighted, cycling works, scans take 70 to 380 ms, the position indicator and the "section" wording appear where they should (달빛조각사 has 14 sections and one contents entry).
- The 129 MB book opens, is kept for resume (129 MB in IndexedDB), and comes back after a reload at the right section, 4.9 s after the page starts loading.

## Discrepancies

### Language

| # | Finding | Evidence | Severity |
|---|---|---|---|
| L1 | **The book's language cannot be changed while a book is open.** The header that holds the selector is hidden during reading, and the settings dialog has no selector (removed in the rewrite). Reopening the book applies its tagged language again. | Korean Stories is tagged English: its Korean text can never be read as Korean. 默读 Anthology is tagged `und`, so it is read in whatever language was last used. | high |
| L2 | One language per book. A bilingual reader has its English half counted as vocabulary of the other language, or the reverse. | Korean Stories for Language Learners. | low, noted |

### Dictionary

| # | Finding | Evidence | Severity |
|---|---|---|---|
| D5 | **German nouns are not found.** Words are looked up in lower case, and Wiktionary's page names are case-sensitive. | 12 of 16 found; "fortschritte" and "szenarien" fail, "Fortschritte" exists. | high (German) |
| D6 | **Chinese words written in simplified characters are mostly not found.** Their pages hold only a pointer to the traditional form ("see 電話"). Japanese まだ → 未だ is the same case. | 7 of 16 found; 电话, 听见, 两 fail. | high (Chinese) |
| D7 | **Korean lookups almost never succeed.** A word in running text carries a particle (해리는, 돈을, 호그와트에) or a verb ending (들으셨잖아요). | 2 of 16 found. The vocabulary shows the same thing: 18,266 distinct "words" in one novel, 11,543 of them occurring once. | high (Korean) |
| D8 | **Lookups are slow.** The fallback added in sprint 2 means a word the first service does not have costs two or three requests in a row. | 16 lookups took 9 s (Korean), 26 s (German), 43 s (Chinese). | medium |

### Books that are not plain prose

| # | Finding | Evidence | Severity |
|---|---|---|---|
| P1 | **Code listings are highlighted as words and lose their fixed-width font.** | Getting Clojure: `true`, `"four"` inside listings are vocabulary; NLP with Transformers has 700 `pre` blocks. | medium |
| P2 | **A drawing with dark lines on a transparent background disappears on the dark page.** | Category Theory: one of the first diagrams on the page is barely visible; those with a white background are fine. | medium |
| P3 | **A table of contents with stray text before its XML declaration is read as empty.** | Category Theory: 110 sections, contents panel empty (the slider still works). | medium |

### Size

| # | Finding | Evidence | Severity |
|---|---|---|---|
| S1 | **Opening a large book freezes the page**, because the whole archive, pictures included, is unpacked at once. | 129 MB book: 2 to 3 s frozen, 223 MB of memory. 40 MB book: 0.9 s. | medium |
| S2 | **A very long table of contents is slow to open.** | 1,331 entries: 2.7 s. | medium |

### Noted, not planned

- Chinese personal names are split into single characters (骆 | 闻 | 舟). Like the Japanese verbs of spike 2.3 and the Korean endings of D7, this needs a real morphological analyser per language; the decision from spike 2.3 is still open.
- Single letters in formulas ("S", "T") count as words.

### Still not covered

Touch input on a real phone, vocabulary export and import through the buttons, a PDF in the reference pane (the test PDF was still downloading from iCloud).

## Plan

### Sprint 3: lookups work in the new languages, and the reader controls the language

| Story | Fixes | Points | Done when |
|---|---|---|---|
| 3.1 A language selector that is reachable while reading; the choice is remembered per book and wins over the book's tag; a book whose tag is missing or contradicted by its script (Hangul, kana, Han, Arabic, Cyrillic, Thai) gets the language its text points to. | L1 | 5 | Korean Stories can be read as Korean and stays Korean after reopening; 默读 Anthology opens as Chinese. |
| 3.2 Fallback forms for German: the word with a capital first letter. | D5 | 1 | German sample reaches 15 of 16. |
| 3.3 Follow "see …" pointers: simplified to traditional Chinese, kana to kanji. | D6 | 3 | 电话 and まだ return definitions; Chinese sample reaches 13 of 16. |
| 3.4 Fallback forms for Korean: the word without a trailing particle. | D7 | 2 | 해리는, 돈을, 호그와트에 resolve to their nouns. Verbs stay unsolved. |
| 3.5 Faster lookups: measure which request answers for which language, ask in that order or in parallel, and remember misses for the session. | D8 | 3 | The three 16-word samples take under a third of today's time. |

Sprint total: 14 points.

### Sprint 4: technical books and big books

| Story | Fixes | Points | Done when |
|---|---|---|---|
| 4.1 Text in `pre` and `code` is not split into words and keeps a fixed-width font. | P1 | 2 | No word span inside a listing in Getting Clojure; the scan agrees. |
| 4.2 Pictures get a light backing. | P2 | 1 | The Category Theory diagram is readable; photos look unchanged. |
| 4.3 The contents file is read even with text before its XML declaration, and when it only parses as HTML. | P3 | 2 | Category Theory shows its table of contents. |
| 4.4 Unpack a book's files on demand. | S1 | 5 | The 129 MB book opens in under 0.5 s and memory after opening stays under 80 MB. |
| 4.5 A long table of contents opens collapsed to its top level, with the branch holding the current section open. | S2 | 3 | 1,331 entries: the panel opens in under 0.3 s. |

Sprint total: 13 points.

## Sprint 3 result (2026-11-24)

292 tests pass. Each story was checked in the browser against the book that exposed the problem.

| Story | Check | Before | After |
|---|---|---|---|
| 3.1 Language control | Korean Stories: switch to Korean, close, reopen | impossible | Korean, and still Korean after reopening |
| | Where the selector is | header only, hidden while reading | settings dialog and the "⋯" menu as well |
| 3.2 German capital forms | 16 words from Der Sinn des Denkens | 12 found, 26 s | 14 found, 2.2 s (the two misses are the English words "science" and "fiction") |
| 3.3 "see …" pointers | 16 words from 默读 | 7 found | 15 found (7 through the traditional form: 电话 → 電話, 听见 → 聽見) |
| | Japanese まだ | not found | 未だ |
| 3.4 Korean particles | 16 words from 해리 포터 | 2 found | 7 found (5 through the bare noun: 돈을 → 돈, 이모부가 → 이모부) |
| 3.5 Speed | Time for the 16-word samples | de 26 s, zh 43 s, ko 9 s | de 2.2 s, zh 36 s, ko 9 s |

Not met:

- **Speed for Chinese and Korean.** The target was a third of the earlier time; only German reached it. The time goes into one kind of request, the one that fetches a language's section of a page (median 1.0 s, up to 4 s, against 0.07 s for the definition service). A simplified Chinese word needs two of them, one for its own page and one for the traditional page. Korean now sends more requests than before (the particle forms) and finds more in the same time.
- **Korean** reached 7 of 16; the misses are verbs and adjectives with endings (들으셨잖아요, 가서, 배울), which the plan left out, and two names.
- **Detection by script** did not change the result for Korean Stories: about 77 % of its letters are Latin, so English is its majority language and the tag is right. The reader's choice is what makes it Korean. The edition of 默读 tagged `und` turned out to be an English translation.

One side effect to know: 해리는 ("Harry", with a particle) now finds 해리, which Wiktionary defines as "nautical mile". A fallback form can land on a different word with the same spelling.

## Sprint 4 result (2026-11-24)

| Story | Check | Before | After |
|---|---|---|---|
| 4.1 Code is not prose | Getting Clojure, one section | 122 "words", listings in the reading font | 114 words, none inside a listing, listings in a fixed-width font |
| 4.2 Picture backing | Category Theory diagrams | dark lines on the dark page | off-white backing; drawings readable |
| 4.3 Tolerant contents file | Category Theory | 0 entries | 109 entries |
| 4.4 Unpack on demand | Principles of Neural Science (129 MB): time to open | 3.1 s, page frozen | 0.06 s |
| | Memory after opening | 223 MB | 76 MB |
| 4.5 Long table of contents | Same book, 1,331 entries: time to open the panel | 2.7 s | 0.02 s, 30 entries shown, the current branch open |

Added during the check: Getting Clojure marks its listing lines with a class on table cells (`codeline`), so that class and two other common ones count as code.

Also checked now: a 41 MB PDF opens in the reference pane beside a book.

## Open after four sprints

- **A morphological analyser for Japanese, Korean and Chinese** (spike 2.3). It is the one change that would fix Japanese verbs split into syllables, Korean verb endings and Chinese names split into single characters. It costs a download of roughly 18 MB per language for readers of that language. This is the largest remaining quality gap and it needs a decision.
- **Lookup speed for Chinese**, about 2 s per word. Asking the definition service for the traditional form directly, once the pointer is known, may avoid the second slow request; not tried.
- **Arabic** at 13 of 20.
- **Bilingual books**: one language per book.
- **Not tested**: touch input on a real phone; vocabulary export and import through the buttons.
- **No visual check on a phone** of the sprint 3 and 4 changes.

# Plan: morphological analysers for Japanese, Korean and Chinese (2026-11-24)

## What was tried

The lindera analyser (Rust compiled to WebAssembly, MIT licence, releases through 2026) ships one package per dictionary. I ran the three dictionaries in Node on sentences from the test rounds.

| Language | Dictionary | File to download | Start-up | Speed |
|---|---|---|---|---|
| Japanese | IPADIC | 17.8 MB | 0.14 s | 11,000 characters in 6 ms |
| Korean | ko-dic | 37.6 MB | 0.31 s | 17,000 characters in 11 ms |
| Chinese | CC-CEDICT | 12.4 MB | 0.10 s | 7,600 characters in 5 ms |

The files hardly compress (the Japanese one is 16.6 MB gzipped), so these are the sizes a reader downloads, once per language. Korean is twice what I estimated before the test.

What each returns for a sentence that fails today:

- **Japanese.** 言い聞かせた comes back as 言い聞かせ (verb, dictionary form 言い聞かせる) + た (auxiliary). 開けなかった as 開け (開ける) + なかっ + た. Each piece carries its part of speech, dictionary form and reading. The verb is whole and its dictionary form is known; the auxiliaries still have to be joined to it.
- **Korean.** 돈을 comes back as 돈 (noun) + 을 (particle); 가서 as 가 (verb) + 서 (ending); 배울 as one piece with the note "배우 + ㄹ"; 들으셨잖아요 as 들으 + 셨잖아요 with its stem 듣. The pieces are smaller than a reader's word, so they have to be joined back into the word as printed, keeping the first piece as the dictionary form (verbs get 다: 가다, 배우다, 듣다).
- **Chinese.** 说话, 听见, 电话, 传来, 一阵 come out as words, each with its pinyin, its traditional form and an English definition from the dictionary itself. The name 骆闻舟 is still split into three characters, because a name is in no dictionary. This corrects what I wrote earlier: the analyser does not fix names.

## What changes for the reader

| | Today | With the analyser |
|---|---|---|
| Japanese verbs and adjectives | one highlight per syllable or two | one highlight per word |
| Korean | 해리는, 해리가, 해리의 are three vocabulary words | one word, 해리 |
| What is saved and looked up | the form as printed | the dictionary form (言い聞かせる, 돈, 가다) |
| Chinese definitions | Wiktionary, about 2 s per word | from the downloaded dictionary, instant and offline; Wiktionary stays as a second source |
| First time a book in the language is opened | nothing to wait for | a one-time download of 12 to 38 MB, with the option to decline |

## Design

- **One interface, three adapters.** `src/text/tokenizer.ts` keeps its `tokenize(text, language)` call. A token gains optional fields: `lemma` (dictionary form), `reading`, `gloss`. A new `prepareLanguage(language)` loads the analyser for a language if there is one and the reader has agreed; `tokenize` uses it when loaded and falls back to the browser's splitter when not. The highlighter and the whole-book scan call `tokenize` as they do now, so the page and the vocabulary panel keep agreeing.
- **The saved word becomes the dictionary form** for languages with an analyser: `data-word` on a span is the token's lemma. Lookups and grouping then need no Wiktionary request to find the dictionary form.
- **Each adapter owns its joining rule.** Japanese: a verb or adjective takes the auxiliaries that follow it. Korean: the pieces between two spaces form one word. Chinese: tokens as given.
- **Loading.** Each adapter is a separate lazy chunk, and the dictionary file is a static asset next to the app (GitHub Pages allows files up to 100 MB). The browser's cache keeps it; the Cache Storage API can keep it for offline use.
- **Consent.** The first time a Japanese, Korean or Chinese book is opened, the app asks once: "Better word splitting for Japanese needs a 17.8 MB download." The answer is stored per language and can be changed under Settings, where the downloaded data can also be removed.
- **Licences.** The dictionaries need attribution: IPADIC (its own permissive licence), mecab-ko-dic (Apache 2.0), CC-CEDICT (CC BY-SA 4.0). A credits section in the README and the Help dialog covers it.

## Risks

- **Vocabulary already saved in these languages** is keyed by printed form. After the change, a saved 돈을 no longer matches a page that now says 돈. Story 5.5 converts saved words once by running them through the analyser.
- **Memory on phones.** A 38 MB dictionary held in memory on a phone has not been measured.
- **Joining rules are judgement calls.** How much to attach to a Japanese verb (聞かせた as one word, but 聞かせてくれなかった?) needs examples from the books and a reader's eye.
- **The Korean download is large.** If 38 MB is too much, Korean can ship later or stay opt-in only.

## Sprint 5: the hook, and Japanese

| Story | Points | Done when |
|---|---|---|
| 5.1 `prepareLanguage` and the analyser interface; tokens carry a dictionary form; spans, vocabulary and lookups use it | 5 | With a fake analyser in a unit test, the page, the scan and a lookup all use the dictionary form; without one, nothing changes for any language. |
| 5.2 Loading: lazy chunk, dictionary as a static asset, progress shown, consent asked once and kept, fallback when declined, offline or failed | 3 | Opening a Japanese book asks once; declining reads the book as today; the production build's main bundle does not grow. |
| 5.3 Japanese adapter: map the analyser's pieces onto the text (furigana already left out), join auxiliaries to their verb or adjective | 5 | In the Harry Potter chapter, 言い聞かせた, 覚ました and 開けなかった are one highlight each with dictionary forms 言い聞かせる, 覚ます, 開ける. |
| 5.4 Popup shows the reading and the dictionary form | 1 | The popup for 言い聞かせた shows いいきかせる. |
| 5.5 Convert vocabulary saved before the change, once per language, with undo | 2 | A saved 開け becomes 開ける; nothing is lost when the analyser is declined. |
| 5.6 Measure: lookups for 16 Japanese words from the chapter | 1 | At least 13 of 16 found. |

17 points.

## Sprint 6: Korean and Chinese

| Story | Points | Done when |
|---|---|---|
| 6.1 Korean adapter: join pieces into the printed word, dictionary form from the first piece, 다 added to verb and adjective stems | 5 | 해리는, 해리가 and 해리의 are one vocabulary word; 가서 looks up 가다; the 16-word sample reaches 12 found. |
| 6.2 Chinese adapter: words from the dictionary; definition, pinyin and traditional form from the dictionary shown at once, Wiktionary as a second source asked with the traditional form | 3 | 电话 shows its definition with no network request; the 16-word sample takes under 2 s. |
| 6.3 Settings: per language, whether the data is downloaded, its size, a button to remove it | 2 | Removing the data returns the language to today's behaviour. |
| 6.4 Credits for the three dictionaries | 1 | README and Help dialog name them with their licences. |
| 6.5 Phone check: memory and start-up with the Korean dictionary on a real phone | 1 | Numbers recorded; a decision on whether Korean stays opt-in. |
| 6.6 Re-run both test rounds' Japanese, Korean and Chinese books | 2 | Results appended here. |

14 points.

## Sprint 5 result (2026-11-24)

340 tests pass, among them tests that run the real analyser on sentences from the books. Checked in the browser on the Seizansha Harry Potter chapter.

| Story | Check | Before | After |
|---|---|---|---|
| 5.1 The hook | A language without an analyser | | unchanged; every earlier test passes untouched |
| 5.2 Ask once, download, fall back | Opening the Japanese book | | the book appears at once; a dialog offers the 17.8 MB download; after "Download" the page is re-split in place within about 3 s |
| | Main bundle | 142 kB | 150 kB (analyser code is in its own 28 kB chunk, the dictionary a separate 17.8 MB file) |
| 5.3 Japanese words | 言い聞かせた, 覚ました, わかった, やってきて | 2 to 6 highlights each | one highlight each, saved as 言い聞かせる, 覚ます, わかる, やってくる |
| | Words on the chapter's page | 9,567 | 7,786 |
| 5.4 Popup | 言い聞かせた | looked up a syllable | "言い聞かせた · いいきかせた → 言い聞かせる", then "persuade, instruct" |
| 5.5 Saved words | A saved 開け | stops matching | becomes 開ける, with an Undo |
| 5.6 Lookups | 16 words from the chapter | pieces of words | 13 found (misses: 舞い降りる, 突っつく, and the name ハグリッド) |

The joining rule, with examples, is in the comment at the top of `src/text/analysers/japanese.ts`. In short: a verb or adjective takes the auxiliaries, dependent verbs and the particles て, で, ば that follow it; a noun is never joined to する; a run holds at most one dependent verb, so a very long chain is cut in two.

Known limits:

- The reading shown is that of the printed form (いいきかせた), where story 5.4 asked for the dictionary form's reading. The analyser does not give the latter.
- The dictionary is sometimes wrong: in 彼は行って it reads 行って as a form of 行う.
- The download shows a percentage only when the server states the file's size and does not compress it. Whether GitHub Pages does is unchecked.
- Turning the analyser off stops using it but does not free its memory until the page is reloaded.
- Not checked on a phone.

## Sprint 6 result (2026-11-24)

377 tests pass, among them tests that run the real Korean and Chinese analysers on sentences from the books. Checked in the browser on 해리 포터와 마법사의 돌, Korean Stories for Language Learners, both editions of 默读 and both Japanese Harry Potter editions.

| Story | Check | Before | After |
|---|---|---|---|
| 6.1 Korean | 해리는, 해리가, 해리의, 해리에게, 해리한테는 (12 forms in the chapter) | 12 vocabulary words | one word, 해리 |
| | 가서, 들으셨잖아요, 배울, 행동했다 | not found | saved and looked up as 가다, 듣다, 배우다, 행동하다 |
| | Distinct words in the first chapter (3,636 printed words) | 2,147 | 1,232 |
| | Lookups, 16 words from the chapter | 7 found, 9 s | 14 found, 0.8 s (misses: 아무짝, 이웃사람) |
| | Names the dictionary lacks: 해그리드, 덤블도어, 더즐리, 맥고나걸 | | saved whole, under one entry per name |
| 6.2 Chinese | 电话 and 15 other two-character words | definition after 2 to 4 requests; 36 s for 16 | pinyin and definition shown at once from the downloaded dictionary, no request; Wiktionary's entry follows below it |
| | Wiktionary lookups for simplified words | page, "see" pointer, second page | asked with the traditional form directly (电话 asks for 電話) |
| | Words on the chapter's page | 2,531 | 2,491 |
| 6.3 Settings | Per language | a switch | a switch, "12.4 MB, on this device" or "12.4 MB download", and "Remove data" |
| | Remove data for Chinese | | file deleted from the browser's cache, page back to 2,531 words |
| 6.4 Credits | | IPADIC in Settings | Help dialog and README name IPADIC, mecab-ko-dic (Apache 2.0), CC-CEDICT (CC BY-SA 4.0), lindera (MIT) and Wiktionary |
| 6.5 Phone check | | | not done: needs a real phone |
| 6.6 Re-run | Both Japanese editions | | as in sprint 5 |
| | Main bundle | 150 kB | 153 kB; each language's adapter is a 2 to 3 kB file of its own |

The downloaded dictionaries are now kept in the browser's Cache storage (`hilight-word-data`), which is what lets the app say whether a file is on the device, remove it, and start without a network.

The Korean rule, with examples, is in the comment at the top of `src/text/analysers/korean.ts`; the Chinese one in `src/text/analysers/chinese.ts`.

Known limits:

- **Chinese single characters get no pinyin or definition from the downloaded dictionary.** It holds one entry per word, and for characters with several readings it is often the wrong one (了 as liào, 着 as zhuó, 好 as hào). Single characters are 1,498 of the 2,491 words on the test page; they are looked up on Wiktionary as before, which is slow.
- **Chinese names are still split into single characters** (骆闻舟 is 骆, 闻, 舟).
- **The Korean dictionary makes errors the adapter cannot see.** 팔을 ("arm") is read as the verb 팔다; 다시는 is saved as 다시다; 아들이 as 들; 대학생이 as 대학생이 (대학생은 and 대학생을 are right).
- **Korean compounds written as one word are saved whole** (학교생활, 이웃사람), because the dictionary's output does not tell a compound from a name it cut apart. Some of these have no Wiktionary entry.
- **Memory is not freed when an analyser is switched off or its data removed**, until the page is reloaded.
- **Not checked on a phone.** The 37.6 MB Korean dictionary is the one to measure first.
- Download progress on GitHub Pages is still unchecked.

## Plan for sprints 7 and 8

What is open after six sprints, grouped by what it blocks:

- Nothing has been deployed or tried on a phone since the rewrite. Sprints 3 to 6 added a language selector, a new table of contents, a download dialog and Settings rows that have only been seen in a desktop browser.
- Chinese: single characters (about 60 % of the words on a page) have no instant definition, and names are split into characters.
- Korean and Japanese: the dictionaries make errors the adapters cannot see, and a reader has no way to correct a wrong split.

Sprint 7 gets the app released and checked where it is used. Sprint 8 improves accuracy. Points as before (1 = an hour or two, 3 = about a day, 5 = two to three days).

### Sprint 7: release and phone

| Story | Points | Done when |
|---|---|---|
| 7.1 Phone pass in the iOS Simulator (Safari) over everything added in sprints 3 to 6: language selector, table of contents tree and slider, download dialog, Settings rows, definition popup with pinyin, tap and swipe paging | 3 | Each screen checked at phone size in light and dark; defects fixed or listed here. |
| 7.2 Pull request from `rewrite` to `main`, run the Pages workflow, open the deployed app | 2 | The deployed app opens a book; the three dictionary files download from Pages, show progress, and are served from the cache on the second visit. |
| 7.3 Measure on a real phone: time and memory to start the Korean, Japanese and Chinese analysers. Settings shows the last start-up time so the number can be read off the phone. | 2 | Numbers recorded here; a decision on whether Korean stays an optional download or gets a warning on phones. |
| 7.4 Free the memory when an analyser is switched off or its data removed. First measure what is held; if it is the full dictionary, offer "Reload to free memory" after removal. | 2 | After removal and reload, memory is back to the level without an analyser. |
| 7.5 Vocabulary export and import through the buttons, including words converted to dictionary forms | 1 | A round trip in the browser leaves the vocabulary identical. |
| 7.6 Korean compounds: when a word saved whole (학교생활, 이웃사람) has no entry, look up its parts and show them | 2 | 이웃사람 shows 이웃 and 사람. |
| 7.7 Download failure paths on a slow or interrupted connection | 1 | An interrupted download leaves nothing half-stored and can be retried. |

13 points. Story 7.3 needs your phone: I prepare the page and the steps, you read off three numbers.

### Sprint 8: accuracy

| Story | Points | Done when |
|---|---|---|
| 8.1 Chinese single characters: a small table built from CC-CEDICT with every reading of each character, shown as a list (了: le, liǎo, liào with a definition each) | 3 | 了, 着, 好, 给 show all their readings at once with no network request; the table adds under 1 MB. |
| 8.2 Reader corrections: select neighbouring words and "join as one word", or split a word; stored per language and applied after the analyser | 5 | 骆闻舟 joined once is one word everywhere in the book and in the vocabulary; a correction can be undone under Settings. |
| 8.3 Spike: recognise Chinese names automatically (a surname list followed by one or two unattached characters) | 2 (time-boxed) | A written recommendation with the error rate on one chapter of 默读. |
| 8.4 Japanese popup shows the dictionary form's reading (obtained by running the dictionary form through the analyser) | 1 | 言い聞かせた shows いいきかせる next to 言い聞かせる. |
| 8.5 Vertical writing for Japanese books that ask for it: a decision, and a Settings switch if the answer is yes | 2 | Decision recorded; if yes, the Seizansha edition reads top to bottom, right to left. |
| 8.6 Re-run the Japanese, Korean and Chinese books | 1 | Results appended here. |

14 points.

Left out on purpose: the Korean dictionary's own tagging errors (팔을 read as 팔다) need sentence-level disambiguation that this dictionary does not offer, and story 8.2 gives the reader a way around them; bilingual books (one language per book) stay as they are; Arabic lookups (13 of 20) would need an Arabic analyser, which is a sprint of its own.

## Sprint 7 result (2026-11-24)

392 tests pass. Checked in the built-in browser at phone size (375 by 812) on 해리 포터와 마법사의 돌.

| Story | Result |
|---|---|
| 7.1 Phone pass | Done at an emulated phone size, not in the iOS Simulator: this Mac has no full Xcode install. Two defects found and fixed. In focus mode (the default on a phone) the hidden toolbar's buttons were still painted behind the top bar. The Settings dialog was taller than the screen and could not be scrolled, so its title, close button and Save button were out of reach; dialogs now keep their title in view and scroll their body. Table of contents, Help, the download question and the definition popup fit. The app has one colour scheme (dark), so there was no light pass to make. Left open: the vocabulary panel leaves a 30-pixel strip of the book visible beside it. |
| 7.2 Pull request and deploy | Not done: it publishes outside this machine and waits for a yes. |
| 7.3 Start-up time | Settings shows the last start per language: "Last start: 0.5 s (0.0 s to read the file from this device, 0.5 s to start)". On this Mac: Korean 0.5 s, from the browser's cache. The phone numbers are still to be read off a phone (steps below). |
| 7.4 Memory | Measured by starting each analyser in Node: Korean holds about 300 MB, Japanese 115 MB, Chinese 75 MB, and releasing the tokenizer gives none of it back, because a WebAssembly module's memory cannot shrink. Only a reload frees it. Settings now says so after an analyser is switched off or removed ("Not in use. Its memory is freed when the page reloads.") with a Reload button, and both Settings and the download question state each analyser's memory use. The Korean question adds that 300 MB can be too much for an older phone. |
| 7.5 Export and import | Through the buttons at phone size: 40 Korean words in dictionary form exported, vocabulary emptied, file imported, result identical. Import shows no confirmation. |
| 7.6 Korean compounds | A word saved whole whose pieces are all dictionary nouns of two or more syllables carries its parts. When Wiktionary has no entry for the word, the parts are looked up and shown: 황갈색올빼미 shows 올빼미 "owl". Names cut into a one-syllable piece get no parts (해그리드). 덤블도어 does (덤블 "thicket", 도어 "door"), since the dictionary's output for it looks the same as for a real compound. |
| 7.7 Interrupted downloads | A download that ends early, or arrives shorter than the size the server stated, is rejected and nothing is stored; the next attempt starts clean. Covered by tests with a stream that fails after one chunk. |

Also changed: a switch that is on for a language with no book open now reads "Starts when you open a Japanese book" where it said "Not in use".

To measure on a phone (story 7.3): open the deployed app, open a Korean book, answer "Download", wait for the progress in the top bar to finish, open Settings and read the "Last start" line under Korean. Repeat with a Japanese and a Chinese book. Reload and open the Korean book again for the second number (file already on the device).

## Spike 8.3: recognising Chinese names (2026-11-24)

Rule tried: a character from a surname list, followed directly by one or two characters the analyser left single, is a name. Measured on chapter 20 of 默读 (about 4,600 characters), where a hand count gives 11 names with 116 occurrences (骆闻舟 41, 费渡 42, nine others between 1 and 7).

| Variant | Names found | Occurrences found (of 116) | Wrong joins | Precision | Recall |
|---|---|---|---|---|---|
| 1. The plain rule | 8 of 11 | 85 | 74 | 0.53 | 0.73 |
| 2. And the candidate occurs at least twice | 7 | 86 | 8 | 0.91 | 0.74 |
| 3. And the following character is not a function character (的 了 是 在 ...) | 8 | 101 | 2 | 0.98 | 0.87 |
| 4. And one or two following characters is decided by which form is more frequent | 8 | 107 | 3 | 0.97 | 0.92 |
| 5. And a surname may be followed by one two-character dictionary word (何 + 忠义) | 10 | 115 | 3 | 0.97 | 0.99 |

The plain rule fails because it swallows the character after a name (费渡这, 费渡却) and fires on ordinary words that begin with a surname character (那车上, 车开得). The list of function characters in variant 3 was extended after looking at this chapter's errors, so its numbers flatter it.

Over 20 chapters (57,000 characters) variant 5 with a threshold of five occurrences gives 61 candidates, about half of them not people: common words whose first character is also a surname (那辆, 和他, 车里), place names (燕城, 东区), and half-cut names (闻舟). With about 30 ambiguous surname characters removed, 36 candidates remain, about 25 of them people. The main characters come out right and are frequent: 骆闻舟 about 520 times, 费渡 280, 陶然 190.

Recommendation: do not join automatically. A wrong join hides the single characters from the reader, and rare candidates are mostly noise. Offer suggestions the reader confirms, from the whole book: "骆闻舟 appears 520 times and looks like a name. Treat it as one word?", only for candidates above a frequency threshold, with a restricted surname list. The confirmed name is then stored as a join correction (story 8.2). Planned as a story for sprint 9.

## Sprint 8 result (2026-11-24)

441 tests pass. Checked in the browser on 默读 (chapter 20), the Seizansha Japanese edition and 해리 포터와 마법사의 돌.

| Story | Check | Before | After |
|---|---|---|---|
| 8.1 Chinese single characters | 了 | no entry until Wiktionary answers | "le (completed action marker)" and "liǎo to finish", shown at once |
| | 好, 给, 着, 行 | | every reading listed, the common one first: hǎo then hào; gěi then jǐ; zhe, zhuó, zháo, zhāo; xíng, háng, héng |
| | Single characters on the test page with an instant entry | 0 of 1,762 | 1,761 |
| | Size | | 14,390 characters, a separate file of 657 kB (261 kB compressed) that loads only with the Chinese analyser |
| 8.2 Reader corrections | 骆, 闻, 舟 | three words | "Fix this word" in the popup, "Join with next" twice: 骆闻舟 is one word in all 41 places in the chapter, in the vocabulary, and after a reload |
| | A wrong dictionary form (팔을 saved as 팔다) | no way to change it | "Dictionary form" field in the same place |
| | A word cut too long | | "Split": tap between the characters |
| | Undo | | from the toast, from the popup of the corrected word, and under Settings, "Word corrections" |
| 8.3 Names automatically | | | investigated, see the spike above: suggestions yes, automatic joining no |
| 8.4 Japanese dictionary form | 会って | 会って · あって → 会う | 会って · あって → 会う · あう |
| 8.5 Vertical text | Both Japanese editions | always horizontal | Settings, Reading, "Show books set top to bottom that way" (off by default). On: lines run top to bottom and right to left, the chapter starts at the right edge, paging and the saved position follow, furigana sits right of its column |
| 8.6 Re-run | Main bundle | 153 kB | 169 kB (corrections, vertical text) |

How readings are ordered (the dictionary has no frequencies): a neutral-tone reading first (le, zhe, de), then by how many dictionary words use the character with that reading; readings that are only a surname or a variant last. Seven characters where this gave the wrong order (都, 还, 将, 应 and others) are fixed by hand in `scripts/build-hanzi-table.mjs`. Probably still wrong for some characters: 着 lists zhuó before zháo, 干 leads with "to have to do with" where "dry" is commoner.

Known limits:

- Joining a three-character name takes two rounds (join, open the popup again, join). Name suggestions (spike 8.3) would replace this for the common case.
- A dictionary form set equal to the printed word removes the correction, so for Korean the printed form itself cannot be chosen as the key when the analyser gives another.
- Vertical text was checked on one book in a desktop browser. Not checked: a phone, pictures, review mode.
- The download question and Settings state memory figures measured in Node, not in a phone browser.

## Test round after sprint 8 (2026-11-24)

Two kinds of test. A functional pass ran the same script over 21 books: open, detect the language, show the longest early section, look up 12 words spread over that section, tap a word three times. A first-time-user walkthrough had a tester with no knowledge of the code use the interface in three sessions (Spanish on a narrow desktop window, Japanese at phone size, Chinese and Arabic), with tasks such as "find chapter 1", "mark the words you know", "make 骆闻舟 one word".

### Functional pass

| Language | Book | Words found | Misses |
|---|---|---|---|
| English, Spanish, French | Moby-Dick, Harry Potter, Les Misérables | 12 of 12 each | |
| German | Der Sinn des Denkens | 11 | Modalkategorie |
| Norwegian | Fourth Wing | 6 | definite and plural forms (tuppene), compounds (krigsakademiet, førsteåring, ormesjeler), a name |
| Arabic | Harry Potter | 10 | وبداخله, مازلت |
| Korean | 고양이 손님 | 9 | 멋스럽다, 목덜미, and 출창出窓 (the Chinese characters printed after the word are saved as part of it) |
| Russian, Hindi | short test texts | 11 each | one inflected form each (маленьком, किनारे) |
| Turkish | short test text | 9 | suffixed forms (nehrin, kıyısındaki, yaşıyordu) |
| Thai, Vietnamese, Polish, Finnish, Swedish, Dutch, Italian, Portuguese, Danish | short test texts | 12 each | |

Every book opened in under 0.3 s and showed a section in under 0.6 s, the largest being 29,544 words. Tapping a word cycled its status in every book. Arabic paragraphs run right to left. The short test texts are a few sentences I wrote per language, so they show that splitting and lookups work, not how well they work on a real book.

### Walkthrough

| # | Finding | Severity |
|---|---|---|
| 1 | Japanese (Futabasha): the contents entry 第1章 leads to a page with only the chapter title; the story text sits in four large sections at the end of the book | blocker |
| 2 | Arabic verbs: the popup fills with inflection details, grows past the bottom of the screen and cannot be scrolled, so the meaning is never seen | blocker |
| 3 | "Mark all as known" also turns words set to "learning" into "known" | major |
| 4 | The Undo message is gone after a few seconds, and a click where it was changes the word underneath | major |
| 5 | In the vocabulary list a click on a word changes its status; only the small arrow opens it | major |
| 6 | On a narrow screen a book opens with the menus hidden and a button "Back" that shows them; "Back" reads as "leave the book" | major |
| 7 | The vocabulary list shows printed forms (esperaría, esperar, espero as three entries) and lower-cased names | major |
| 8 | Review mode shows no instructions at phone size | major |
| 9 | Help has no list of keyboard shortcuts and does not explain the ✓ and ▶ buttons | minor |
| 10 | Joining 骆闻舟 takes two rounds, and the result of the first (骆闻) looks wrong | minor |
| 11 | The popup jumps when the definition arrives; a part of speech sometimes reads "Definitions" | minor |
| 12 | Counts in the bottom bar lag one action behind; "unique" ignores the filter | minor |
| 13 | Arabic: the arrows on "Previous chapter" and "Next chapter" point the wrong way; Settings previews the font with an English sentence | cosmetic |

Worked without trouble: the first screen, Spanish contents and lookups by dictionary form, Japanese dictionary forms and readings, the download question, vertical text, font size, restoring the book and position after a reload, instant Chinese entries, Arabic right-to-left text.

## Plan for sprints 9 and 10

Sprint 9 fixes what stopped or misled the tester. Sprint 10 goes back to languages.

### Sprint 9: what the walkthrough found

| Story | Points | Done when |
|---|---|---|
| 9.1 Popup: a maximum height with scrolling; for an inflected form the dictionary form's meaning first and the inflection details after; no jump when the definition arrives | 3 | يفخر shows a meaning without scrolling; the popup never leaves the screen. |
| 9.2 Contents entries that lead to a title-only page (Futabasha) | 2 | 第1章 opens where the chapter's text starts. |
| 9.3 "Mark all as known" leaves "learning" words alone; Undo stays until dismissed or the next action | 2 | The walkthrough's steps no longer lose a learning word. |
| 9.4 Vocabulary list: a click on a word opens it; the status button changes the status. Counts are right under filters and after each action | 2 | |
| 9.5 The focus bar's button is named for what it does | 1 | |
| 9.6 Help lists the shortcuts and explains ✓ and ▶; review mode has on-screen buttons at phone size | 3 | A phone user can grade words in review without a keyboard. |
| 9.7 Small: import confirms; the vocabulary panel covers the phone screen; chapter arrows follow the reading direction; the font preview uses the book's language | 2 | |

15 points.

### Sprint 10: languages

| Story | Points | Done when |
|---|---|---|
| 10.1 Name suggestions for Chinese, as recommended by spike 8.3: candidates from the whole book above a frequency threshold, each confirmed by the reader and stored as a join | 3 | 骆闻舟, 费渡 and 陶然 are offered for 默读; 那辆 and 和他 are not. |
| 10.2 Joining offers the longer results at once ("骆闻", "骆闻舟") | 1 | 骆闻舟 in one step. |
| 10.3 Norwegian, Danish and Swedish: look up the word without its definite or plural ending when the printed form has no entry | 2 | Norwegian sample goes from 6 of 12 to at least 9. |
| 10.4 Korean: Chinese characters printed after a word are not part of the word | 1 | 출창出窓 is saved as 출창. |
| 10.5 Vertical text at phone size and in review mode | 1 | Checked; defects fixed. |
| 10.6 Run both tests again | 2 | Results appended here. |

10 points.

Left out: finding 7 (the vocabulary list for languages without an analyser groups forms only after it has asked Wiktionary for each word's dictionary form, and names would need a fourth word status); Turkish, Russian and Hindi inflected forms, which need analysers of their own.

## Sprint 9 result (2026-11-25)

Checked at phone size (375 by 812) in the built-in browser.

| Story | Before | After |
|---|---|---|
| 9.1 Popup | يعمل: inflection details ran past the bottom of the screen, no meaning visible | The dictionary form's meanings first ("to work, to perform", "to do"), then at most two short "inflection of ..." lines and a "1 more form" button. The popup has a maximum height and scrolls inside; it is placed once, below or above the word, and no longer jumps when the answer arrives. "Definitions" is no longer shown as a part of speech. Entries cached in the old shape are fetched again. |
| | Cause of the missing meaning | Wiktionary names the dictionary form with vowel marks (فَخَرَ); its page is فخر. The page title is now used. |
| 9.2 Contents | Futabasha: 第１章 opened a title-only page | Opens the start of the chapter's text. Rule: an entry that points at a title-only page (under 100 characters, no picture), followed by an entry pointing into a later file, leads to the top of that file. Of 26 test books only this one entry changed. The contents panel marks the chosen entry when several share a file, and names the entry under the slider. |
| 9.3 Mark all as known | Learning words became known | Only unknown words change: "Marked 1,336 words as known, 3 learning words kept". Undo stays until it is used, dismissed or replaced. |
| 9.4 Vocabulary list | A click on a word changed its status | A click opens the word; the status badge changes the status. The top figure reads "8210 unique in book". The bottom bar counts every occurrence in the chapter, the list counts different words; their tooltips say so. |
| 9.5 Focus bar | "← Back" | "☰ Menu", and a "Contents" button |
| 9.6 Help and review | No shortcut list; review unusable without a keyboard | Help lists every toolbar button, explains review, and lists the shortcuts from the same table the app uses. Review has buttons: Unknown, Learning, Known, Prev, Next, Definition, Exit. They were hidden by the rule that hides the bottom bar in focus mode; fixed. |
| 9.7 Small | | Import says "Imported 40 words". The vocabulary panel covers the phone screen. Chapter arrows follow the reading direction. The font preview is in the book's language. |

## Sprint 10 result (2026-11-25)

566 tests pass. Main bundle 186 kB (69 kB compressed); the surname list for name suggestions is in it and could be loaded on demand.

| Story | Result |
|---|---|
| 10.1 Name suggestions | Settings, "Word corrections", "Find names in this book" (Chinese, analyser on). 默读, 808,000 characters: 3.6 s in the browser, 101 candidates. The first 40 are all personal names (骆闻舟 4,031 times, 费渡 3,646, 陶然 1,199, 肖海洋 717, 郎乔 633 ...). About 20 non-names remain, all under 15 occurrences (任何人, 石子, 白猫). 那辆, 和他, 车里 are not offered. Each row has "One word" and "Not a name"; a confirmed name is a stored join and is not offered again. The surname exclusions and filters were tuned on chapters 1 to 30 and then adjusted on the whole book, so these numbers are not an independent test; another novel will show how well they carry over. |
| 10.2 Joining | "Join with next two" makes 骆闻舟 in one step. |
| 10.3 Scandinavian endings | Norwegian, Danish and Swedish words are looked up without their definite or plural ending when the printed form has no entry (57 of 60 test words reach their base form; bøkene → bok and other vowel changes do not). On Fourth Wing a 30-word sample finds 25. Of the six words missed in the first pass only tuppene is now found: krigsakademiet, ormesjeler and førsteåring are compounds Wiktionary does not have, so the target of 9 of 12 was not met (7 of 12). |
| 10.4 Korean with Chinese characters | 출창出窓을 → 출창, 결정決定했다 → 결정하다; a word written only in Chinese characters is unchanged. |
| 10.5 Vertical text | At phone size and in review. Two defects fixed: starting review scrolled thousands of pixels away from the word in focus (the review buttons shrink the reading area, the columns reflow, and the browser keeps the distance from the left edge while the text is measured from the right), and switching vertical text on lost the reader's place (the first word on screen is now kept in view). |
| 10.6 Second walkthrough | Below. |

### Second walkthrough (a new tester, phone size, six languages)

Confirmed fixed: reaching chapter 1 and 第１章 in two taps; "Mark known" keeps learning words and Undo still works after eight seconds; the vocabulary detail; joining 骆闻舟 by hand; the complete shortcut list in Help.

Fixed after this walkthrough: review started at the first word of the file, not at the chapter on screen (Futabasha keeps five chapters in one file); vertical text lost the place.

Open:

| Finding | Severity | Note |
|---|---|---|
| A long-press on some words showed nothing at all (يفخر, يعمل, 자랑스러워, trasker, two tries each) | reported as blocker | Not reproduced: the same words at the same screen size open "Looking up..." and then a result here. Possible causes not yet excluded: the press landing between words, or the popup closing on the tester's next action. Needs a check on a real phone. |
| The toolbar after "Menu" is icons only (✓ ▶ 📚 ⋯); ▶ reads as "play" | major | Labels fit only on a wide screen. |
| Norwegian compounds (innskrivingsdagen, lerretsryggsekken) | major | Needs compound splitting, as done for Korean. |
| "Mark known" and review work on a file, which in some books is several chapters | major | Review now starts at the right place; "Mark known" still covers the whole file. |
| Unknown and learning look alike at phone size | minor | |
| Grading in review does not move to the next word | minor | Space repeats the grade and moves on, but only on a keyboard. |
| The undo message is narrow and covers text; it stays over Settings | minor | A result of making it stay. |
| The status filter of the vocabulary list carries over to the next book | minor | |
| A word changed in a filtered list vanishes without a message | minor | |
| Name suggestions are at the bottom of Settings, one tap per name | minor | |
| A tap near the screen edge in an Arabic book turned the page when aimed at a word | minor | |
| Arabic contents are left-aligned; an English chapter subtitle in a Japanese book is highlighted | cosmetic | |

Also open from earlier sprints: the pull request and deploy (7.2), start-up time on a real phone (7.3), and Turkish, Russian and Hindi inflected forms.

## Code review after sprint 10 (2026-11-25)

Two reviewers who had not seen the work read the changes of sprints 7 to 10, one the text, dictionary and epub code, the other the reader and interface. Each was asked for defects tied to a concrete input, and to say whether they ran it.

| # | Defect | Confirmed |
|---|---|---|
| 1 | An Undo restores a snapshot of all words (or all corrections) from when it was offered. Since Undo no longer expires, pressing it later also reverts what the reader did in between: mark a chapter known, grade a few of its words, press Undo, and the grades are gone. | by a test |
| 2 | Corrections made in one tab are overwritten by the next correction made in another tab. | by reading |
| 3 | The popup cannot be used by keyboard: focus does not move into it, and any key press outside it closes it, so Tab never reaches "Fix this word". | by reading |
| 4 | Switching the vertical-text setting scrolls a horizontal book. | by reading |
| 5 | Review can start at a word that is not on screen in sections with columns, floats or two-column tables. | by reading |
| 6 | The popup is not placed again when the phone keyboard opens or the phone is rotated. | by reading |
| 7 | Scandinavian endings: the bare stem is tried before stem + e, so a verb form finds a different noun (snakker → snakk "talk" before snakke "to talk"; Swedish målar → mål "goal"). One test row has a wrong base form (piger → pig; it is pige). | by running the forms |
| 8 | The vocabulary list and the popup compute the dictionary form of the same page differently (فَخَرَ with vowel marks in one, فخر in the other; Russian сло́во and слово). | by running both |
| 9 | Name suggestions can offer a name plus the verb after it (王五笑) when a name is followed by several different common characters. | by running it |
| 10 | The title-page rule would move a "Part One" entry onto chapter 1 in a book where the chapter's id is on its heading at the top of the file. | by reading |
| 11 | An analyser switched off after its download but before it has started keeps its memory, and Settings does not say so. | by reading |
| 12 | 头 lists the noun suffix "tou" before "tóu, head". | by reading the table |

Also noted: the pinyin and gloss functions are copied into the table's build script; definitions cached under the old key stay in the browser's database for good; each long-press walks the whole section's text to find the word's neighbours.

## Plan for sprints 11 and 12

Sprint 11 fixes the review's defects. Sprint 12 takes the open items from the second walkthrough.

### Sprint 11: defects from the code review

| Story | Points |
|---|---|
| 11.1 Undo reverts only what its action changed and what has not been changed since; the message goes away when the book or language changes. Corrections are merged with what other tabs stored (defects 1, 2) | 3 |
| 11.2 Popup: focus moves in when opened by keyboard, Tab works, focus returns to the word on closing; placed again when the visible area changes (3, 6) | 2 |
| 11.3 Reader: the vertical switch leaves horizontal books alone; the first visible word is checked to be on screen (4, 5) | 1 |
| 11.4 Scandinavian order and tests; one dictionary-form function for list and popup (7, 8) | 2 |
| 11.5 Names: only the commonest third character competes. Title-page rule checks for text before the next entry. Analyser memory note after a cancelled start. 头 and similar (9 to 12) | 2 |
| 11.6 Clean-up: the build script uses the adapter's pinyin and gloss functions; old cached definitions are deleted; a long-press looks only at the word's own block | 2 |

12 points.

### Sprint 12: open items from the second walkthrough

| Story | Points |
|---|---|
| 12.1 The toolbar's buttons are named at phone size | 2 |
| 12.2 In a file that holds several chapters, "Mark known" and review cover the chapter on screen | 3 |
| 12.3 Compounds in Norwegian, Danish, Swedish and German: when a word has no entry, look for two dictionary words it is made of and show them, as for Korean | 3 |
| 12.4 Unknown and learning are easy to tell apart on a phone; the pressed word is marked while its definition loads; grading with the review buttons moves to the next word | 2 |
| 12.5 The vocabulary list's filter starts fresh per book; a word that leaves a filtered list says where it went. Taps at the screen edge inside a line of text do not turn the page. Arabic contents align right | 2 |
| 12.6 Checks at phone size on six languages; results here | 1 |

13 points.

Still not planned: the long-press that showed nothing for the second tester (not reproduced in four attempts; story 12.4's pressed-word mark will at least show whether the press was registered), Turkish, Russian and Hindi inflected forms, the pull request and deploy, and timing on a real phone.

## Sprint 11 result (2026-11-25)

All twelve defects from the code review are fixed, each with a test that fails without the fix where a test is possible.

| Story | Result |
|---|---|
| 11.1 Undo | An Undo now skips every word the reader changed after the action, and puts back or removes only the one correction its action touched. The review's two sequences are tests. The Undo message goes away when the book is closed, another is opened, or the language changes. A correction stored by another tab is merged before this tab writes, and this tab follows the other tab's changes. The same read-then-write gap is closed for analyser timings and the list of converted languages. |
| 11.2 Popup | Opened by keyboard, the popup takes focus and is announced as "Definition of X, dialog"; Tab goes round its controls and Escape returns focus to where it was. Opened by pointer, Tab moves into it. It is placed again when the phone keyboard opens or the phone is turned. Before this, pressing Shift alone closed the popup. |
| 11.3 Reader | The vertical-text switch leaves a horizontal book where it is. The first visible word is checked to be on screen (sections with columns or floats). |
| 11.4 Dictionary | Verb endings try stem + e (Swedish stem + a) before the bare stem: snakker → snakke, målar → måla. The test now checks the order, with about 80 added verb rows, and the wrong row piger → pig is corrected. Known costs: huset tries huse first, biler tries bile first. The vocabulary list and the popup read the dictionary form through one function. |
| 11.5 | Name suggestions: 王五 followed by 笑, 看, 道 gives 王五 only; 周怀瑾 and 周怀信 both still come out, because 周怀 hardly ever stands without a third character. A "Part One" entry is not moved onto a chapter whose id sits at the top of its file. An analyser switched off while starting shows the memory note. 头 lists tóu "head" first, 子 zǐ first; particles (了, 着, 的, 吗) keep the neutral reading first. Eleven rows of the table changed. |
| 11.6 Clean-up | The table's build script imports the pinyin and gloss functions the app uses (`node --experimental-strip-types scripts/build-hanzi-table.mjs cedict.txt`). Definitions cached under the old key are deleted once per device. A long-press reads only the word's own paragraph. |

## Sprint 12 result (2026-11-25)

644 tests pass. Checked at phone size on the Futabasha Japanese edition and Fourth Wing in Norwegian.

| Story | Result |
|---|---|
| 12.1 Toolbar | At phone size each button shows its name under its icon: Contents, Mark known, Review, Vocab, More. Fits at 320 px. The book's title is no longer shown anywhere at that size. |
| 12.2 Chapters in one file | A file that several contents entries point into is divided at those entries. The counts in the bottom bar, "Mark known" and review follow the chapter on screen. Futabasha: the counts change from 5,337 unknown in 第１章 to 3,774 in 第二章 on scrolling; ✓ in chapter 2 says "Marked 1,076 words in 第二章 消えたガラス as known, 1 learning word kept"; Undo restores them. Review walks from one chapter into the next. Because a status belongs to a word, the same words also change where they occur in other chapters. |
| 12.3 Compounds | When a Norwegian, Danish, Swedish or German word has no entry, it is split at up to twelve places (with a linking s or e) and the first split whose two parts both have entries is shown: krigsakademiet → krig "war" + akademi "an academy"; lerretsryggsekken → lerret "canvas" + ryggsekk "a backpack"; ormesjeler → orm + sjel; førsteåring → første + åring. About 4 s each, two lookups at a time, since most of them are misses and Wiktionary refuses bursts (it answered "too many requests" to a test run that sent five at a time). innskrivingsdagen is still not found (Wiktionary has no innskriving). A refused request now offers "Try again" where it said "No definition found". |
| 12.4 | Unknown words have a tint and a solid line, learning words a dotted line and no tint, known words no mark. The word whose definition is open gets a dashed outline at once. A grade given with the review buttons moves to the next word; keys 1, 2, 3 grade without moving, as before. |
| 12.5 | The vocabulary list's status filter starts at All for each book and language. A word whose status changes in a filtered list stays visible with its new status until the list is next rebuilt. A tap in the outer 15 % of the screen turns the page only when it is not within a character's width of a line of text. Contents entries of right-to-left books align right. |

Not checked on a device: the popup above the phone keyboard, the page-turn taps in a book whose text runs edge to edge, the dotted and solid lines on a small real screen, and whether Wiktionary also refuses compound lookups from a phone's browser.

Open after twelve sprints: the pull request and deploy; start-up time on a real phone; the long-press that showed nothing for one tester (not reproduced; the dashed outline now shows whether a press was registered); Turkish, Russian and Hindi inflected forms; name suggestions tested on one novel only; in vertical text, a word-level status change repaints the whole file.

## Plan for sprints 13 and 14

Sprint 13 widens what a tap can find and deals with names in every language. Sprint 14 makes the app usable without a network and gets it ready to release. Deploying itself stays out until it is asked for.

### Sprint 13: inflected forms, names, backup

| Story | Points | Done when |
|---|---|---|
| 13.1 Inflected forms in languages without rules of their own (Russian, Turkish, Hindi, Finnish, Polish ...): when a word has no entry, ask Wiktionary's search, which indexes the inflection tables on each dictionary-form page, and show the dictionary form it finds. Measured first on 20 words per language; built only if the search is right far more often than wrong. | 3 | маленьком shows маленький; a number per language for found, wrong and missed. |
| 13.2 Names in any language: "This is a name" under "Fix this word". A name is not highlighted, not counted as unknown, and listed apart in the vocabulary panel. Confirmed name suggestions count as names too. | 3 | Albus and ダンブルドア can be set aside in one step and stay out of the word counts. |
| 13.3 Backup: one file with the saved words of every language, corrections, names and settings; import restores it | 2 | A round trip on a fresh browser profile gives the same state. |
| 13.4 Small: the Undo message at phone width; the book's title reachable on a phone | 1 | |

9 points.

### Sprint 14: offline and release readiness

| Story | Points | Done when |
|---|---|---|
| 14.1 The app opens without a network: its files are kept by a service worker, next to the dictionaries and definitions already stored. It can be added to a phone's home screen. | 3 | With the network off, a reload shows the last book and stored definitions. |
| 14.2 Start-up size: name suggestions, corrections settings and help load when first used | 1 | Main bundle under 175 kB. |
| 14.3 Accessibility pass over every screen: names, focus order, contrast, reduced motion | 2 | Defects fixed or listed. |
| 14.4 README and Help describe everything added since sprint 7 | 1 | |
| 14.5 A third walkthrough at phone size and a code review of sprints 11 to 14; blockers and confirmed defects fixed | 3 | Results appended here. |

10 points.

## Sprint 13 result (2026-11-25)

| Story | Result |
|---|---|
| 13.1 Search for inflected forms | Measured before building, on 20 forms per language that the app's lookup misses. Wiktionary's search, restricted to the language's dictionary-form pages, with the first result that shares the word's first two letters and lists the form in a table: |
| | Russian 19 right, 0 wrong, 1 nothing. Hindi 18, 0, 2. Finnish 19, 1, 0. Turkish 12, 1, 7. |
| | German 4, 0, 16. Norwegian 0 of 17. Arabic 0 of 20. Polish has a page for nearly every form (4 misses among 68 candidates). |
| | Built for Russian, Hindi, Finnish and Turkish. маленьком shows маленький with the line "Dictionary form found by search". One to three requests per missed word; the answer is cached. The two "wrong" results are real forms of the page found (Turkish konuşmadan as a case of the noun konuşma, not of the verb). The 20 forms per language were chosen by the helper that built it, so a real book may score lower; Turkish is at the edge of what is worth having. |
| | Taking the search's first result without the two checks was right only half the time: pages that quote the form in an example rank first. |
| 13.2 Names | "This is a name" under "Fix this word", in every language. A name has no highlight (a faint dotted line), a tap does nothing, a long-press still opens the popup with "Undo: Dursley is a name". Names are left out of the counts, "Mark known", review and the vocabulary list, which shows "3 names set aside". Checked on the Spanish Harry Potter: setting Dursley aside took its 53 occurrences out of the chapter's unknown count (4,749 to 4,696). In Korean the dictionary form is stored, so 해리는 also covers 해리가. A confirmed Chinese name suggestion is stored as one word and as a name. |
| 13.3 Backup | "Back up" saves one file: the saved words of every language, corrections and names, the language chosen per book, analyser switches, dictionary choices, font size, vertical text. Left out as belonging to the device: cached definitions, the stored book, analyser timings, the reference pane's width. "Import" restores it (words are merged, settings replaced) and still reads the old single-language files. A wrong file is refused with "That file is not a hilight backup or word list." |
| 13.4 Small | The Undo message at phone width: full width, two lines at most, Undo and close at the right, above the bottom bar and the review buttons. The book's title and author are at the top of the Contents panel. |

## Sprint 14 result (2026-11-25)

721 tests pass.

| Story | Result |
|---|---|
| 14.1 Offline | A service worker written for this app stores the app's 16 files (997 kB, 369 kB compressed) at the first visit and answers them from the device afterwards. The analysers' large files stay in their own store. Checked in headless Chrome: with the server stopped, a reload shows the app and the last book; a new build installs in the background and takes over the next time the app is opened after all its tabs were closed (a plain reload keeps the old version, so that a page never mixes two versions). A manifest and icons (drawn for this) let the app be added to a phone's home screen. Not checked: starting a downloaded analyser with no network end to end, and installing on a real phone. The app's built-in browser pane refuses service workers, so this cannot be seen there. |
| 14.2 Start-up size | Files loaded at start: 205 kB before, 172 kB now (63 kB compressed). Settings, Help, the two panels and the download question load when first used, and are fetched in the background once the book is shown. |
| 14.3 Accessibility | Fixed: Tab, Enter and Space were taken by the shortcut handler everywhere, so the toolbar could not be reached or operated by keyboard; dialogs did not keep focus or give it back; the closed vocabulary panel and the collapsed bars were still in the Tab order; buttons read out as "question mark", "floppy disk Back up"; the book's text had no language, so a screen reader read it in an English voice; several colours failed contrast (muted text 3.5:1, now 5.4:1; white on the primary button 4.0:1, now 5.4:1; field edges 1.3:1, now 3.8:1); no reduced-motion handling. Left open: review does not announce the word in focus to a screen reader; the popup's close button is 28 px. None of it was heard with a real screen reader. |
| 14.4 README and Help | Both describe what was added since sprint 7. |

## Story 14.5: third walkthrough and second code review (2026-11-25)

763 tests pass after the fixes below.

### The long-press that "showed nothing"

Three testers had reported it. This tester was asked to inspect the page the moment it happened. The press had landed in the gap between two words: with justified text that gap is about 8 pixels wide, the two words' highlight boxes nearly touch, and the element under the pointer was the paragraph, not a word. The app gave no feedback. A long-press or right-click within 12 pixels of a word now counts as on that word; a tap still needs a direct hit, since a tap changes a word's status. Checked on the Korean book: a right-click in a 6-pixel gap opens 드릴을 → 드릴 "drill".

### Walkthrough findings and what was done

| Finding | Severity | Now |
|---|---|---|
| On a phone, Review, Mark known and the counts appear only after tapping "Menu" | major | A book opens with the toolbar and the count bar showing; focus mode is a choice under More |
| The position reads "22 / 25 · 84%" in chapter 1 (20 files of front matter) | major | The bottom bar shows the chapter's name and the percentage: "1장 살아남은 아이 · 23%". The percentage still counts files, not text. |
| Keyboard: Tab is swallowed on a page with nothing to review; Shift+Tab jumps to the "Next chapter" button at the chapter's end | major | Tab passes through when review does not start; the chapter buttons are out of the Tab order |
| Review moves silently into the next chapter | major | A notice: "Now in 第二章 消えたガラス" |
| "Find names in this book" is only under Settings | major | Also a button in the vocabulary panel for Chinese books, and a line in Help |
| Undo messages never go away and cover controls | minor | 20 seconds, paused while the pointer or focus is on them |
| After "Name" in the suggestion list the next row's button lands under the finger | minor | Buttons pause for 0.4 s after an answer; a confirmed name is one row, "骆闻舟 is a name (one word)" |
| The vertical-text checkbox is 13 px | minor | The whole row is the target, 44 px high on a phone |
| Re-opening a book starts at its cover | minor | The place is kept per book (up to 200) |
| Left as they are: "This is a name" sits behind "Fix this word"; learning and name marks are both dotted lines in different colours; keys 1 2 3 grade without moving while the buttons move on; Japanese particles such as は are offered in review; wrong or missing dictionary forms for some words (見なおした → 見る, remmene → rem + mene, 해리 "nautical mile") | minor | |

### Code review of sprints 11 to 14

| Defect | Confirmed | Fix |
|---|---|---|
| After a button was clicked with the mouse, Space, Tab and Enter pressed that button again and no longer paged, started review or repeated a grade (a side effect of the accessibility pass) | by a test | These keys go to a control only when it was focused by keyboard |
| A dialog or panel whose code fails to load (offline, before the background fetch) leaves its state set: nothing on screen and keys swallowed | by a test | The state is reset and the next request loads again |
| With no word on screen (a full-page picture) "Mark known" fell back to the file's first chapter | by a test | The chapter last shown is kept |
| Restoring a backup replaced all of the device's corrections, even with an empty set, and the notice did not say so | by a test | Corrections and per-book languages are merged |
| The notice counted malformed corrections that were then dropped | by a test | It counts what is kept |
| A backup with the language "constructor" restored and then broke Settings; any unknown code became the current language | by a test | Languages are checked against the app's list; per-language records no longer resolve inherited keys |
| Restoring someone else's file silently set custom dictionary addresses, sending every later lookup to their server | by reading | Addresses in a file are not applied; the notice says so |
| A reader could stay on an old version of the offline app for good (a reload keeps the old worker; a suspended phone app never closes) | by reading | "A new version of hilight is ready." with "Reload to update" |
| The search looked at one candidate page only and remembered the miss | by reading | Up to two candidates |
| Lookups were never cancelled: a compound's twelve part lookups kept running after the reader tapped another word | by reading | Opening another word or closing the popup cancels them; a cancelled lookup is not remembered as a miss |
| Two quick taps on a grade button at a section's last word graded it twice | by reading | Taps are ignored while a grade is saving or a section loads |
| The one-time cleanup of old definitions delayed the first popup | by reading | It runs when the browser is idle |

Open after fourteen sprints:

- Not deployed; no pull request. Start-up time and memory on a real phone, installing to the home screen, and the popup above the phone keyboard are unchecked.
- Nothing was heard with a real screen reader. Review does not announce the word in focus.
- The percentage through a book counts files, not text.
- Removing a combined "name (one word)" row makes two changes; Undo brings back only the join.
- The per-book reading positions and the reference pane's width are not in the backup file.
- Name suggestions and the search's numbers each rest on one book or on 20 hand-picked forms per language.
- Norwegian, German and Arabic inflected forms without an entry and without a matching ending rule stay unfound.

## Plan for sprints 15 and 16

Sprint 15 takes the reading-quality items left open by the third walkthrough. Sprint 16 is about confidence: tests that run the app in a real browser, a size and speed check on a large book, and what happens when storage fails.

### Sprint 15: reading quality

| Story | Points | Done when |
|---|---|---|
| 15.1 The percentage through a book counts text, not files | 2 | Chapter 1 of the Futabasha edition reads near 0 %, not 84 %. |
| 15.2 Japanese particles and auxiliaries (は, が, を, です, ます) are not vocabulary: not counted, not reviewed, still looked up on a long-press | 2 | は is no longer offered in review; the unknown count of a chapter drops accordingly. |
| 15.3 Japanese compound verbs keep their second half: 見なおした is looked up as 見直す, not 見る | 2 | Checked on ten compound verbs from the book. |
| 15.4 Norwegian doubled consonants (remmene → rem), and compound splits that are not real (rem + mene) | 1 | remmene shows rem "strap". |
| 15.5 "This is a name" is offered in the popup itself; name and learning marks are easy to tell apart | 1 | |
| 15.6 Screen readers: review announces the word in focus; the vocabulary list is a list; the popup's close button is large enough | 2 | |
| 15.7 Removing a "name (one word)" row is one change with one Undo; the backup also holds the reading places | 1 | |

11 points.

### Sprint 16: confidence

| Story | Points | Done when |
|---|---|---|
| 16.1 Tests that drive the built app in headless Chrome, without new dependencies: open a book, tap, long-press (also in a gap), mark known, review, vertical text, names, backup round trip, offline reload | 5 | `npm run e2e` passes locally; what it covers is listed. |
| 16.2 A large book in those tests: time to show a 30,000-word section, time for a long-press, memory | 2 | Numbers recorded; anything over a second looked into. |
| 16.3 Storage failures: the browser refuses IndexedDB or localStorage (private windows), storage is full, a stored book is damaged | 2 | The app says what happened and keeps working for the session. |
| 16.4 A code review of sprints 15 and 16, and fixes | 2 | |

11 points.

## Sprint 15 result (2026-11-25)

| Story | Before | After |
|---|---|---|
| 15.1 Percentage | Counted files: 84 % in chapter 1 of the Futabasha edition | Counts text: under 1 % there. The lengths are measured once per book in the background and kept; until then only the chapter's name is shown, so the number does not jump. |
| 15.2 Japanese grammar words | は (1,086 times in the first large file), が, を, です, だ were unknown vocabulary and came up in review | Particles, stand-alone auxiliaries and the nouns の and ん are not vocabulary: no highlight, no tap, not counted, not reviewed; a long-press still opens their entry. Chapter 1: 5,355 counted word occurrences become 3,269. Conjunctions, pronouns, こと, もの stay vocabulary. |
| 15.3 Compound verbs | 見なおした → 見る; 振りかえった was two words | 見なおす, 歩きまわる, 走りだす, 振りかえる, 切りぬける, 泣き出す, 眠り続ける. A verb in its continuative form joins the next verb when the dictionary marks that verb as a second half or it is written in kana. |
| | The first version of the rule also joined on a dropped particle: 休み取った became a verb 休み取る that does not exist (found by the code review) | Not joined when the second verb starts with a kanji and stands on its own. Cost: 跳び上がる and 押し殺す, two of eleven compounds checked in the book, come out as two real words each. Still wrong: 笑いこらえた joins. |
| 15.4 Norwegian | remmene shown as "rem + mene (to mean)" | rem "strap": a doubled m before an ending is undone first (no Norwegian word ends in mm). A split between two identical consonants is refused when what follows is an inflectional ending (kat-t-en), and allowed otherwise (Fahr-rad, sommer-regn; the first guard blocked these too, found by the code review). |
| 15.5 Names and marks | "This is a name" behind "Fix this word"; learning and name both dotted | A "This is a name" button under "No definition found", a small "Name" button beside "Fix this word" otherwise. Learning: dashed line. Name: no line, dimmer text. |
| 15.6 Screen readers | | Review says the word in focus and its status ("casa, learning"); the vocabulary list is a list; the popup's close button is 44 px on touch screens; downloads and the name scan announce start and finish only. Not heard with a real screen reader. |
| 15.7 | | Removing a "name (one word)" row is one change with one Undo. The backup holds the reading places. |

## Sprint 16 result (2026-11-25)

870 unit tests and 19 browser tests pass.

### 16.1 Browser tests

`npm run e2e` builds the app, serves it, starts the installed Chrome headless and drives it over the DevTools protocol with real touch and mouse events, using only Node's built-in modules. Books are generated for the run (Spanish with two chapters in one file, Arabic, vertical Japanese with ruby, one section of 30,008 words); Wiktionary is answered from canned data and any other outside request fails the test. A run takes about 28 seconds and gave the same result three times in a row.

Covered: opening a book through the file input; a tap cycling a word and the counts; a long-press opening the popup inside the screen with the word outlined; a long-press in a gap; "Mark known" on the chapter on screen with Undo; review keeping the word in view through 70 moves; the contents going to the second chapter of a shared file; paging by margin taps; names; vertical text; right-to-left text; reload; backup and import through a real download; an offline reload with the server stopped; keyboard use of the toolbar, contents and review.

Not covered: the Japanese, Korean and Chinese analysers (the tests use the browser's own splitting), smooth scrolling (the tests ask for reduced motion), real phones.

The first run found three defects that the checks by hand had missed:

| Defect | Cause | Fix |
|---|---|---|
| A reload returned to where the chapter was opened, losing the place within it | The position is saved as the page closes; the copy in the database is not written in time, and on reload that older copy was read and then written over the fresh one in localStorage | The fresh copy is read first. The position is also saved a second after scrolling stops and when the page is hidden. |
| No tap paged vertical Japanese text | The edge zones were 15 % of the text's own width, which is several screens | Measured against what is on screen. Since vertical columns reach the screen's edge, a tap in the outer 8 % pages there even beside a column, as long as it is not on a word. |
| A finger tap in the gap between two words changed the nearer word | The browser moves a touch's click onto a nearby target; a mouse click at the same point did nothing | The place where the finger came down decides: on the word, or within 3 px of it with no other word as close. |

### 16.2 A large book

Phone size, a section of 30,008 words (95,348 page elements):

| | Time |
|---|---|
| Showing the section | 215 ms (964 ms with the processor slowed four times) |
| Long-press to popup, beyond the 500 ms hold | 31 ms |
| Tap to repaint, a word with 188 occurrences | 45 ms (218 ms slowed) |
| Starting review | 28 ms |

### 16.3 Storage failures

An audit of every place that reads or writes storage. Before: a browser that refuses localStorage (Safari with cookies blocked) gave a blank page, because the first read ran while the app's code was loading; a refused or blocked database made start-up fail or hang; a full disk reverted the reader's tap with "Something went wrong". Now every access goes through a wrapper that cannot throw, the app runs from memory for the session, and it says so once:

- "Your browser is not letting hilight store anything, so words and settings will be forgotten when this page closes."
- "Storage is full. New settings may not be kept."
- "Close other hilight tabs, then reload, to load your saved words."
- "Could not save your words. They will be kept until this page closes. Back up from the vocabulary panel to keep them."

A backup works from memory. A stored book that cannot be read leads to the upload screen with one message. Tested with storage made to fail, not in the real browsers concerned.

### 16.4 Code review

Seven defects, six confirmed by running them; all fixed.

| Defect | Fix |
|---|---|
| A restore whose write failed hid the language's stored words for the session, and "Mark known" could then overwrite one | The language is read first; imported rows go on top |
| One failed read stopped saving in every language for the session; failed writes were never retried | Tracked per language; unsaved changes are written with the next change; a language that could not be read is read again before anything is written to it |
| A failed localStorage write kept a private copy that hid another tab's newer value and then overwrote it | The copy is dropped when the other tab's change arrives |
| A backup brought back a word forgotten in the session whose delete had failed | Memory is the truth for every loaded language |
| A database open that never answers hung the vocabulary | Given up after 8 seconds |
| The compound guard blocked Fahrrad, sommerregn | See 15.4 |
| The Japanese rule invented verbs | See 15.3 |

Open after sixteen sprints:

- Not deployed; no pull request. Nothing has been tried on a real phone or heard with a real screen reader.
- The browser tests do not run in CI; one line in the deploy workflow would add them.
- Japanese: 跳び上がる-type compounds with two kanji verbs are two words; 笑いこらえた joins wrongly.
- Reading places saved by earlier versions with a scroll value above 1 are ignored once.
- While a language's saved words cannot be read, a word stored earlier cannot be forgotten.

## Design round (2026-11-25)

Every screen was photographed at phone size (375 by 812) and desktop size (1280 by 800) with real books in Spanish, Japanese, Chinese and Arabic: 73 pictures, made by a new tool (`npm run screens`). Three reviews worked from them: a designer's critique of every screen, a reader test from five viewpoints, and an audit of the stylesheets as a system.

### What readers saw

| Problem | Who | Effect |
|---|---|---|
| A tinted box and a line on nearly every word of a new book ("like reading through a fence"). After "Mark known" the same page looks like a book. | all but the Arabic reader | would leave |
| Spaces between Chinese and Japanese words, which those scripts do not have; the box's padding causes them. The same padding opens a gap before commas in every language. | Chinese and Japanese readers | would leave |
| Dark only. Bright text on near-black smears for a reader with astigmatism, and cannot be read outdoors. | the reader with eye strain | would leave |
| The popup covers the sentence being read; on a phone it is a narrow column at the right edge, up to 30 lines long | Spanish and Chinese readers | annoyed |
| Arabic text is set well, but the contents panel, bottom bar and slider around it still run left to right | Arabic reader | annoyed |
| Vertical Japanese: a bar beside every column, no margins, columns cut off at the screen's edges | Japanese reader | annoyed |
| Small text and long lines on desktop (16 px, about 85 characters); lines close enough that marks touch | several | annoyed |
| Justified text on a phone with no hyphenation gives uneven gaps | Spanish reader | notices |
| Settings use the browser's own checkboxes and a blue slider; the font preview is not in the book's typeface | Japanese reader | notices |
| Emoji as icons, which look different on every device; about fifteen slightly different buttons; purple glows around dialogs | designer | looks unfinished |
| The start screen does not say what the app is on a phone | designer | looks unfinished |
| The review buttons take a quarter of a phone screen, and Exit is the loudest of them | Spanish reader, designer | notices |

Liked as they are: the serif page once words are known, the dictionary form at the top of the popup, readings in kana and pinyin with tone marks, example sentences in the vocabulary detail, the plain wording of the download question, the Arabic typeface.

### What the stylesheets allow

The book's text takes its colours from the same variables as the interface, so another colour scheme is mostly another set of values. In the way: 25 colours written out by hand, five separate shadows, no declared colour scheme (so checkboxes, sliders and menus draw in the browser's light style on a dark page), emoji that keep their own colours, and white text or dark overlays that assume a dark page.

The design that follows from this is in [design.md](design.md).

## Plan for sprints 17 and 18

### Sprint 17: the page

| Story | Points | Done when |
|---|---|---|
| 17.1 Clean-up with no visual change: every colour, size and shadow in the stylesheets becomes a named value; dead rules go | 2 | A pixel comparison of the screenshots before and after shows no difference. |
| 17.2 Colour schemes: dark (softer, warmer), light, sepia, and "System"; chosen under Settings; the browser's own controls and the phone's status bar follow | 3 | Every screen is legible in all three; text contrast at least 4.5 to 1. |
| 17.3 Word marks that take no room: a thin line for unknown, an amber tint for learning, nothing for known; no spaces between Chinese or Japanese words; a setting to hide the unknown mark | 3 | A new book's first page reads as a page of text; the three states and names are told apart without colour. |
| 17.4 Book typography: Literata; 18 and 19 px; a 34 em measure; line heights per script; hyphenation and ragged lines on phones; typefaces for Japanese, Chinese, Korean and Arabic; margins in vertical text; settings for line spacing and justification | 3 | The five readers' typography complaints are gone in new screenshots. |

11 points.

### Sprint 18: the interface

| Story | Points | Done when |
|---|---|---|
| 18.1 The popup: a sheet at the bottom on phones; a card beside the word on desktop that never covers the word or the toolbar; one gloss, not two, for Chinese | 3 | |
| 18.2 Drawn icons in place of emoji; four kinds of button; no glows; toasts on one surface | 3 | |
| 18.3 Settings as switch rows with styled controls, applied at once; a preview in the book's typeface; Help as a grid, without the keyboard section on touch screens | 2 | |
| 18.4 Review bar in two rows; vocabulary filters with names and counts, Forget styled as dangerous; the start screen says what the app is | 2 | |
| 18.5 The frame follows a right-to-left book: contents, bottom bar, slider | 1 | |
| 18.6 New screenshots, the five readers again, fixes | 2 | Results appended here. |

13 points.

## Sprints 17 and 18 result, and the second look (2026-11-26)

924 unit tests and 23 browser tests pass.

### Sprint 17: the page

| Story | Result |
|---|---|
| 17.1 Clean-up | Every colour, size and shadow in the stylesheets is a named value. Of 67 screens, 59 are identical between two runs of the unchanged app; all 59 match pixel for pixel before and after the clean-up. A comparison tool was added (`npm run screens:compare`). |
| 17.2 Colour schemes | System, Light, Sepia and Dark under Settings, applied before the first paint. Every text and background pair that occurs reaches 4.5 to 1; the first proposal's colours were darkened in fourteen places to get there. One shadow per scheme, no glows. |
| 17.3 Word marks | No padding, border or margin on a word. A paragraph's text measures 1726.59 px wide with every word known and the same with every word unknown; the gap before a comma is under half a pixel; no gap between Chinese or Japanese words. Unknown: a thin line. Learning: an amber tint. Known: nothing. A switch hides the unknown mark. |
| 17.4 Book typography | Literata, 18 px on phones and 19 px on wide screens, a 34 em column (67 to 74 characters a line counted on a real page), line heights and typefaces per script, ragged lines on phones, margins in vertical text. Settings for line spacing and justification. Books' own heading sizes scale with the setting; the 250 px gap above some chapter headings came from a book's own 35 % top margin and is capped. |

### Sprint 18: the interface

| Story | Result |
|---|---|
| 18.1 Popup | A sheet at the bottom of a phone screen, at most half its height; the pressed word is scrolled into view above it. A card beside the word on wider screens that grows away from the word and stops short of the bars. One gloss for Chinese where there were two. |
| 18.2 Icons, buttons, toasts | 25 icons drawn for the app replace the emoji. Four kinds of button with all their states. Bars share the page's colour. Toasts are cards; an error has a red bar and an icon. |
| 18.3 Settings and Help | Settings grouped as Appearance, This book, Word analysis, Word corrections, Dictionary; switch rows, a text-size stepper, joined options; the dictionary choice applies at once. Help is an aligned grid without the keyboard section on touch-only devices. |
| 18.4 Review, vocabulary, start screen | The review bar takes two rows (about 145 px with the counts, down from 190) with exit as a cross. Vocabulary filters have names and counts; "Forget all" asks first. The start screen says what the app is and shows an example of the marks. |
| 18.5 Right-to-left | The contents panel, its slider, the vocabulary list and the bottom bar follow an Arabic book's direction. |

### Second look

The same five reader viewpoints and a designer went over 150 new screenshots, asked to be as critical as the first time.

Of the thirteen first-round complaints: gone, 5 (spaces in Chinese and Japanese, uneven gaps on phones, small text on desktop, the start screen, the vocabulary filters); better but not gone, 7; unchanged, 1 at the time (the desktop popup covering the next lines).

New problems the redesign brought, and what was done in a round of 27 defect fixes:

| Problem | Done |
|---|---|
| Dark scheme: the learning tint was the weakest mark on the page | Raised to `#584518`; text on it 6.6 to 1 |
| Light scheme: the unknown line still heavy when most words carry it | 45 % strength, and 1 px on ordinary-density screens |
| Words split by hyphens on phones, often on consecutive lines | No automatic hyphenation under 600 px |
| The counts in the bottom bar lost their symbols and were bare numbers | Named from 480 px wide |
| Desktop popup cut off by the bottom bar with room above | Flips above; 8 px from the word |
| Phone sheet inset with square corners; Save clipped in the fix controls | Full width; the row wraps |
| Buttons inside the popup looked like holes in dark and had no edge in light | One rule for buttons on a raised surface |
| A Wiktionary editor's note shown as part of a definition; headword repeated in brackets | Dropped |
| Vertical Japanese: a line beside every word made the page look like a chart | 1 px at 60 % |
| Arabic column 15 % wider than other scripts; underline between the lines; bottom bar not mirrored | Fixed |
| Hover fill sticking on the last-tapped button on touch screens | Hover styles only where a pointer hovers |

Left for a decision, since they change how the app works and not only how it looks:

- The line under unknown words is on by default, and the switch for it is in Settings. On a new book most words still carry it. The Chinese reader would still stop on the first screen unless told about the switch.
- The popup has no way to set a word's status.
- "Mark known" is one tap away in the main toolbar.
- The vocabulary panel's five buttons take a quarter of its height on a phone.
- Three icons read as something else: Review as "play", Vocab as "library", Mark known as "done".
- Help's text names controls by symbols they no longer have.

### Text and research handed over

- [interface-text.md](interface-text.md): every piece of text a reader can see or hear (283 entries), with where and when it appears and what it has to do, as a brief for a writer. It records that one thing has several names in the app (the optional download is "word splitting", "word data", "Word analysis" and "word analyser"), and observable faults such as "Marked 1 words".
- [design-trends/](design-trends/index.html): a sourced survey of current practice and twelve proposals, each mocked up alone next to the current design. Two findings from it bear on what was built here: the book typeface is requested without its optical-size axis, so it loads in the cut drawn for 12-point text; and the word marks measure about 2.2 to 1 against the light and sepia pages, under the 3 to 1 that the accessibility guideline asks of graphics, which is the cost of the quiet page.

## Plan for sprints 19, 20 and 21

Sprint 21 comes first in time, because it touches text in nearly every component and the design sprints build on those files.

### Sprint 21: the rewritten text

The owner's writer rewrote the interface text from the inventory ([interface-text.md](interface-text.md)), with one glossary: "word data" for the optional download, "Contents", "Vocab" on compact buttons and "Vocabulary" in headings, "forget" explained as setting words back to unknown.

| Story | Points | Done when |
|---|---|---|
| 21.1 Apply the rewrite as written, with the small behaviour changes it implies (two failure messages for word data, a different heading in Settings when no book is open, singular forms) | 3 | Every proposed text is in the app; tests updated. |
| 21.2 Fit: check every toast and small button at 375 px against the three-line limit | 1 | A list of texts that do not fit goes back to the writer; nothing is shortened here. |
| 21.3 Strings added after the inventory, and strings the design sprints add, are collected with their job for the writer | 1 | An addendum in interface-text.md. |

### Sprint 19: what the research recommends adopting

From [design-trends](design-trends/index.html), the proposals marked "adopt", and the icons the designer's second look found misleading.

| Story | Points | Done when |
|---|---|---|
| 19.1 Literata loaded with its optical-size axis, so 18 px text gets the cut drawn for it | 1 | The browser reports the axis in use; file size noted. |
| 19.2 Balanced headings and no stray last word in paragraphs (`text-wrap`) | 1 | Timed on a 30,000-word section before it is kept for paragraphs. |
| 19.3 The definition sheet's handle works: two heights, drag down to close | 3 | Browser test: drag between heights and to close. |
| 19.4 Dialogs use the browser's own dialog element; no blur behind them | 2 | Focus handling and Escape as before, with less code. |
| 19.5 Stronger word marks when the device asks for more contrast | 1 | Marks reach 3 to 1 in that mode. |
| 19.6 The system's own typeface for the interface in place of Inter | 1 | One font request fewer. |
| 19.7 Icons redrawn for Review, Vocab and Mark known, and for leaving focus mode | 1 | Each reads as its action at 20 px. |
| 19.8 A plainer start screen: the example sentence first, no decorative icon | 1 | |

11 points.

### Sprint 20: how reading works

The decisions left open after the second look, taken as follows; each is a small change that can be reverted alone.

| Story | Points | Done when |
|---|---|---|
| 20.1 Vocabulary panel: search and filters stay in view; each word shows its own mark; Back up, Import and the two Forget buttons move behind one menu | 3 | At least twelve rows show on a phone. |
| 20.2 The popup can set a word's status: Unknown, Learning, Known | 2 | |
| 20.3 The switch for the line under unknown words is also in the More menu, where the reader is | 1 | |
| 20.4 On phones, a setting puts the toolbar at the bottom of the screen | 2 | Off by default. |
| 20.5 Phone side margins of 16 px, down from 24 | 1 | About 38 characters a line, up from 35. |
| 20.6 New screenshots, the browser tests, and the five readers once more | 2 | Results appended here. |

11 points.

Not taken: an ink-blue accent in place of violet (marked optional by the research), a toolbar that hides while scrolling (it would move the text under the reader's finger), and animated chapter changes (little gain for a reading view). "Mark known" stays in the toolbar: its Undo now lasts twenty seconds and it names what it marked.

### Added to sprint 20 (requested 2026-11-26)

| Story | Points | Done when |
|---|---|---|
| 20.7 Highlight customisation under Settings: how many levels there are between unknown and known (for example unknown, learning 1, learning 2, known), and for each level a colour and a style. Three styles: a coloured line under the word, a coloured highlight, or coloured text. A few suggested colours per level, and a button that opens a full colour picker. | 5 | A reader can run two learning levels, give each its own colour and style, and see it on the page, in the counts, the vocabulary list and review; saved words from before still read correctly; the choice is in the backup. |

Each level also has a name the reader can change ("learning 2" can become "useful nouns"), so the levels are a list the reader defines, each with a name, a colour and a style; a tap moves a word through them in order, with unknown and known at the two ends. The reader's names appear wherever the level is named: counts, filters, review, the popup, the vocabulary list.

This changes what a word's status can be, so it touches saved words, the tap cycle, review's grades, the counts and the filters. It runs after the other sprint 20 stories, on its own.

### Sprint 22, first story: practice with cards (requested 2026-11-26)

A prototype, kept minimal, to find out whether practice belongs in the app and in what form. It comes after the highlight customisation, because it picks words by level.

| Story | Points | Done when |
|---|---|---|
| 22.1 Practice: cards made from the reader's saved words. A card shows a word, or the word inside a sentence from the book; the reader tries to recall the meaning, reveals it, and says whether they knew it. The reverse direction shows the meaning and asks for the word. Which levels are practised is chosen with a picker. Words come back after a growing interval when known and soon when not. | 5 | A session of twenty cards can be run on a phone from the vocabulary panel, in both directions, and the next session brings back the missed words first. |

First version, by decision:

- **Scheduling**: boxes, as in the Leitner system. A word answered correctly moves to the next box and is due after 1, 3, 7, 16 and 35 days; a missed word goes back to the first box. This is easy to explain and to inspect; a finer algorithm can replace it later without changing the cards.
- **What is on a card**: the word and its reading where the analyser gives one; optionally one sentence from the open book with the word marked; on the other side the dictionary's definitions as the popup shows them. A word whose definition has never been looked up is looked up when its card comes, so the first session needs a network.
- **Where settings live**: direction (word first, meaning first, or mixed), sentence context on or off, cards per session, and whether an answer changes the word's level, all under Settings, with the level picker on the session's start screen.
- **Left out of the prototype**: typing the answer, audio, statistics beyond "due today", practice across languages at once, and syncing with Anki. Export to an Anki file is a natural later story.

Open questions the prototype should answer: whether a correct answer should move a word toward "known" by itself; whether sentences from the book spoil the answer too often; and whether practice belongs in the vocabulary panel or deserves a place in the toolbar.

### Planned: where each function sits, by how often it is needed (2026-11-26)

From the owner: "Mark known" should not be always visible; it belongs in the More menu or the Vocabulary panel. The rest is a proposal from a walk through every function, counting taps on a phone from the reading screen. The frequencies are estimates; the app records no usage. Nothing here is built, and only the Mark known item has the owner's word.

| Place | Now | Proposed |
|---|---|---|
| Toolbar: Mark known | Always visible; used at most once a chapter; changes hundreds of words in one tap; also at the foot of the Vocabulary panel | Out of the toolbar. The Vocabulary panel's copy, the K key and the undo stay |
| Toolbar: text size, colour scheme | 3 taps each (More, Settings, the control) | An "Aa" button in the freed place, opening a small sheet with size, colour scheme and line spacing, the page visible behind it |
| Toolbar: Focus | 2 taps (More, Focus) | Stays |
| More: book language | 2 taps; a wrong tap marks the whole book anew; set once per book | To Settings, under "This book" |
| Bottom bar: counts | Read-only | Each count opens the Vocabulary panel filtered to that level |
| Bottom bar: position ("chapter · 0%") | Read-only | A tap opens Contents |
| Bottom bar: keyboard hints | Tab, K, R, ? | Without K once Mark known leaves the toolbar |
| Contents: slider "Jump through book / File N of M" | Repeats the list for books that have one; "File" is an internal word | Shown only when the book's contents list is short for its number of files, or at the foot of the panel; label to the writer |
| Vocabulary: Back up | 3 taps, no reminder | A reminder after some number of new words |
| Vocabulary: Practice | 2 taps; not reachable without an open book | See start screen |
| Start screen | Only Settings is reachable | Links to Vocabulary and Practice |

Found right as they are: the chapter list (2 taps), search, filters and a word's level in the vocabulary list (2 taps), Forget (3 taps), every review control (1 tap), and the popup's level, translation and close (1 tap) with "Fix this word" at 2.

The toolbar would then read: Contents, title, Aa, Review, Vocab, More. More would hold Help, Reference, Focus, Underline unknown words, Settings, Open book, Close book.

Supplement, same day, after every button, field, list and link in the interface was listed (about 127 in 22 files, plus the keyboard shortcuts). Three more proposals, not yet approved:

| Function | Now | Proposed |
|---|---|---|
| Review: all words, or only words not yet known | The A key only, so not reachable on a phone | A control in the review bar beside Exit |
| Scan the book for names | Settings, Word corrections, scan (3 taps or more); the Vocabulary panel only points there | Run it from the Vocabulary panel |
| Practice settings | Settings only, while practice starts from the Vocabulary panel | A link from the practice start screen, or the settings shown there |

Also keyboard-only: Space in review repeats the last grade (minor). Everything else was found reachable in a number of taps that fits how rarely it is used: corrections and names lists, word data per language, the dictionary link, word levels, the reference pane (desktop only), the vocabulary list's groups and word detail, sentence translation, the popup's handle and retry, toasts, and the practice view's own controls.

### Planned sprint 23: the app answers at once, also while it loads (requested 2026-11-26)

From the owner: the app needs to be responsive, especially while things load. Read here as: every tap gets a visible answer within a tenth of a second, a wait shows what is being waited for, and nothing on screen jumps when the wait ends. If the owner also meant layout at sizes between phone and desktop, that is story 23.7.

What the app shows today while it waits: a spinner over the page when a book opens or a chapter changes; the words "Looking up…" in the popup and on practice cards; "Loading definition…" in the vocabulary detail; a percentage for word data. Nothing is shown while the app itself starts, while the last book is restored, while a dialog's code is fetched on first use, while the vocabulary panel builds its list, or while a backup is read.

| Story | Points | Done when |
|---|---|---|
| 23.1 Measure first: a browser test run on a slowed connection and processor (4x slower processor, slow 4G, and offline with the cache) that records, for each wait, how long until something shows and how far the layout shifts | 2 | A table of every wait with its two numbers, before any change. |
| 23.2 Start: the page's frame (header, the book's title once known, the bars) shows from the first paint; restoring the last book shows the book's title and "opening" in place of the start screen flashing first | 2 | No start screen shown to a reader who has a book open; nothing moves when the text arrives. |
| 23.3 Opening a book and changing chapter: the spinner appears only after 200 ms, the old chapter stays readable and dimmed until the new one is ready, and a large book shows progress in steps (unpacking, reading, marking words) | 3 | A chapter change under 200 ms shows no spinner at all; a 30,000-word section shows progress. |
| 23.4 Pressed states: every button, word and row answers a press at once, also when the result takes time (Mark known on a long chapter, Start in practice, the name scan, restore from a backup); a second press during the wait does nothing | 2 | No control can be pressed twice into the same action; each shows it is working. |
| 23.5 Placeholders in place of words: the popup, vocabulary detail and practice card reserve the room their content will take and show grey lines there, so the sheet does not change height when the definition arrives | 2 | The popup's height changes by no more than one line between waiting and done, for a typical entry. |
| 23.6 Code fetched on first use (Settings, Help, Practice, the word analysers): fetched in the background after start, so the first tap opens at once; when it is not there yet the dialog's frame opens with a placeholder | 1 | First open of each dialog under 100 ms on the slowed run, or a frame shown. |
| 23.7 Sizes in between: the toolbar, bottom bar, panels and dialogs at 600 to 1023 px (tablets, a phone on its side, a narrow desktop window), and a phone on its side with the keyboard open | 2 | Screenshots at 667x375, 768x1024 and 900x700 show nothing cut off, overlapping or wrapping badly. |
| 23.8 Slow or missing network: a lookup that takes more than 5 s says so and offers to keep waiting or stop; offline is said once, plainly, with what still works | 1 | Covered by a browser test with the network cut mid-lookup. |
| 23.9 Fetch ahead: while the reader is on a page, look up the definitions of the next few words on screen that are not yet known, a few at a time and only when the device is idle and online, so that a long press usually finds its answer already there. Translated sentences are kept for the session, so opening the same sentence again costs nothing. A setting ("performance" placeholder) with three values: off, on Wi-Fi only (where the browser can tell), always | 3 | On the slowed run, a definition for a word on screen for more than five seconds shows in under 100 ms; no more than two lookups run at once; nothing is fetched with data saver on or in the "off" setting. |

18 points. Reduced motion is respected throughout: placeholders do not pulse and nothing slides for a reader who asked for less motion. New wording (the "opening" line, the progress steps, the slow-lookup message) is placeholder text for the writer.

### Planned: mark a word from the keyboard while its definition is open (requested 2026-11-26)

From the owner: after a long click to get a definition, pressing 2 or 3 should mark the word without moving the mouse. And for a reader who knows most words, review "sometimes makes them jump many paragraphs", while a reader with many unknown words wants to keep going along the text. So marking and moving become separate keys.

| Story | Points | Done when |
|---|---|---|
| P.1 With the popup open, a level digit (1 to 6, following the reader's levels) sets that word's level and closes the popup; the page does not move. Escape closes without marking | 2 | Works after a long click with the mouse left where it is. |
| P.2 With the popup open, the forward arrow or N opens the definition of the next word not yet marked after this one; the back arrow or P the previous one. Arrow directions follow vertical and right-to-left text as in review | 3 | Starts from the clicked word, not from the top of the page. |
| P.3 Shift with a digit marks the word and goes on to the next one in one press | 1 | |
| P.4 No scrolling on the first press: when the next word is off screen, the popup says so, and a second press of the same key goes there | 2 | The page never scrolls by more than the reader asked for with one key. |
| P.5 Help and the shortcut table list the new keys; the wording is placeholder text for the writer | 1 | |

9 points. Tab is not used for any of this (see the Safari defect: Tab goes to the address bar there). Today most keys close the popup, so the digits and arrows are handled before that rule.

### Notes for a fix sprint, after the planned ones (from the owner, 2026-11-26)

| Seen | Note |
|---|---|
| In review, "This is a name" in the popup marks the word as a name and leaves review | Review should stay on, and move to the next word, since a name is no longer a word to grade. |
| "This is a name" has no key | Give it one, in the popup and in review. |
| Norwegian "drage" is learning but "dragen" (definite form of the same noun) shows as unknown; the same with Spanish "podo" and "poder" | In languages without word data, each printed form is its own vocabulary entry. The dictionary form is known only after a lookup of that form, and a status is not carried from one form to another. To decide: carry a status to every form whose dictionary form is known to be the same (from lookups already made, and from the fetch-ahead of story 23.9), show such forms with the dictionary form's status, and say in the popup which form the status belongs to. Needs care where one printed form has two dictionary forms ("dragen": the noun drage, and an old verb form). |
| Norwegian "militærledelsen", split by the reader into militær + ledelsen: under "Fix this word" the popup offers both "Undo: militærledelsen is split into militær + ledelsen" and "Join with previous word: militærledelsen" | The two do the same thing. After a split, the join that would only reverse it should not be offered; the undo line is enough. The undo line also shows with a heavy line above and below it that looks like a fault. |
| The same popup: the word "ledelsen" at the top overlaps the dictionary form "ledelse" under it when the sheet is scrolled | The heading that stays in place has no solid background, or the form scrolls under it. |
| "militærledelsen" before the split: "No definition found", though the parts "militær" and "ledelse" both have entries | The compound lookup for Norwegian did not find the split when the last part is an inflected form (ledelsen, definite of ledelse). It should try the last part's dictionary form. |
| Word levels in Settings: the colour circles do not match the mark. Learning's chosen circle is dark brown while its highlight is pale yellow | Each colour has three shades (line, tint, text) and the circles always show the text shade. The circles should show the shade of the chosen style: the tint for Highlight, the line for Underline, the text shade for Text. |
| "No mark" can only be chosen for Known | Offer it for every level. With "No mark" on Unknown, the separate switch "Underline unknown words" says the same thing twice and can go, in Settings too; a reader who had it off gets Unknown set to "No mark". |
| More menu: "Underline unknown words" is a checkbox in a list of commands | Remove it from the menu (see the row above for where the choice then lives). |
| Desktop, reading: a beige strip down the left and right edges of the window, beside a near-white page | Not a fault of the app. Seen in the Claude desktop app's built-in browser, which shows the page 780 px wide inside an 800 px pane and paints the 10 px on each side in the colour the page had when it loaded; after a change of colour scheme the two differ until a reload. The app's own outermost elements change colour with the scheme (checked on the live page). Nothing to fix; worth one look in Chrome and Safari during the edge-case sprint. |

### Planned, after phrase selection: one status for all forms of a word (two sprints; requested 2026-11-28)

From the owner: forms of the same word ("drage", "dragen"; "podo", "poder") do not share a level. A form shows as unknown until it has been looked up, because only a lookup tells the app its dictionary form; and even after the lookup the forms do not always get the same level.

How it works today, in languages without word data (all but Japanese, Korean and Chinese): a level is stored per printed form. A lookup stores "this form belongs to that dictionary form" in a cache, which the popup and the vocabulary panel's grouping use, and nothing else.

**Sprint F1: the level belongs to the dictionary form (11 points)**

| Story | Points | Done when |
|---|---|---|
| F1.1 Decide and write down the model: a level is stored on the dictionary form where one is known, and every printed form with that dictionary form shows it. A form with no known dictionary form keeps its own level, as today | 1 | A page in the report with the rules below, agreed by the owner. |
| F1.2 Marking: setting a level on any form sets it on the dictionary form; every form of it on the page changes at once. The popup says which form the level belongs to ("drage", shown on "dragen") | 3 | Tap "dragen" to learning: "drage" and "dragene" on the page turn learning in the same frame. |
| F1.3 A form with more than one dictionary form ("dragen": the noun drage, and an old form of the verb dra): it follows the first sense the dictionary gives, and the popup lets the reader choose another; the choice is kept as a correction | 3 | The level never comes from a sense the reader has not seen in the popup. |
| F1.4 Words saved before the change: when a saved form's dictionary form becomes known, its level moves to the dictionary form. Where two forms of one word have different levels, the one further along in the reader's order wins, as when word data converts saved words. One undo | 2 | No saved word is lost; the frozen stored-format test still passes, with a new sample added for the new shape. |
| F1.5 Counts, review, practice, the vocabulary panel and the backup count a word once, by dictionary form | 2 | "6 learning" counts words, not forms. |

**Sprint F2: knowing the dictionary form without a lookup (10 points)**

| Story | Points | Done when |
|---|---|---|
| F2.1 Measure first: for the owner's Norwegian and Spanish books, how many forms on a page get their dictionary form from (a) lookups already made, (b) fetch-ahead as it is, (c) simple ending rules | 1 | A table per language; decides the rest. |
| F2.2 Fetch-ahead also asks for forms whose dictionary form is unknown, whatever their level shows, and marks them when the answer arrives (a quiet change, no jump in the layout) | 2 | After ten seconds on a page, at least the share of forms measured in F2.1(b) follow their word's level. |
| F2.3 A table of forms per language, built from Wiktionary's own data ahead of time and offered as an optional download like the word data for Japanese (a few MB per language): every form on the page knows its dictionary form at once, offline | 5 | With the table, a page of the Norwegian book has no form waiting for a lookup. Size and build time recorded. |
| F2.4 Without the table and before any answer: endings a language is known for (Norwegian -en, -et, -ene, -er; Spanish verb endings) propose a dictionary form only when that form is already a saved word, shown as "probably", and confirmed or dropped when the lookup answers | 2 | No form is marked from a guess that the dictionary later contradicts without the mark being withdrawn. |

Asked by the owner on 2026-11-28: a dictionary downloaded to the device, so that lookups do not go to Wiktionary each time. This is the same data as story F2.3 with the definitions kept as well as the forms: one build per language from Wiktionary's published extracts, offered as an optional download, looked up first, with Wiktionary online as the fallback for words it lacks. If taken, F2.3 grows from 5 to about 8 points and the download from a few MB to an estimated 5 to 30 MB per language (to be measured in F2.1 before deciding).

Open questions for F1.1: whether a level set on one form should ever stay on that form alone (a reader who knows "poder" but wants "podo" kept as learning); and whether names and joined words keep their own rules.

### Planned for later: choosing a level by direction on a phone (requested 2026-11-28)

From the owner: with several levels, tapping through to the wanted one takes many taps on a phone. Wanted: a round chooser like the ones a game controller's stick drives, and the gesture must be distinct from the one that selects a phrase.

| Story | Points | Done when |
|---|---|---|
| R.1 Decide the gesture, with the phrase gesture on the table at the same time (phrase selection, sprint A): a press held on a word opens a ring of the levels around the finger; sliding toward a level and lifting sets it; lifting in the middle opens the definition as a long press does today. Phrase selection then needs another start, for example a drag that begins along the line before the hold time is up | 2 | One written table of gestures (tap, hold, hold and slide, drag) with no two meaning the same thing; tried on a phone by the owner as a prototype. |
| R.2 The ring: up to six levels placed around the finger, each with its own mark and name, the current one shown; kept on screen near an edge; readable in all three colour schemes; no motion beyond a short fade for readers who asked for less | 3 | Chooses any of six levels in one gesture at 375 px, also on the first and last word of a line. |
| R.3 The same chooser from the keyboard and for a mouse is not needed (digits and the popup's buttons exist); a screen reader gets the popup's buttons | 1 | Nothing is reachable only through the ring. |
| R.4 A tap still moves a word one level along, as today, or a setting turns that off for readers who only want the ring | 1 | |

### Planned: one word-by-word mode in place of two (requested 2026-11-28)

From the owner: review mode and the stepping that starts from a long press ("almost review mode") do similar things in different ways. Keep the one that starts from a word's definition, make it good, and drop the other.

What the two do today:

| | Review mode | Stepping from the definition |
|---|---|---|
| Starts | Review button, Tab or Enter; at the first word on screen | Long press, right-click, or Enter on a word; at that word |
| Shows | An outline on the word; a bar at the bottom with the levels | The definition popup with the levels, translation and "Fix this word" |
| Moves | Arrows, Tab; goes on into the next chapter by itself; scrolls at once | N, P, arrows; stays in the chapter; asks before scrolling off screen |
| Marks | Digit marks and moves on; Space repeats the last grade | Digit marks and closes; Shift+digit marks and moves on |
| Ends | Escape, the bar's cross | Escape, any other key, a click outside |

The one mode, called "the word mode" here until the writer names it:

| Story | Points | Done when |
|---|---|---|
| W.1 One mode: a word is in focus and its definition is open. It starts from a long press, right-click or Enter on a word, and from the Review button and its key, which start it at the first word on screen that is not known. Review mode's separate bar, outline-only state and code are removed; what the bar offered (levels, previous, next, "all words", close) is in the popup | 5 | No second mode exists in the code or in Help. Every review test is rewritten for the one mode or deleted with a reason. |
| W.2 The mode ends only when the reader ends it: Escape, the close button, a click on the page outside a word. Marking a word, "This is a name", "Fix this word" and translating a sentence keep it open; "This is a name" moves to the next word, since a name has nothing more to mark | 2 | The owner's case: "This is a name" in the mode leaves the mode on. |
| W.3 Moving: next and previous along the text (arrows, N, P), and up and down by line (the other pair of arrows), without leaving the mode; a setting or a toggle in the popup for "stop on every word" against "only words not known". Crossing into the next chapter is allowed after one press that says so. A click or long press on another word moves the mode there | 3 | Arrow keys in all four directions move the focus in horizontal, right-to-left and vertical text. |
| W.4 Marking: a digit marks and stays (the popup shows the new level); Shift+digit, or a setting "move on after marking", marks and moves. Space repeats the last level given | 2 | A reader who knows most words can go mark, move, mark with one key each; a reader who wants to read each definition is never moved without asking. |
| W.5 Selecting more than one word from the keyboard while in the mode: Shift with an arrow extends the focus to a phrase, and one key takes the whole sentence; the popup then shows the phrase as phrase selection does (sprint A) | 2 | Built on sprint A's phrase sheet; no second way of showing a phrase. |
| W.6 On a phone: the sheet is the mode. Previous and next as buttons in the sheet; the page scrolls so the focused word stays visible above the sheet; a swipe on the sheet's top edge to the left or right as a second way to move, if it does not fight the handle | 3 | Twenty words in a row can be marked with one thumb. |
| W.7 Help, the shortcut table, the bottom bar's hints and the toolbar button describe one mode; wording is placeholder text for the writer, including the mode's name | 1 | |

18 points. Open, to settle when it is built: whether the Review button keeps its name; whether the popup should have a compact form (levels and move buttons only) for readers who do not want the definition open while going through known words fast.

### Later: one visual language for every element (requested 2026-11-26)

The owner likes the drawn icons and finds the other elements on the page (dropdown menus, text fields, selects, and similar) cheap and placeholder-like next to them. The icons set the standard; everything else is brought up to it.

| Story | Points | Done when |
|---|---|---|
| A review of every interface element against the icons, then the alignment itself | 5 | Each kind of element is listed with what was measured and what changed; a sheet shows all of them side by side, before and after, in light and dark. |

What the review measures, per element, against the icons' properties (1.75 unit strokes on a 24 unit grid, round caps and joins, open shapes, the text's colour):

- **Line weight**: borders, dividers, the switch's track, checkbox and radio outlines, focus rings, compared with the icons' stroke at the size they are shown.
- **Curves**: corner radii of buttons, fields, menus, cards and chips against the icons' round joins; whether nested corners are concentric.
- **Boldness of text**: label and value weights next to an icon of the same height, so neither looks heavier than the other.
- **Spacing**: the gap between an icon and its label, padding inside controls, row heights, and whether they sit on one scale.
- **Shape of controls**: the browser's own select arrow, the range slider, checkboxes and the file button, which are not drawn in the icons' style today.
- **States**: hover, pressed, focused, disabled, selected and open, in one manner across elements.

Elements to cover: buttons of the four kinds, the toolbar and its menu, dropdown menus, selects, text and search fields, the stepper, switches, joined options, checkboxes, the slider, list rows, badges and counts, key chips, toasts, the popup and its sheet, dialogs, panels and their headers, the chapter banners, and empty states.

Method: the screenshot tool gains a page that shows every element in every state (a component sheet), so the comparison is made on real components and can be repeated after each change.

Added 2026-11-26, from the owner looking at the Vocabulary panel, Settings and the More menu over a book page: the menus "look like two different designers had a go at them", with the reading screen the more finished of the two. What differs, as seen in desktop light screenshots:

| Aspect | Reading page, toolbar, icons | Panels, dialogs, menus |
|---|---|---|
| Colour | Warm off-white, near-black text, two quiet marks | Pure white; every selected option and switch is a saturated violet fill, louder than anything on the page |
| Borders | None | Nearly everything outlined: about twenty outlined rectangles in the Vocabulary panel |
| Controls | Thin strokes, no fills | Two browser-default dropdowns (language, sort) and a default checkbox beside custom controls of another height, radius and weight |
| Type | Literata 21 px, generous line height | System sans 12 to 14 px in three weights, plus an uppercase letter-spaced section label; list words in serif but small and crowded |
| Space and shape | Open | 36 px rows, controls touching, corner radii that vary between filter, badges, buttons and dialog |

The definition popup belongs in this review too (owner, 2026-11-26: "not the prettiest"): the boxed status buttons, the key hint row, "Translate sentence", "Fix this word" and "This is a name" are five different kinds of control stacked in one small sheet, with uneven gaps and weights.

Direction proposed, not yet approved by the owner: selected states as a slightly darker warm surface with dark text or an underline, with violet kept for "unknown word" only; panels and dialogs on the page's off-white with one hairline; no borders on badges, filters and fields (a faint fill for fields); custom controls in place of the two dropdowns and the checkbox; one label size and one hint size; sentence-case section headings; taller rows; list words at reading size. To be shown as before and after screenshots per panel, for the owner to accept one by one.

### Planned: a design round on the definition popup (requested 2026-11-30)

From the owner: the definition popup has become cluttered and visually untidy, most of all in edge cases of settings and of what the reader has just done. The round should be critical about where each thing sits, in what order, whether it belongs there at all, at what size, and whether the visual expression is coherent and signals the right thing; and it should bring the popup in line with the rest of the app. Part of the element review above, as its own piece of work because the popup is now also the word-by-word mode.

What the popup can hold today, to be judged item by item: the word and its dictionary form; definitions (several senses, several sources, split compounds with headings); "No definition found" / "Could not connect" with "Try again"; "This is a name"; the level buttons (three to six levels); Previous, "All words", Next; the key line (desktop); chapter-edge and end-of-book lines; "Translate sentence" with its download question, progress and result; "Fix this word" with join, split, dictionary form and undo; "Back to the phrase"; the last-looked-up line; on a phone the handle and close button.

| Story | Points | Done when |
|---|---|---|
| D.1 An inventory in screenshots: every state above at phone and desktop size, light and dark, with three and with six levels, long and missing definitions, right-to-left and vertical books, each setting that changes the popup switched both ways | 2 | One contact sheet the owner can look through. |
| D.2 A proposal: what stays visible, what moves behind one "more" control, what leaves the popup; one order; sizes and weights by how often a thing is used; one way to show a state line (edge of chapter, saved, undo). Two or three drawn alternatives for the owner to choose from | 3 | The owner picks one. |
| D.3 Build the chosen layout for word and phrase alike (the phrase sheet follows the same rules) | 5 | The inventory's screenshots retaken; no state overflows or overlaps at 375 px. |
| D.4 The fix-sprint notes that are about the popup go here: overlapping headings for split words, a split word offering both Undo and Join, the Undo line of a saved phrase, the Words / Phrases contrast | 2 | |

12 points. Needs the owner's choice between D.2 and D.3.

Noted by the owner on 2026-11-30 for D.2: the key line "1–3 mark (with Shift: and next) · Space same again · N next · P previous · I name · S sentence" is unclear, "I name · S sentence" most of all: a key beside one bare word does not say what happens. To consider in place of one line of keys: each key shown on the control it belongs to (I on "This is a name", S on a "whole sentence" control, N and P on Next and Previous, the digits on the level buttons), and the line removed.

### Planned: a sprint of edge cases (requested 2026-11-26), after the element review

Testing only at first: each story ends in a list of what broke, and fixes are planned from that list. By then the app has levels, practice, phrases, notes, fetch-ahead and on-device translation, so the cases are about how these meet.

| Story | Points | Cases |
|---|---|---|
| E.1 Books | 3 | An empty book; one with a single word; one section of 100,000 words; a book with no contents list, no title, no language, or a wrong language; only pictures; text in two scripts in one paragraph; a broken or password-protected file; the same book opened again in another edition; a file that is not an epub. |
| E.2 Words | 3 | A word of 80 characters; words with apostrophes, hyphens, soft hyphens, digits and emoji; the same word in two cases; a word cut by a page-wide tag; a word that is a name in one place and not in another; a correction that joins words across a line or a link. |
| E.3 Levels | 2 | Zero levels between unknown and known; six levels with 24-character names; two levels with the same name, colour and style; a level removed while a word at it is open in the popup, in review or on a practice card; a backup made with five levels restored into three. |
| E.4 Storage | 3 | Storage full while marking, while saving a book, while restoring; two tabs open on the same book marking the same word; a tab left open across an update; private browsing; data from the first published version (the frozen sample) with every later feature used on top. |
| E.5 Time and order | 2 | Double taps and fast repeated keys on every control; a lookup answered after its popup closed or after the chapter changed; Mark known pressed while the name scan runs; the clock set back while practice has words due; a session left open overnight. |
| E.6 Network | 2 | Connection lost mid-lookup, mid-download of word data, mid-download of a translation model; a dictionary answer that is empty, huge, or not what was asked for; the update arriving while a dialog is open. |
| E.7 Screens and input | 2 | 320 px wide; a phone on its side with the keyboard open; 200 % browser zoom; the largest system text size; a mouse and a finger on the same device; keyboard only from start to a finished review; right-to-left and vertical text through every dialog. |
| E.9 Unintended key and click combinations | 3 | Every dialog, panel, sheet and menu opened by key and closed by another key, by a click outside, and by its own button, in every order, noting where focus lands each time and whether Tab, Enter, Space and the letter keys then do what a reader expects. Seen by the owner: practice closed with Space and Escape leaves focus on the Vocab button, and Tab then moves along the toolbar and does not start review. Also: keys pressed while a toast, the popup and a dialog are open at once; a key held down; a click during a key-driven scroll; right-click and long press on buttons; a shortcut letter typed while a menu is open. |
| E.8 Write-up | 1 | One table: case, what happened, how bad, and a proposed fix or "leave". |

21 points. Where a case can be automated cheaply it becomes a unit or browser test and stays; the rest is done by hand in the browser and recorded.

Why the owner's case happens: the shortcuts leave Tab, Enter and Space to a button that was reached from the keyboard, so that the toolbar can be worked with keys. A dialog that closes gives focus back to the button that opened it, and after keyboard use that counts as "reached from the keyboard". From then on Tab walks the toolbar. Clicking in the text, or pressing Escape with nothing open, does not yet send focus back to the text. A fix to weigh in this sprint: when a dialog, panel or sheet closes while a book is open, focus goes to the text unless the reader was tabbing through the toolbar before opening it; and Escape with nothing open always returns focus to the text. This may also be part of the Safari report (Tab going to the address bar), since Safari does not Tab to buttons at all.

## Sprints 19, 20 and 21 result (2026-11-26)

### Sprint 21: the rewritten text

| Story | Result |
|---|---|
| 21.1 | Applied as written: 172 strings changed, 72 kept. Word data now has two failure messages (not downloaded, downloaded but not usable), Settings has a different heading when no book is open, and counts of one use singular forms. Commit `9cca2e5`. |
| 21.2 | At 375 px two toasts need more than three lines: the restore summary at its longest (about 169 characters), and the "words not saved" message beside its button. Nothing was shortened; both go back to the writer. |
| 21.3 | Open until story 20.7 is in, so that its strings are listed too. |

Found while applying it, for the writer: "No new words were found in that file." and "Nothing new to restore from this backup." say more than the app checks; one tooltip says "tap to change" where a mouse is in use; Settings says "Custom web link" in one place and "URL template" in another; one screen-reader message repeats text that is already visible.

### Sprint 19: what the research recommends adopting

| Story | Result |
|---|---|
| 19.1 | Literata is requested with its optical-size axis (7 to 72) and weights 400 to 700. |
| 19.2 | Headings are balanced, and paragraphs avoid a stray last word. |
| 19.3 | The sheet's handle works on phones: two heights, and a drag down closes it. A browser test covers both. |
| 19.4 | Dialogs are the browser's dialog element, with no blur behind them; a toast raised while a dialog is open shows inside it. |
| 19.5 | With "more contrast" on the device, word marks are stronger; in forced colours they keep a visible form. |
| 19.6 | The interface uses the system's typeface; Inter is no longer requested. |
| 19.7 | Review, Vocab, Mark known and leaving focus mode have new icons. |
| 19.8 | The start screen leads with the example sentence. |

### Sprint 20: how reading works

| Story | Result |
|---|---|
| 20.1 | Vocabulary panel: search and filters stay in view, each word shows its own mark, and backup, import and the two forget actions are behind one menu. |
| 20.2 | The popup sets a word's status. |
| 20.3 | The switch for the line under unknown words is also in the More menu. |
| 20.4 | Settings has "Toolbar at the bottom" for phones, off by default. |
| 20.5 | Phone side margins are 16 px. |
| 20.6, 20.7 | See below, once the highlight customisation is in. |

Commit `d2f12b8`. Also in it: letter shortcuts work with Caps Lock on.

### Added by other work the same day

Sentence translation in the popup (commit `1fb5ca0`) and the word's last lookup (commit `529fc2f`): the popup shows the sentence, book and day of the previous lookup when that was another sentence. The lookup history is kept in local storage and is not yet part of the backup.

### Three things the owner noticed (2026-11-26)

| Noticed | Change |
|---|---|
| Focus mode still showed a bar with Contents, Vocab and Help | In focus mode only one faint button is left, over the text's top corner, and it takes no room. It brings the bars back, as the F key does. Contents (T), Vocab (V) and Help (?) still answer their keys. |
| Text is very small in a desktop browser | From 1024 px wide the book's text is 21 px, up from 19 px. The size setting now goes up to 32, from 24. |
| Previous and next chapter should be at both ends | Above the text and below it there is now a row with both buttons. Before, "Previous" was only above and "Next" only below. |

### Story 20.7: reader-defined word levels

Settings has a "Word levels" section. Between unknown and known the reader can have zero to four levels; each level has a name, a colour (eight suggested ones, or any colour from the browser's picker) and a style (underline, highlight or coloured text). A tap moves a word through the levels in the reader's order. The names appear in the counts, the vocabulary filters and badges, the popup, review and Help.

| Point | Result |
|---|---|
| Default configuration | Pixel-identical to before on every reading, popup, review, vocabulary, Japanese and Arabic screen (light scheme; the other schemes were not compared). |
| Marks take no room | Still a text decoration, a background or a text colour; a browser test checks this with four levels and all three styles. |
| Saved words | Levels are stored as ids 1 to 5. A word whose level the reader has removed from the configuration is shown as the nearest lower level, never as known. |
| Removing a level | Asks where its words go, moves them in every language, and offers one undo. |
| Backup | The configuration is part of the settings in a backup. |
| Mark known | Changes only unknown words; words at any reader level are kept. |
| Suggested colours | Text reaches about 5.4 to 1 or more on the page in light and sepia and 6.7 to 1 or more in dark. A custom colour that is hard to read as text gets a warning with its ratio. |

Known weak points: two levels with the same style differ only by hue, which is hard to see between two thin lines; with six levels on a 1280 px screen review's key hints are cut short; the Settings section is long on a phone (one card per level). All its text is placeholder text for the writer, listed in [interface-text.md](interface-text.md).

### Story 20.6: checks after sprints 19 and 20

996 unit tests and 30 browser tests pass. The browser tests found one defect in the new chapter-button rows: after a reload the page came back about 57 px off, because the rows appeared after the position was set. The rows now take their room before the position is set. The five readers were not asked again in this round.


## Story 22.1 result: practice with cards (2026-11-26)

Built as planned, as a prototype. **Practice** at the bottom of the vocabulary panel opens a dialog that fills the screen on a phone. The first screen picks the levels (every level between Unknown and Known at first; Unknown is not offered, as unknown words are not saved) and gives the number due. A card shows the word, its reading from the word analyser, and a sentence with the word marked; the other side has the definitions as the popup lists them. Meaning first shows the definitions with the word blanked out in them and in the sentence. Space or Enter reveals, 1 is "did not know", 2 "knew it", Escape closes. A card whose word has no definition, or whose lookup failed, offers Skip (and Try again when offline) and is not scheduled.

| Point | Result |
|---|---|
| Scheduling | Five boxes, due after 1, 3, 7, 16 and 35 days; a miss goes back to the first box. A missed word comes again three cards later in the same session. Only a word's first answer in a session moves it, so a word missed and then known on its second showing stays missed and comes first in the next session. `src/practice/schedule.ts`, pure, time passed in. |
| Storage | localStorage key `hilight-practice`: per language, per word, `{ "box": 0-5, "due": <ms>, "missed": true }` (missed only when set). Through `readStored` and `writeStored`, so without storage it works until the page is closed. Records of words no longer saved are ignored, and dropped when a session starts. Not in the backup. |
| Sentence | The chapter on screen, when the word is in it, else the sentence of the word's last lookup. |
| Settings | Settings → Practice: direction (word first, meaning first, mixed, which alternates card by card), sentence on or off, cards per session (10, 20, 30 or 50; 20 at first), and "Answers change levels" (off at first; when on, knowing a word in the last box marks it Known, and nothing else changes a level). |
| Tests | 16 unit tests for the schedule and the store, 17 component tests (reveal, grading, the missed card's return, the end, the level picker, twenty cards, meaning first, mixed, sentence off, no definition, offline, the level setting, records of forgotten words, Escape, the settings), one browser test at 375 × 812 (a session in both directions from the vocabulary panel, a miss, the missed word first next time, buttons 44 px or taller). 1,038 unit tests and 31 browser tests pass. |
| Screens | `npm run screens -- --only practice`: start screen, card, card revealed, meaning first, end of the session, at phone and desktop size. |

Known weak points:

- For an inflected form the definitions are those of its dictionary form ("hablaba": "to speak"), so with meaning first the reader thinks of "hablar" while the card wants "hablaba"; the blank in the sentence is what tells them the form.
- The sentence is the first one in the chapter that holds the word, which can be a heading ("Capítulo uno: La casa del río").
- The level picker counts words due; the vocabulary panel's filters count saved words, so the same level shows two numbers.
- On a wide screen the dialog changes height between the start screen, the cards and the end.
- The level picker's choice is not remembered between openings; practice records and settings are not in the backup.
- The Practice button takes one more row at the bottom of the vocabulary panel on a phone, so the list shows one word fewer.
- A word whose stored level is no longer configured and is shown as unknown is not offered.
- All new text is placeholder text for the writer.

The three open questions, as far as building it answers them (no reader has used it yet):

1. Whether a correct answer should move a word toward known by itself: it stays off by default. A word reaches the last box after about two months of correct answers (1 + 3 + 7 + 16 + 35 days), so with the setting on, few words would change for a long time; with it off, a word practised to the last box still carries its Learning mark in the book. That disagreement is the reason to ask readers.
2. Whether sentences from the book spoil the answer: in the word-first direction the rest of the sentence is a clue to the meaning, which is the point of context but makes "knew it" easier to claim; in the meaning-first direction the word is blanked, and that sentence is the only thing that names the form asked for. Headings and short sentences give less away than prose. Not measured.
3. Whether practice belongs in the vocabulary panel or the toolbar: it does not use the panel's filters, search or list, and it takes two taps (Vocab, then Practice). The panel was the cheapest place for a prototype. If readers practise daily, a place in the toolbar's More menu would be one tap fewer without crowding the bar.

## Placement changes result (2026-11-26)

Built as planned under "Planned: where each function sits", with the three supplement items. All new text is placeholder text for the writer.

| Change | Result |
|---|---|
| Mark known | Out of the toolbar and out of the bottom bar's key hints. It stays on the K key, at the foot of the vocabulary panel, with its undo. |
| Text (Aa) | In Mark known's place. "Aa" in the book's typeface reads better at 20 px than a drawn icon would, so no icon was added. It opens a card under the button on wider screens and a sheet at the bottom of a phone screen (above the toolbar when the toolbar is at the bottom), with text size, colour scheme and line spacing, the same controls and settings as in Settings (now in `AppearanceControls.tsx`). No backdrop; Escape, a click outside or the button closes it. |
| Bottom bar | Each count opens the vocabulary panel at its level, the saved count at All, the position opens Contents. They look as before; on a touch screen each answers over 44 px without a taller bar. The panel's level filter is now a signal in `state.ts`. |
| Book language | Only in Settings, under "This book", which comes first while a book is open. Changing it works as before. |
| Start screen | "Vocabulary" and "Practice" links. Without a book the panel leaves out "In this book" and the Mark known button; practice uses the stored language. |
| Backup reminder | After 200 words saved or changed since the last backup, one message with "Back up". Kept in localStorage (`hilight-backup-reminder`); not while a dialog is open or during review; a backup starts the count again. Marking a chapter known reaches 200 at once. |
| Review filter | "All words" before the exit cross, boxed while on (the A key). With six levels at 375 px the first row still fits; the chapter name is cut to its first letter. |
| Name search | The vocabulary panel's "Find names in this book" runs the search there with its progress; the result ("Check 3 likely names") opens Settings → Word corrections, which shows the same search. Without the Chinese word data it opens Settings as before. |
| Practice settings | A "Practice settings" link on the practice start screen opens Settings at Practice; closing Settings goes back to practice. |

1,063 unit tests and 35 browser tests pass.

Open points: the saved count opens the panel with "In this book" on, so it lists the book's words rather than the saved list; the touch area of a count reaches about 15 px into the page above the bar; the name search now goes on when Settings is closed, where before closing Settings stopped it.

## Keyboard marking result (2026-11-26)

Built as planned under "Planned: mark a word from the keyboard while its definition is open". All new text is placeholder text for the writer.

| Story | Result |
|---|---|
| P.1 | With the popup open, a digit sets the word's level through the same call as the popup's status buttons (no undo message, as with the buttons) and closes the popup; the page does not move. The digits follow the reader's levels in order, as review's grades do; a digit beyond the last level does nothing. Escape closes without marking. A name or grammar word ignores digits, and digits typed into "Fix this word" still type. |
| P.2 | N or the forward arrow opens the next word after the popup's word that review would stop at (with review's "All words" setting); P or the back arrow the previous one. In right-to-left text the arrows are mirrored; in vertical text the left arrow and the down arrow go forward. The walk stays inside the chapter of the popup's word: at its end the popup says there is no next word, and the chapter does not change. |
| P.3 | Shift with a digit marks the word, waits for the level to be stored, then does what N does. The digit is read from the key's place (Digit1 to Digit6, or the number pad with Num Lock on), so it works whatever character the layout puts on the shifted key. |
| P.4 | When the next word is not on screen (any part of it inside the reader's box, the test review starts from), the popup stays and says the word is further down (or up; left or right in vertical text). The same key again closes the popup, scrolls the word to the middle of the screen and opens its definition once the scroll has stopped. Any other key, or a click, forgets the waiting step. |
| P.5 | Help has a "Definition" section beside Reading, Review and General, from the same shortcut table. The popup shows a line of key chips under the status buttons ("1–3 mark · N next · P previous"), hidden on touch screens as the practice card's chips are. |

Code: `src/app/popup-keys.ts` (new) handles the keys and is called from `handleKeydown` before the rules that close the popup; the reader gained `wordBeside`, which finds the neighbouring word in the chapter and says whether it is on screen.

1,080 unit tests and 36 browser tests pass (17 and 1 new).

Open points:

- On a phone the sheet covers the lower half of the reader, but a word under it still counts as on screen, so N opens it at once and the sheet then scrolls it up into view. Phones seldom have keyboards; a test against the room above the sheet would fix it.
- During review, with the popup open, N and the arrows now open the next word's definition instead of closing the popup; review's focus stays where it was.
- The line about the next word makes the card one or two lines taller. Clearing it on the press of a button would move the sheet's buttons under the finger, so it is cleared on the click instead.

## Story 23.1 result: every wait measured (2026-11-26)

Measured by `npm run e2e -- waits` (26 tests; medians of three runs) on a 375x812 page with the processor slowed four times and a slow 4G connection, and on a 1280x800 page at full speed. "Feedback" is the first frame that answers the action in any way; "done" is the first frame with the final content. Times in ms.

| Wait (phone, slowed) | Feedback | Done | What shows meanwhile |
|---|---|---|---|
| First visit ever, nothing cached | 2232 | 2207 | Blank for about 2 s, then the whole start screen at once |
| Start with a stored book (later visits) | 76 | 151 | The start screen flashes for about 45 ms, and the page moves 61 px when the header goes |
| Open a small book | 116 | 116 | The start screen, then the text |
| Open a book whose first section has 30,000 words | 1960 | 1960 | The start screen stays 1.8 s with no sign of work |
| Chapter change, small chapter | 77 to 95 | same | The old chapter, then the new one |
| Chapter change into a 30,000-word section | 2253 to 2266 | same | The old chapter frozen for 2.2 s; no frame is drawn, so no spinner or pressed state can show |
| Definition (dictionary answering after 800 ms) | 40 | 872 | "Looking up…", then the sheet grows by 53 px |
| Settings, Help, Text sheet, vocabulary panel, first open with a book open | 72 to 108 | same | Complete at once; their code had been fetched in the background |
| Practice from the start screen, first open | 928 | 928 | Nothing for 0.9 s, then the dialog |
| Vocabulary panel on the 30,000-word section | 227 | 306 | The frame, then 308 words; the page shifts 260 px |
| Mark known on the 30,000-word section | 508 | 508 | Nothing for 0.45 s, then marks and message together |
| Import 2,000 words | 155 | 155 | A message |
| Offline, later visits, with and without a stored book | 76 to 80 | 83 to 138 | As online |
| Lookup while offline | 51 | 65 | The "could not connect" message with Try again |

On the desktop at full speed everything is under 60 ms except a chapter change into the 30,000-word section, which freezes the page for 538 ms.

What this says about the sprint's stories:

- The long waits are all one thing: marking a very long section's words blocks the page in one piece (2.2 s on the slowed phone). No spinner can show, because no frame is drawn. Story 23.3 therefore has to split that work into slices, with a frame between them; delaying a spinner would change nothing.
- The first visit is 2.2 s of blank page on slow 4G. Story 23.2's frame at first paint addresses it; later visits come from the cache in under 100 ms.
- The start screen flashing before a stored book (story 23.2) and the popup growing by 53 px (story 23.5) are confirmed, and small.
- Dialog code is already fetched in the background once a book is open. The exception is Practice opened from the start screen (0.9 s): story 23.6 shrinks to that case.
- A second press of Mark known during the wait made no second message. Whether it was ignored or merged could not be told (story 23.4).
- Not measured: a real font swap (fonts are stubbed in the tests), a restore from a full backup file, and a real phone.

## Focus after closing a dialog (2026-11-26)

Seen by the owner: after practice was closed with Escape, Tab moved along the toolbar and did not start review. The shortcuts leave Tab, Enter and Space to a button "reached from the keyboard", and focus handed back to the Vocab button by the closing dialog counted as that. Now only a control the reader walked to with Tab counts (and the same control again when something opened from it closes). Escape on such a control, with nothing open, gives focus back to the page.


## Sprint 23, lookups part: result (2026-11-26)

Stories 23.5, 23.6, 23.8 and 23.9. Measured with `npm run e2e -- waits lookups` on the slowed phone (4x slower processor, slow 4G, dictionary delayed 800 ms where the row says so). All new text is placeholder text for the writer.

| Row | Before | After |
|---|---|---|
| 5 definition popup, dictionary delayed 800 ms | feedback 47 ms, done 880 ms; the sheet grows 219 to 272 px (53 px) | feedback 54 ms, done 884 ms; the sheet goes from 298 to 272 px (26 px, one line) |
| 6e Practice from the start screen, first open | nothing for 910 ms, then the dialog | the dialog's frame at 68 ms, the dialog at 853 ms |
| 10c lookup while offline | 48 ms, "Could not connect" | 44 ms, the same line, and one offline notice per offline period |
| Fetch-ahead target: a word on screen for more than 5 s | (no fetch-ahead) | 25 ms from the end of the long-press hold to the definition |

| Story | Result |
|---|---|
| 23.5 | The popup, the vocabulary detail and the practice card show grey bars in the room of a headword and three definition lines, in the entry's own classes, so the room matches a typical entry. The bars appear after 150 ms and pulse slowly; with reduced motion they do not pulse. A screen reader hears "Looking up…" (popup, card) or "Loading definition…" (vocabulary). An entry the session has already read or stored is shown in the first frame, without bars: lookups now keep a memory of entries (`src/dictionary/definition-memory.ts`, at most 1,000). |
| 23.8 | After 5 s without an answer the popup says "The dictionary is slow to answer." with Keep waiting and Stop. Stop shows the existing slow-answer message with Try again; Keep waiting lets the request run, and when its 8-second limit ends it (fetch-json.ts) it is tried once more by itself. Whether the dictionary can be reached is kept in `src/dictionary/network.ts`: the browser's online state and events, overruled by a request that fails to connect and set back by any answer. Going offline shows one notice, taken away when the connection is back; each failed lookup keeps its own quiet line in the popup. |
| 23.6 | Settings, Help and Practice show their frame (title bar and close button, bars in the body) while their code is fetched (`lazy.tsx`, `frame` option; two one-line changes in `App.tsx`). The code is also fetched at the first idle moment after the page loads, on the start screen too, where the browser has `requestIdleCallback`. |
| 23.9 | `src/dictionary/fetch-ahead.ts` (pure, 15 unit tests) and `fetch-ahead-page.ts` (the page). Words on screen that review would stop at, in reading order, skipping cached words and words not found earlier in the session; two lookups at once; only after the page has been still for 1.5 s; none while scrolling, while the reader's own lookup runs (its running lookups are cancelled), while the tab is hidden, offline or with data saver on; cancelled on a chapter change; 12 words per page, 300 requests per session, 60 s pause after a failed request. Words are read from the `.hl-word` spans in the book's shadow root and read again when spans are added, so words marked late are picked up. Settings > Dictionary > "Look up words ahead": Off, On Wi-Fi (default), Always; in the backup as `fetchAhead`. Translated sentences were already kept for the session; the memory now keeps at most 200. |

On the Spanish test book's first phone screen, fetch-ahead looked up 12 words with 23 requests (a word with no entry costs two), never more than two requests at once.

Open points:

- "On Wi-Fi" follows the kind of connection where the browser gives it (Chrome on Android). Desktop Chrome gives only the speed, so there it means "on a fast connection"; Chrome calls the slowed test connection "3g", so the target was measured with the setting on Always. Safari and Firefox give neither, and On Wi-Fi works as Always; the setting's hint says which applies.
- In the target measurement the press came about 10 s after the page settled: "casa" was asked for within 6 s, and the test waits until the answer is in. On a slow connection only the first few words of a screen are ready after 5 s, because a word with no entry costs two requests one after the other.
- The popup's room is that of a typical entry; a long entry still grows the card, and an entry with one short definition shrinks it by up to two lines.
- The frame and the dialog are two dialog elements, so the dialog is replaced when its code arrives; focus goes back to the close button.
- Practice cards and the vocabulary detail do not offer Keep waiting or Stop; they show their own failure line as before.

## Sprint 23, reader part: result (2026-11-27)

Stories 23.2 (start), 23.3 (opening a book and changing chapter) and the reader's half of 23.4 (Mark known and chapter buttons pressed twice).

### Where the time went

Measured with timing marks in the reader and a browser trace, on large.epub's 30,000-word section, processor slowed four times. Before the change one task took 2.7 s:

| Work | Slowed 4× | Full speed |
|---|---|---|
| Reading the section from the file (unzip, parse, DOMPurify) | 70 ms | 20 ms |
| Inserting the HTML and reading the book's styles (`probeBookStyles`) | 1,460 ms | 465 ms |
| Wrapping the words: finding blocks 4, splitting into words 50 to 60, making spans 190 to 230, putting them in the page 305 to 315 | 590 ms | 140 to 190 ms |
| Style for the 30,000 new spans | 220 ms | 50 to 75 ms |
| Layout | 170 to 235 ms | 45 to 60 ms |
| Words, parts and counts (`divide`) | 40 ms | 15 ms |
| Drawing the frame | 120 ms | 40 ms |

The style probe was most of it: it marked each paragraph while reading the next one's margins, and a margin's computed value needs a layout, so the whole section was laid out once per marked paragraph. It now reads every element first and marks after, and costs 67 ms once (slowed).

### What changed

- **A chapter is shown first, its words marked after** (`src/reader/reader.ts`, `markWords`). A word's mark takes no room, so the text is inserted unmarked, put at its place, and the blocks on screen plus a screen's worth either side are marked before the browser draws it. The other blocks are marked in slices (`src/reader/slices.ts`), those after the screen first. A section under about 3,000 words (20,000 characters of HTML) is marked at once, before its place is set, as before.
- **Slices**: 12 ms of work, then a yield (`scheduler.yield`, else `scheduler.postTask`, else a `MessageChannel` message, else `setTimeout`); after 40 ms without a frame the next slice waits for one, because a yield alone let the work run ahead of the drawing. A large level change (Mark known: 25,000 spans) is painted 1,000 spans per frame, since there the cost is the style work the change causes.
- **Feedback**: the page on screen dims at once; the spinner and the step appear only after 200 ms (CSS delay), so a chapter change under 200 ms shows no spinner. The reader waits until the dimmed page has been drawn before it starts, and lets a frame through between reading a long section and showing it. A "Next chapter" button stays coloured while its chapter loads.
- **Cancelling**: each navigation stops the marking and repainting of the section before it; closing the book and changing the language do too.
- **Opening a book**: the reading screen comes at once, with the steps "Unpacking the book…" and "Reading the chapter…"; once the first screen is shown, a line along the top fills while the rest is marked, with "Marking words…" under its end, from 200 ms on.
- **Start (23.2)**: `index.html` has a frame that paints before the script: the start screen's header, or, when a book was open at the end of the last visit, the reading screen's bars with that book's title and "Unpacking the book…". The title is kept in localStorage (`hilight-last-title`). The app then shows the same, so the start screen is never shown to a reader who had a book open. A reload that finds the book gone, or unreadable, forgets the title and shows the start screen.
- **Pressed twice (23.4)**: a second Mark known while one is working does nothing; "Marking words as known…" shows when the work takes over 60 ms. A second Next or Previous while a chapter loads does nothing; a chapter picked in the contents meanwhile replaces it.
- A race found on the way: a book opened while the app was still looking for the stored one had its kept title wiped when the look found nothing. Fixed; a unit test covers it.

### Who reads the word spans while marking runs

| Caller | While marking |
|---|---|
| Counts in the bottom bar, the part's label | No counts until marking ends; the label is the section's when it is one part |
| Review (Tab, ▶ Review), review crossing into the next section | Finishes the marking at once, then starts |
| Popup keys N / P / Shift+digit (`wordBeside`) | Finishes the marking at once, then looks |
| Mark known | Waits for the marking, reads the words in slices, then marks |
| A level change (tap, popup) | Painted on the spans made so far; spans made later get the new level when they are made |
| Vocabulary "In this book" | Reads the book file, not the spans: not affected |
| Practice sentence from the shown section | Finds the word if its block is marked, else uses the last lookup's sentence |
| Fetch ahead (other half of the sprint) | Reads the spans on screen, which are marked first, and reads again when spans are added |
| Browser tests | `busy()` is true while loading or marking (`data-hl-busy`) |

### Before and after

Waits test, phone profile (375 × 812, processor slowed four times, slow 4G) unless marked desktop; ms. "Before" is the median of three runs before any change. "After" is the median of the runs listed below them; the machine was shared with another agent's test runs and its load varied (load average 2 to 36), so the after numbers carry more noise than the before numbers.

| Wait | Before: feedback / first screen / done | After: feedback / first screen / done | Longest gap between frames, before → after |
|---|---|---|---|
| 1 First visit, nothing cached | 2,212 / – / 2,185 | 1,028 to 1,068 (the frame) / – / 2,333 to 2,412 | 106 → 158 to 224 |
| 2 Start with a stored book | 76 / – / 145 (61 px shift) | 86 to 120 / – / 253 to 351 (0 px shift) | 29 → 45 to 58 |
| 2 desktop | 48 / – / 60 (57 px shift) | 32 to 60 / – / 66 to 141 (0 px) | 18 → 19 to 24 |
| 3c Open a book whose first section has 30,000 words | 1,905 / 1,905 / 1,905 | 25 / 455 / 1,456 | 1,716 → 199 |
| 4a / 4b Small chapter change | 91 / 79 | 80 / 75 (done 147 / 125, no spinner) | 37 → 34 |
| 4c 30,000-word section via Contents | 2,203 / 2,203 / 2,203 | 83 / 398 / 1,413 | 2,144 → 157 |
| 4d the same via Next chapter | 2,190 / 2,190 / 2,190 | 77 / 390 / 1,354 | 2,138 → 148 |
| 4c desktop | 530 / 530 / 530 | 34 / 263 / 341 | 525 → 126 |
| 8 Mark known, 30,000 words | 497 / – / 497 | 78 to 167 (the "working" message) / – / 150 to 200 for the message with Undo, 365 to 647 until every span is painted | 368 → 53 to 151 |

"First screen" is the first frame with the section's first words on screen marked; "done" is every word marked. After runs: three targeted runs for the long sections, four for the start; Mark known alone after its last change.

Against the targets: feedback under 100 ms for 4c, 4d and 3c is met; the first screen under 500 ms is met (390 to 455 ms); the longest gap under 200 ms is met for 4c and 4d and just met for 3c (199 ms). The floor is two pieces of work that cannot be split without changing the epub reader or the layout: reading and sanitising the section (70 ms slowed, in `src/epub/`) and the first style and layout of 30,000 words of unmarked text with the screenful marked (130 to 140 ms slowed). `content-visibility: auto` would cut the layout but makes the height of the section an estimate, which breaks restoring a place by fraction; it was not used.

The start with a stored book now takes longer to its last frame on the slowed phone (145 → 253 to 351 ms), but shows the title from the first paint and nothing moves; the first visit paints the frame at about 1 s instead of 2.2 s. That 1 s is the stylesheet: it still blocks the first paint, and moving it would need a change to the build (`vite.config.ts`), which this sprint did not make.

### Browser tests

New: `large:largeSectionShowsInSlices` (the old chapter stays dimmed, the first screen is marked before the rest, frames keep coming, and a reload half-way down the section comes back within 30 px) and `storage:reloadShowsTheBookNotTheStartScreen`. Two margin taps moved from 4 px to 12 px inside the edge (`storage`, `reading:pagingByMarginTaps`): with the reading screen shown before the text arrives, the scroller's overlay scrollbar shows for a moment after the text is put in, and in the test browser it takes a tap in the outer few pixels. The waits test records the first screenful of the long section as its "frame".

### Open

- One more waits run on the final build gave the same picture (3c 25 / 440 / 1,492, gap 198; 4c 82 / 394 / 1,731, gap 147), except 4d once at 658 ms to the first screen with a 316 ms gap, and Mark known's first frame at 167 ms; these vary from run to run on this machine.
- The last full browser run: 63 passed, 4 failed, all four by the stop described next (`keyboard:keyboardDialogFocus`, `reading:uploadScreenThenBook`, `waits:phone4Chapters`, `waits:phone9Restore`); no assertion failed.
- In the full runs of this sprint, single browser tests stopped for about 15 minutes each (the test times out at 90 s, then closing its tab waits): different tests in each run, among them tests that never open a long section or any book (`waits:phone1ColdStart`, `keyboard:keyboardDialogFocus`, `reading:uploadScreenThenBook`). Run alone, each passed. This did not happen in the three runs before the sprint's changes, from either half. The cause was not found.
- Wording to review: "Unpacking the book…", "Reading the chapter…", "Marking words…", "Marking words as known…".

## Sprint 23 checked together (2026-11-28)

1,137 unit tests and 67 browser tests pass on the two halves together. Full browser runs on 2026-11-27 had single tests stop for about fifteen minutes each, a different test each time. A debugger attached to such a run found Chrome's own "About Chrome" page open in the test browser, and Chrome's updater process restarting in the same rhythm (Chrome 158 with an update to 159 waiting). With the updater no longer running, a full run took 132 s with no stop. The cause was the browser updating itself, not the app. Story 23.7 (sizes between phone and desktop) is still to do.


## Phrase selection, sprint A: result (2026-11-28)

Stories A.1 to A.3 of `docs/phrase-selection-plan.md`, with the gesture decided together with the planned level ring (R.1 above). The plan now holds the table of gestures and what was decided per story.

### The gesture

A phrase starts with a drag that begins on a word and moves more than 10 px before the 500 ms hold time is up. A finger or pen selects when it moves mostly along the line, and the page scrolls when it moves mostly across; in vertical text the two swap. A mouse selects in any direction. A press held still still defines the word, and "hold, then slide" stays free for the ring. The browser is told to scroll the text only across the lines (`touch-action: pan-y pinch-zoom`, `pan-x` in vertical text, in `book-words.css`); without that, Chrome took a sideways drag for itself and cancelled it, so no phrase was selected. The book text already had `user-select: none`, so neither a mouse drag nor a held finger starts the browser's own text selection.

The other way tried in the touch emulation, a tap on a second word while the first word's definition is open, also worked (a three-word phrase in about 1 s, against about 0.5 s for the drag, both at the tests' pace), and the end of the first paragraph was still above the sheet. It was not chosen because it changes what a tap on the page means while the popup is open: today such a tap closes the popup, and with this way it would extend instead. Its keyboard and mouse parts were kept: Shift+click, and Shift with the forward or back arrow.

### What was built

- `src/reader/gestures.ts`: `classifyDrag` (pure) and the drag in the word gestures: `onSelect(from, to, done)` while the pointer moves and when it lifts, `onSelectCancel` when the browser takes the drag (or a second finger comes), `onExtend` for Shift+click. The click that ends a drag changes nothing. `reader.ts` passes these through.
- `src/phrases/selection.ts`: the phrase (one block, at most 12 words, counted from the word it started on; a word cut by markup counts once), its text as printed, its tint on the page (`.hl-phrase`, the sentence's tint), and the state shared by the sheet and the definition popup ("viewing" a word, Back).
- `src/app/components/PhraseSheet.tsx`: the sheet's body. `DefinitionPopup.tsx` draws it on the same surface (bottom sheet with two heights on a phone, card on wider screens), placed next to the phrase, closed the same ways. `SentenceTranslation.tsx` takes a `phrase` text and then translates at once without its button; the routes and the download question are unchanged.
- Keys: `handlePhraseKey` in `popup-keys.ts`, Shift with the arrow that points the way the text runs (left in right-to-left and vertical text; down and up along a column). Back to one word, that word's definition opens again. Listed in Help and in the shortcut table.

### Tests

- Unit: `tests/phrase-gestures.test.ts` (tap, hold, drag along the line, drag across it, a gap between words, vertical text, mouse, cancel, Shift+click) and `tests/phrase-sheet.test.tsx` (the 12-word and one-block limits and their messages, translation done, the download question, the link, the lines with their meanings, two lookups at most at once, eight lines then "2 more words", opening a word and going back, closing, Shift+arrow growing and shrinking).
- Browser (`e2e/phrases.e2e.mjs`): at phone size with touch, three words dragged over give a sheet with three lines and no scroll; a finger moving up from a word scrolls the page by more than 100 px and selects nothing, and then a tap still changes a word and a long press still defines one; Arabic selects in reading order; vertical Japanese selects down a column and scrolls sideways. On a desktop, a mouse drag, a line opened and Back, Escape, a click, a held press, Shift+arrow and Shift+click.
- Screens: a `phrases` scene (`70-phrase-sheet`, `71-phrase-word`), looked at in light at phone and desktop size.
- Counts: 1,165 unit tests pass (28 new). The full browser run: 72 of 73 passed, with the five new tests and one new test from the work on in-between sizes done at the same time; `storage:reloadShowsTheBookNotTheStartScreen` failed once ("the book's title showed before its text") and passed twice when run alone.

### Open

- Touch is proven only in Chrome's touch emulation. On a real phone: whether Safari on iOS honours `pan-y` the same way for a drag that starts sideways; whether a slightly sideways scroll start now selects words more often than readers expect; and whether a reader zoomed in by pinching misses sideways panning on the text, which `pan-y` turns off there.
- The tint is the sentence's background colour. On a word with a tint level (learning) it shows only above the tint, and it does not cover the spaces between words.
- A long press inside the phrase does not offer the phrase (sprint C). No scrolling while dragging near the screen's edge.
- In the headless test browser, the browser translator says the pair can be downloaded but never finishes, so the screenshots show "Getting Spanish to English ready: 0%".
- Wording to review (placeholders): the sheet's name "Phrase: …", "Expand phrase", "Close phrase", "A phrase can have up to 12 words.", "A phrase stays within one paragraph.", "Open the phrase in Google Translate", "N more words", "No definition found" and "Could not look this word up" on a line, "← Back to the phrase", Help's "Slide along the line from a word" with its description, and the shortcut "Add the next / previous word, to translate a phrase".

## Story 23.7 result: sizes between phone and desktop (2026-11-28)

Captured at 667 × 375 (phone on its side), 768 × 1024, 900 × 700 and 1024 × 768 with `npm run screens -- --sizes phone-landscape,tablet,desktop-narrow,desktop-1024` (not part of the default run; the first and the last two use the desktop's scenes, the first the phone's). The Aa sheet, popups, Settings, Help, Practice, the panels and vertical Japanese were looked at at 667 and 768; 900 and 1024 were looked at for reading, review, the popup and the reference pane. Every in-between rule is in the new `src/styles/sizes.css`, which lists the breakpoints at its top and in `docs/design.md`.

| Size | Found | Changed |
|---|---|---|
| 667 × 375 | Review bar: the controls ran past the right edge ("Next" cut off) and the chapter position was printed over "Previous" and "Definition"; with six levels the bar scrolled sideways by 346 px | Review's grades and moves take their own row under the counts from 601 px up (about 1100 px with three or four levels, 1400 px with five or six) |
| 667 × 375 | Bottom bar's key hints cut in the middle ("? h…") | Hints are left out under 720 px (under 1000 px with more than three levels) |
| 667 × 375 | Start screen: "Open an epub" half below the edge | Less space above the column when the window is under 500 px high |
| 667 × 375 | Vocabulary panel: search, filters and the footer left room for two list rows | Under 500 px high the search and filters scroll with the list; under 320 px (keyboard open) the footer is left out |
| 667 × 375 | Settings, Help, Practice, Contents, the Aa card, the toolbar | Nothing: the dialogs scroll inside with the close button in the header; the toolbar title is cut short ("El reloj de la …") as designed |
| 768 × 1024 | Review bar as above (three levels: position over the moves; six levels: grades past the right edge) | Same rule |
| 768 × 1024 | Reference pane open: the book's column is 384 px wide and justified, so a heading and lines spread into gaps ("Capítulo        uno:") | With the pane open and a window under 1024 px the text is ragged (`--book-narrow-align`, `sizes.css`, read in `book-theme.css`). The pane stays from 601 px |
| 768 × 1024 | Settings is a 480 px card in the middle (not edge to edge); the popup is a card; the vocabulary panel is 340 px at the right | Nothing |
| 900 × 700, 1024 × 768 | Same review overflow; with six levels the hints were cut by 6 px at 900 px | Same rules |
| 1280 × 800, six levels | In review "Next" touched the chapter position (7 px gap) | Same rule, up to 1399 px: this one screen changed on purpose |
| 1440 to 1699 px, five or six levels | Measured, not captured: the levels' names beside the counts overlap the controls | In review the names are left out up to 1699 px, as they are under 1440 |

The definition popup: unchanged. It is a sheet under 600 px wide and a card from 600 px, whatever the height. At 667 × 375 a full-width sheet would cover half the screen and, pulled up, 90 %; the card is at most 360 px wide and 60 % of the height and sits beside the word, so the text beside it stays readable. The new test checks that it leaves a third of the page at 667 × 375 and 768 × 1024. The focus-mode exit button was looked at: it lies over the last word of the text's first line at every size (a faint button that takes no room, by design); not changed.

With the keyboard open on a phone on its side (emulated 667 × 200, taken by resizing the window): the vocabulary search stays in view and the list has room after the footer is dropped. In "Fix this word" the popup is 115 px high, and its input lies 400 px down inside the popup's own scroll area; the browser scrolls it into view when it is tapped, but the first thing seen is "No definition found" and "This is a name". Not changed.

Test: `layout:sizesBetweenPhoneAndDesktop` (at 667 × 375 and 768 × 1024, three and six levels: toolbar and bottom bar do not scroll sideways, no control reaches past the window or overlaps another, in reading and in review; the close button and the body of Settings and Help are inside the window; the popup is at most two thirds of the height). It fails on the old styles at its first check and passes now. The test removes the six-level setting from storage at its end: left behind, it made the next file's phone test (`phrases:phoneScrollTapAndHoldStillWork`) fail, which means `ctx.newPage` does not clear `hilight-levels` between tests.

Pixels, before and after on a copy of the committed source (the other work in progress could not be built at the time): at 375 × 812 and 1280 × 800 every capture is identical except `desktop/53-levels-six-review` (the intended change above) and a few that differ between any two runs without a change (`desktop/04`, `10`, `20`, `phone/13`, `23`, `40`, `52`, `55`, `66`: a spinner, the random words tapped, a toast's timing).

Not captured or not looked at: Practice's card screens (the scene could not reach the first card at any size, also before the change), the review popup at 667, the popup-key hints, the phrase sheet, Chinese (no book), the reference pane at 667 (the scene is for the desktop; the pane shows from 601 px, so a phone on its side gets two columns of about 330 px, not looked at), Arabic and vertical Japanese at 900 and 1024, Help at 768, the start screen at 768 and above.

Labels that do not fit: the chapter name beside the position at 768 with the reference pane open ("L… · 0%"), and "Mark unknown words in this chapter as known", which takes two lines in the vocabulary panel's 340 px at every size. Not shortened.

Tests: `tsc` clean; 1,165 unit tests pass; 73 browser tests pass (67 before, one new, five from the phrase work in progress).

## One word-by-word mode, and saved phrases: result (2026-11-30)

Built side by side by two agents on separate files and checked together: type check clean, 1,154 unit tests, 82 browser tests (165 s). The unit count is lower than before (1,165) because the review session's and review bar's tests were deleted with the code; their cases moved into `tests/popup-keys.test.tsx` and `tests/reader.test.ts`. One unit run in four printed an unhandled error attributed to `tests/storage-failure.test.tsx` with all tests passing; it did not recur in three further runs or when the file ran alone. Not explained.

### The word mode (stories W.1 to W.7)

| Story | State | What was decided |
|---|---|---|
| W.1 | Done | Review's session, bar, outline-only state and styles are removed (`src/reader/review.ts`, `ReviewBar.tsx` deleted; new `src/app/word-mode.ts`, `src/reader/word-stops.ts`). The mode is "a word's definition is open". Review and Tab start at the word last tapped if it is on screen, otherwise at the first not-known word on screen. Levels, Previous, "All words", Next and close are in the popup. No compact popup. |
| W.2 | Done | Ends on Escape, the close button, or a tap on the page outside a word. Other keys do nothing; scrolling no longer closes the popup. A tap or long press on another word moves the mode there without changing that word's level. "This is a name" (button or I) marks and moves on. "Fix this word" keeps the mode on the same place in the text. |
| W.3 | Done | N, P and the arrows along the text; the other arrow pair by line (by column in vertical text). A chapter's edge says so and one more press crosses. "Stop on every word" under `hilight-word-mode-all-words` (popup toggle, A, Settings). A next word off screen is scrolled to at once; only crossing a chapter asks. |
| W.4 | Done | A digit marks and stays; Shift+digit marks and moves; setting `hilight-word-mode-move-on` makes plain digits and the level buttons move on; Space repeats the last level and moves on. |
| W.5 | Done | Shift+arrow extends to a phrase and S takes the sentence, both through sprint A's selection and sheet (12 words, one paragraph). |
| W.6 | In part | Previous and Next in the sheet; the focused word stays above the sheet (browser test over 45 words). A sideways swipe on the sheet's handle steps too, untested. |
| W.7 | Done | Help, shortcut table, bottom bar hint, toolbar tooltip and Settings describe one mode in placeholder text. |

Open: the handle swipe and everything touch on a real phone; undoing a correction from its toast does not move the open popup to the word's new span; on desktop a word under the popup card cannot be pressed; a crossing into a section with no word to stop at ends the mode; the two new settings are not in the backup.

### Saved phrases (sprint B)

B.1 to B.4 done; details in `docs/phrase-selection-plan.md`. Phrases live in a new database, `hilight-phrases` v1; `hilight-vocab` and `hilight-library` are unchanged (`src/vocab/db.ts` only exports its `open()` helper for reuse). A new storage-problem kind, `phrases-not-saved`, has its own message. A backup without phrases still imports.

Open: the undo toast is hidden under the sheet (the inline Undo line is what shows); keeping the translation when saving has no browser test (no translator in headless Chrome); a phrase opened from the panel has no word lines and does not scroll the book to it; the pressed Words / Phrases button has low contrast (for the element review); dark theme and desktop width not looked at.

Fixed when the two were put together: the Words / Phrases switch shared the level filter buttons' class, so two placement tests found "Words" pressed; it has its own class now.

## "Could not reopen your last book" after an update (2026-11-30)

The owner sees this message each time the live page is updated, and has to choose the file again. Not reproduced: Chrome reopens the book in every browser test that reloads. The stored record held the chosen File itself, and every save of the reading place read that record and wrote it back whole, File included, also while the page was going away for the reload. Safari keeps a stored File as a file of its own and is known to lose it in such rewrites; this is the suspected cause, not a proven one.

Changed: the book's bytes are stored once, as plain bytes, under their own key (`last-data` in `hilight-library`), and the place under `last` no longer carries the file. A record of the earlier form is still read and is moved to the new form the first time it is read. The database name, version and store are unchanged. If the message still appears after two further updates, the cause is elsewhere and the next step is to show the browser's own error text in the message.

Unchanged and questionable: when the stored book cannot be read, the app deletes it. With bytes stored this way a failed read should no longer happen for a file that opened once.

## Functions that exist twice: audit (2026-11-30)

Asked for by the owner, whose example was "Translate sentence" beside selecting a sentence as a phrase. A read-only pass over every function and every way of reaching it. Nine findings; nothing removed yet.

| Finding | What differs | Proposed |
|---|---|---|
| The mode is "Word by word" in the popup, shortcut table, bottom bar and Settings, and still "Review" on the toolbar button, in Help and in one Settings hint | Only the name | One name (the writer's); keep the button, the only touch route to "start at the top of the page" |
| Help's hand-written "Keys" line repeats part of the generated shortcut table and omits several keys | | Remove the line |
| "Translate sentence" and taking the sentence as a phrase (S) use the same translation route | S stops at 12 words; the phrase text drops opening quotes and final punctuation; S does nothing on a one-word sentence; S has no touch route; only the phrase route can save the sentence | Merge into sentence selection once four things exist: no word cap when a whole sentence is taken, the sentence text with its punctuation, a touch "Whole sentence" control (A.4, never built), a decision on saving very long phrases. Then remove the button |
| "Underline unknown words" in both the More menu and Settings | | Drop the menu item (the owner asked for this already) |
| "Stop on every word" in the popup, on A and in Settings; Text sheet and Settings sharing controls; "Find names" from Settings and the vocabulary panel; bottom-bar counts beside toolbar buttons; Tab/Enter beside arrows and N/P | Each pair serves a different situation | Keep |

No setting was found that no longer changes anything. Stale leftovers to delete: styles and comments for a removed language selector in the More menu, an unused `inWordMode` export, a `.help-review` class, and passages of `docs/interface-text.md` that still describe review mode and grade buttons.

## Forms table: research (2026-11-30)

For story F2.3. Read-only; nothing built or downloaded. Recommended: English Wiktionary through the Wiktextract export at kaikki.org (one 2.9 GB file for all languages), one file per language of forms only, built by a script in a separate data repository served by its own GitHub Pages site; definitions as a second optional file later. Estimated 1 to 3.5 MB per language compressed. Wiktionary has about 77,000 Bokmål words against Norsk ordbank's 155,000 base words (CC BY 4.0), so coverage on the owner's Norwegian book is to be measured before choosing the source for Norwegian. Forms with several base words are kept in order. Licence: CC BY-SA, with credit, licence name and share-alike; the drafted notice needs a reader who knows licences. Japanese needs no table.

## Sprint C, phrase fixes, and three side pieces: result (2026-11-30)

Checked together after merging: type check clean, 1,193 unit tests, 86 browser tests (180 s). Details of sprint C are in `docs/phrase-selection-plan.md`.

- **Scrolling during a touch selection.** A non-passive `touchmove` listener cancels the browser's scrolling while a selection is under way; a vertical swipe starting on a word still scrolls. The browser test shows the events are cancelled. Chrome did not scroll here before either, so this is not proof for Safari. The iOS simulator could not be started: this Mac has the Xcode command-line tools only, not Xcode.
- **Selection look.** One dark outline drawn over the text (`src/phrases/outline.ts`), joined across lines where the lines' boxes overlap, two boxes where they do not.
- **Saved phrases as chunks (C.1).** Recognised by dictionary forms in order within a block; drawn as one mark in the phrase's level around words and spaces, the words inside drawing none. Underline levels: one unbroken line. "No mark" levels: nothing drawn. Overlap: the longer phrase, then the earlier. A long press inside a chunk opens the phrase first. A tap on a word inside a chunk still cycles that word's own level, which is then not visible: open.
- **Timings, 30,000-word section:** show 318 → 317 ms; CPU slowed 4×, whole section 1,274 → 1,262 ms. With 20 saved phrases giving 1,961 chunks: first screen 245 ms, whole section 2,201 ms (CPU 4×).
- **C.2.** A chunk is one stop in the word mode. Practice has phrase cards (setting `hilight-practice-phrases`: after words, mixed, off), with their own records under `hilight-practice-phrase-records`. The session-end text still says "words".
- **Backup** now holds the word-mode and practice settings, the lookup history and the practice records; the newer record per word wins on restore. Not yet in it: `hilight-practice-phrases`, phrase practice records, `hilight-last-seen`.
- **Translation data** can be removed in Settings; a failed download gives its reason with "Try again" and stores nothing partial. Tested against stand-ins for the cache and the network only.
- **Audit items done:** the More menu's "Underline unknown words" and Help's duplicate key line are removed.
- **Popup inventory (D.1):** `e2e/popup-inventory.mjs` captures 37 states, 86 screenshots. Seen going wrong: on a phone the right edge of the status buttons, Previous/Next and Fix's Save is clipped whenever the sheet scrolls; with six levels on desktop the status row shows four and cuts the fifth; with four levels on a phone the empty cell of the status grid is filled grey; the lower controls fall below the fold in long states; a chapter-edge line is cut mid-sentence; a join and a saved phrase each show two undo offers (inline and toast); five button styles in one popup with differing left edges; "All words" on is barely distinguishable from off; the key line wraps to three lines; "Send it to an app on this phone" appears on desktop Chrome; low contrast for grey lines in the dark theme.

## One status for all forms of a word: the rules (F1.1)

Decided by the owner on 2026-11-30, built in sprint F1. "Dictionary form" is the form a dictionary entry gives for a printed word ("drage" for "dragen", "poder" for "podo"); a printed word's dictionary form is known once a lookup, the vocabulary panel's fetch of forms, or the lemma cache has given it.

1. **One level per word.** A level set on any form is stored on the word's dictionary form, and every printed form with that dictionary form shows it. A level never stays on a single form of a word whose dictionary form is known. (Stored as a row of the existing `words` store keyed by the dictionary form, the same shape as before. A later exception for one form could be a row on the printed form with a field saying so; none is built or written.)
2. **Unknown dictionary form.** A printed form whose dictionary form is not known keeps a level of its own, as before. When its dictionary form becomes known, the level moves to the dictionary form (rule 4).
3. **Words outside the rule.** Names, grammar words, words the reader joined, and every word of a language with word data (Japanese, Korean, Chinese) keep the rules they had: their own level. A word the reader split gives words that are ordinary words. A word the reader gave a dictionary form by hand is saved as that form, as before.
4. **Words saved before.** When a saved form's dictionary form becomes known (on opening the app, when a lookup answers, or when a backup is restored), its level moves to the dictionary form. Where the dictionary form and its forms had different levels, the level further along in the reader's order of levels wins, as when word data converts saved words. One undo is offered for all the words joined at once; it gives each of them the level furthest back among those it had. The move is written in one step: if it fails, the stored rows stay as they were and give the same levels the next time.
5. **More than one dictionary form.** A form with several dictionary forms follows the first the dictionary gives (the first line of its entry). The popup lists the others; the reader's choice is kept as a correction, and the word is then saved and looked up as that form.
6. **The popup** says which word the status belongs to when it is not the printed form ("Status of drage, shared by its forms").
7. **Counting.** Saved-word counts, the vocabulary panel's counts, practice cards and the backup count a word once, by its dictionary form. The bottom bar's level counts stay counts of occurrences on the page.

## Sprint F1 result: one status for all forms of a word (2026-11-30)

The rules are in the section above. Checked: type check clean, 1,212 unit tests, 89 browser tests. In the full browser run `layout:verticalMarginTapPagesForward` failed once (5.2 s) and passed three times alone (0.6 s): recorded as a timing flake, not explained.

- Same `words` store and row shape, no version bump. A word's level is the row keyed by its dictionary form; which printed forms belong to it comes from the existing lemma cache.
- On first load per language, each saved form whose dictionary form is known moves to it (the level further along wins, one Undo for conflicts); the write and the delete are one transaction, and a failed write leaves the old rows.
- Added after the build: before any move, the rows as first read are copied once to localStorage under `hilight-words-before-forms:{language}`. The app never reads it; it exists so the earlier state can be restored by hand.
- Marking any form repaints every known form in the same frame (browser test checks every animation frame). A dictionary form arriving later changes only `data-level`; nothing moves.
- Timings on the 30,000-word section are within run-to-run variation of before.
- Second frozen sample: `tests/fixtures/stored-format-2.json`.

Open: the popup cannot choose "the word itself" when the dictionary's first line is a form of another word; entries cached earlier offer one dictionary form until fetched again; the lookup history is not moved to the dictionary form; the bottom bar counts occurrences on the page, the vocabulary panel counts words; nothing was tried on the owner's real stored data or in Safari.

## Edge cases: tests and defects (2026-11-30)

68 new browser tests (`e2e/edge-*.e2e.mjs`, on branch `worktree-agent-a06f4c57c6b747c57`, to be merged after the popup rebuild): 58 pass, 10 record a defect. Headless Chrome only, synthetic key repeat and drag events. Restricted to behaviour that does not depend on how levels are stored.

| # | Defect | Likely place |
|---|---|---|
| 1 | Holding Space in the word mode marks and moves at every key repeat: 61 words changed by one held key | `handlePopupKey`, `src/app/popup-keys.ts`: no check of `event.repeat` |
| 2 | Holding Shift+digit does the same (65 words) | the same, digit branch |
| 3 | Crossing into a chapter with no word to stop at (pictures only, or all known) closes the popup; N and Tab then do nothing | `crossFrom` in `src/reader/reader.ts`, `cross()` in `src/app/word-mode.ts` |
| 4 | An epub with no text opens to an empty screen with no message | `openBookFile` / `showBook`, `src/app/actions.ts` |
| 5 | A file dropped while a book is open is not taken by the app (only the start screen handles drops, which says "anywhere on this page") | `UploadArea.tsx` |
| 6 | K held down shows two "Marked N words as known" messages with two Undo buttons | K in `src/app/shortcuts.ts` |
| 7 | T, V, ?, F, R pressed with the More menu open leave the menu open behind what they opened | `handleKeydown`, `Toolbar.tsx` |
| 8 | The Text sheet (opened by a click) and the word mode can be open together | the Tab rule in `shortcuts.ts` |
| 9 | The owner's case in one variant: Vocab reached with Tab, Practice opened and closed with Escape twice, then Tab goes to More and does not start the words. Opened by mouse or by a letter key, it works | `src/app/input-modality.ts`, by its written rule |

Checked and working: every surface closing by Escape, its button or a click outside, with Tab starting the words afterwards; typing in the search and dictionary-form fields; triple taps, late releases, a held N or plain digit; the word mode at the ends of a book, over empty and number-only chapters, split words, links, footnotes; resize, rotate, text size and theme with a popup open; phrase drags backwards, past the paragraph, over 12 words, across a link or picture; zero-byte, renamed, truncated and empty-zip files; a second book chosen while the first loads; a 20,000-word paragraph; reload and Back/Forward with surfaces open.

Questions for the owner: (1) after tabbing to Vocab and closing Practice, should Tab stay on the toolbar or go to the words; (2) Tab with the Text sheet open: into the sheet, start the words, or close the sheet; (3) should Contents and Vocabulary close on a click on the text; (4) a click on a word while the More menu is open both closes the menu and changes the word's level; (5) a click on a word inside a link follows the link and never changes its level; (6) two files at once: only the first opens, silently; (7) may Space and Shift+digit repeat on purpose when held; (8) should Escape leave focus mode.

Not tested: real touch, Safari, storage full or refused, two tabs, network loss mid-lookup, screen readers, 320 px width, 200 % zoom, the on-screen keyboard, a real file drop.

## Form tables built from Wiktionary's export: measurements (2026-11-30)

For stories F2.1 and F2.3. Built outside the repo (`~/hilight-data/`, script `build_forms.py`, one pass of about 112 s over the 3.08 GB export, never unpacked). All numbers measured.

| | Base words with forms | Forms | Forms with several base words | Table, gzipped |
|---|---|---|---|---|
| Spanish | 90,289 | 1,076,936 | 3.9 % | 1.37 MB |
| Norwegian Bokmål | 19,952 | 62,474 | 5.1 % | 133 kB |
| Arabic | 17,171 | 273,542 | 13 % | 709 kB |

The encoding chosen groups forms under their base word as suffix edits; it decodes with a short loop and round-trips exactly. A list of words that have no other form (grammar words such as "og", "ikke") is part of the file and matters: it adds 18 to 23 points of running words.

Coverage on the first 20,000 running words of two of the owner's books (read in place): Spanish novel 94.3 % of running words found; of the 5.7 % not found, 5.5 points are names and 0.2 are other words (invented words, verbs with two attached pronouns). Norwegian textbook 92.3 % found; 2.3 points names, 5.5 points other words: compounds ("maskinlæring"), a genitive ("verdens") and plain gaps ("intelligent", "noder", "utsagn"). Wiktionary alone is not enough for Norwegian; Norsk ordbank (14.6 MB, CC BY 4.0) is recommended as its base, with this table as a supplement. Not downloaded.

Checked lookups: podía, puedo → poder; fue → ir, ser; dio, dieron → dar; cuenta → cuenta, contar; darse → dar; dándole → dar; dárselo absent; dragen, dragene, drager → drage; gikk → gå, gange; større → stor; militærledelsen absent (compound).

For the app: a printed Arabic word must have its vowel marks stripped before the lookup (the table's keys are stripped; `normalizeWord` does not strip). Arabic coverage on a book was not measured. The licence notice is not written. Where the files are hosted is not decided.

## Norwegian with Norsk ordbank added (2026-11-30)

Norsk ordbank (Bokmål, dump of 2022-02-01, CC BY, 15 MB) was downloaded with the owner's approval and compared on the same 20,000 running words of the same Norwegian book. Measured.

| Build | Forms | Running words found | Misses that are not names | Reader's download |
|---|---|---|---|---|
| Wiktionary only | 62,474 | 92.2 % | 5.5 % | 133 kB |
| Ordbank only | 466,419 | 95.1 % | 2.9 % | 904 kB |
| Ordbank, with Wiktionary for what it lacks | 472,241 | 95.5 % | 2.6 % | 925 kB as two files |

Of what is still not found, 1.2 % of running words split into two known words (a compound fallback, which `src/dictionary/compounds.ts` already does through online lookups and could do from the table), and 0.4 % are a known word plus genitive -s ("verdens"). The rest is names, English and technical words.

Decided: ordbank as the base for Bokmål and a small Wiktionary supplement, as two files with their own licences (CC BY 4.0, CC BY-SA 4.0), joined in the browser. A draft notice exists (`~/hilight-data/NOTICE.txt`); it needs a reader who knows licences.

A problem for the order of candidates, found here: ordbank lists "dragen" and "drager" as base words of their own, so with "the form's own entry first" the form "dragen" would follow "dragen" and not "drage", the owner's own example. The order in the app must therefore prefer a base word the reader has already given a level, then the candidate with the larger family of forms, and only then the form itself.

## Planned: three sprints of testing how the app is used, with fixes (requested 2026-11-30)

From the owner: after the planned features, a few sprints of UX and UI testing and of testing how readers behave, each followed by improvements and fixes. They come after the popup rebuild, the second forms sprint, the partial phrase matches and the menus and panels alignment, so that what is tested is the app in the shape it is meant to keep.

Kinds of evidence, and what each can and cannot show: (a) test readers played by agents driving the built app in a phone-sized browser, each with a background and tasks, can show where a first-time reader gets stuck, what they misread and what they never find; they cannot show how a thumb feels or what Safari does. (b) The owner's own use, recorded on the device with their consent, shows what is actually used and how often; one person. (c) A short script the owner, or someone the owner asks, runs on a real phone covers touch, Safari and the on-screen keyboard. (d) Automatic checks (contrast, target sizes, focus order, a screen reader's reading order from the accessibility tree) cover what can be measured.

**Sprint U1: first use and the core loop (13 points)**

| Story | Points | Done when |
|---|---|---|
| U1.1 Five test readers again, on the current app at phone size and one on desktop with keyboard only: a beginner in Spanish, an intermediate reader of Norwegian, a reader of Japanese (vertical text), a reader of Arabic (right to left), and one who has never used such an app. Each gets no instructions beyond the start screen, then tasks: open a book, mark words for a page, look one up, go word by word for twenty words, save a phrase, find it again, practise, change a level's look, back up | 5 | Per reader: what they did, where they hesitated or went wrong, what they said they expected. A list of findings ranked by how many readers hit each. |
| U1.2 Time and taps for the ten most frequent actions, counted from those sessions and from the browser tests, before and after | 2 | A table; the three most expensive actions named. |
| U1.3 Fix the findings that more than one reader hit, and the cheapest of the rest | 5 | Each fix has a test; the readers who hit it are run again on that task. |
| U1.4 The texts readers misread go to the writer's list with what was misread | 1 | |

**Sprint U2: reading for a long time (12 points)**

| Story | Points | Done when |
|---|---|---|
| U2.1 A use record on the device, off by default, switched on in Settings: counts of actions (taps on words, lookups, levels set, words stepped, phrases saved, practice sessions, panels opened, undo used, errors shown), per day, kept in the browser only, never sent anywhere, with a button to save it as a file and one to delete it | 3 | The owner can read a week of their own use as a small table. |
| U2.2 Long sessions by test readers: a whole chapter read and marked at the reader's own pace, a return the next day (reload, restored place, due practice), a second book in another language, an update of the app in between | 3 | Findings about tiredness, repetition, things that get in the way the fiftieth time and not the first. |
| U2.3 Interruptions and mistakes: wrong taps and their undo, a level set by accident, a phrase saved by accident, the wrong book opened, leaving and coming back mid-lookup, the phone rotated, the sheet dragged | 2 | Every mistake has a way back within two taps, or a finding. |
| U2.4 Fixes from U2.1 to U2.3 | 4 | |

**Sprint U3: everyone and every device (12 points)**

| Story | Points | Done when |
|---|---|---|
| U3.1 Measured accessibility: contrast of every text and mark in the three colour schemes, target sizes, focus order and visible focus on every surface, names and roles in the accessibility tree, reading order of the popup and the phrase sheet, reduced motion, 200 % zoom, 320 px width | 3 | A table of failures with file and selector; none left at the level of "cannot be used". |
| U3.2 A reader using only a screen reader's view (the accessibility tree, no pixels) does the U1.1 tasks | 3 | Findings; the popup and the word-by-word mode can be used without sight, or it is written down exactly where not. |
| U3.3 A fifteen-minute script for a real phone, written for the owner or someone they ask: touch gestures (tap, hold, slide for a phrase onto the next line, sheet handle, scroll that starts sideways), Safari's Tab behaviour on a Mac, the on-screen keyboard over the note and dictionary-form fields, adding to the home screen, an update with a book open, offline use. Each step says what should happen and has a box for what did | 2 | The script exists as a page in the repo; results are entered in the report when it has been run. |
| U3.4 Fixes from U3.1 to U3.3 | 4 | |

37 points. After each sprint the findings not fixed are listed with a reason. What these sprints cannot replace: several real people reading for weeks. If the app is shared with others, U2.1's record is the cheapest way to learn from them without collecting anything from them.

## First checks in iOS Safari, in the simulator (2026-11-30)

Xcode is installed on the owner's Mac, so the iOS simulator can be driven (iPhone 16, iOS 18.2, Safari, the live page). The project's test books were copied into the simulator's Files app and opened through the app's own file chooser.

| Check | Result |
|---|---|
| The live page loads; "Open an epub" opens the system file chooser; the Spanish test book opens | Works. The chooser took a few seconds to appear the first time. |
| A phrase selected by sliding along a line and then down onto the next line | Works: "pequeña junto al / río. Cada mañana" was selected across the line break, the page did not scroll, the outline was drawn as two boxes, the phrase sheet opened. This is the fault the owner reported on their phone, with the touchmove fix in place. |
| A plain vertical swipe starting on a word | Scrolls. |
| A swipe that starts on a word and drifts sideways (about 15 % off vertical) | Scrolls; no words selected. |
| One fast swipe made straight after closing the phrase sheet | Did nothing (no scroll, no selection). Not repeated; to look at again. |

Seen on the way: in the phrase sheet, the download question for on-device translation fills the sheet, so the level buttons are cut off at its lower edge (known, part of the popup rebuild).

Not yet done in the simulator: the word-by-word mode with one thumb, the sheet handle, the on-screen keyboard over text fields, rotation, add to home screen, an update with a book open, right-to-left and vertical books.

## Popup rebuilt as layout A; edge-case fixes merged (2026-11-30)

Checked together: type check clean, 1,248 unit tests, 163 browser tests (94 from before the edge-case tests, 69 edge-case tests). In the full run `edge-files:secondBookChosenWhileTheFirstLoads` failed once (20 s) and passed alone (2.8 s): a second timing flake beside `layout:verticalMarginTapPagesForward`. The full run now takes about 390 s.

**Popup (D.3, D.4).** Header with the word as printed, a "⋯" menu and close; the definition scrolls; the level grid (three in a row, 2×2, 3+2, 2×3; nothing clipped at 375 px or on desktop), Previous and Next and one state line stay put below it. The menu holds Whole sentence, This is a name, Fix this word, All words; "This is a name" is also a visible link under "No definition found". Each key is a chip on its control, hidden on touch screens. One undo offer: in the state line while the popup is on the word, handed to the usual toast when the reader moves on. "Fix this word" replaces the body. "Whole sentence" opens the sentence as a phrase with no word limit, its punctuation kept, and replaces "Translate sentence"; a one-word sentence shows its translation but no level row, since a saved phrase has two or more words. Differences from the drawing: "Last looked up" is at the end of the scrolling part; the phrase text scrolls with the sheet; the word lines keep "N more words". Not done: Escape in the Fix view closes the popup instead of going back; no collapsed "Words (n)". Two faults the new layout caused were fixed in the build: a long press near the bottom of the screen released onto the level row and marked the word (a click whose press began before the popup appeared is now ignored), and a very low wide window scrolls the card as one.

**Edge cases.** All nine defects are fixed: held Space and Shift+digit mark one word; crossing skips chapters with no word to stop at; a book with no text is refused with a message; a file dropped anywhere is taken, dragged text is left alone; shortcuts ignore key repeats except paging; a shortcut closes the More menu first; Tab or a click on a word closes the Text sheet or More menu before anything else; a button pressed with Enter or Space after tabbing to it no longer keeps Tab on the toolbar when its dialog closes; Escape leaves focus mode. No recorded defects remain in the suite.

## Menus, panels and dialogs: design review (2026-11-30)

Before screenshots, measured findings, rules and drawn "after" versions of five elements: `docs/elements-design/after.html`; scripts `e2e/elements-audit.mjs` and `e2e/elements-summary.mjs`. Main findings: violet carries nine meanings besides "unknown word" (selection, tabs, switches, primary button, links, focus); 25 distinct button looks; four implementations of "choose one" at four heights; three frame types with no common header; control heights from 18 to 58 px and type sizes from 11 to 24; native checkbox and select beside drawn controls in the vocabulary panel; on a phone a toast covers the Practice dialog's Start button; colour circles show the text shade whatever the mark style; "No mark" only for Known; Help's two tables have different column widths; no text pair is below 4.5:1, disabled controls and the focus-mode exit button are.

Rules proposed (adopting the popup's patterns): mark colours only where they name a level; selection is a neutral fill plus weight; three button kinds (primary as an ink fill, secondary, quiet) plus links, 40 px with a pointer and 44 on touch; one segmented control; radii 4, 8, 12; type 12, 14, 16; one frame (header 48 px, body, optional footer); one setting row; one list row; one state line and toast.

| Story | Points |
|---|---|
| S1 Tokens | 2 |
| S2 One button set and one focus ring | 3 |
| S3 One segmented control | 5 |
| S4 One frame, setting row and list row | 5 |
| S5 More menu and Text sheet | 2 |
| S6 Vocabulary panel | 5 |
| S7 Word levels in Settings: circles show the drawn shade, "No mark" for every level, the underline switch removed with a migration | 3 |
| S8 Practice | 3 |
| S9 Help | 2 |
| S10 Toasts and the focus-mode exit | 2 |
| S11 Touch targets | 2 |
| S12 Retake the screenshots | 1 |

35 points. For the owner to decide before S1: the primary button as an ink fill or kept violet, and whether panels take the page's own background colour.

## iOS Safari in the simulator, second round: an update with a book open, and the rebuilt popup (2026-11-30)

| Check | Result |
|---|---|
| An update with a book open: the Spanish test book open at 43 %, "A new version of HiLight is ready", "Reload to update" | The book reopened by itself at 43 % after the reload. This is the case in which the owner got "Could not reopen your last book"; the version being replaced already stored the book's bytes apart from the reading place. The text sat about three lines lower than before the reload: to look at. |
| Long press on a word | The rebuilt popup opened as a sheet with the word, its definitions from Wiktionary, the level row and Previous / Next, all on screen. |
| Next, then a level | Moved to "Sabía"; Learning marked it; the bottom bar showed 1 saved and the state line "Status of saber, shared by its forms". |
| The "⋯" menu by touch | Opened with its four rows. |

## Sprint F2 result: form tables in the app (2026-11-30)

Checked: type check clean, 1,289 unit tests, 169 browser tests in the builder's full run (374 s); the tables, popup, forms and word-mode tests rerun before the push.

- **Shipped with the site** under `public/forms/` (3.1 MB: Spanish 1.37 MB, Norwegian word bank 904 kB and Wiktionary 133 kB, Arabic 709 kB, a manifest and the notice), not in the service worker's precache list; fetched when a book in the language opens, checked by size and SHA-256, kept in a cache of their own (`hilight-form-tables`), decompressed in the page. `tools/forms-index.mjs` writes the manifest.
- **Cost, real Spanish table:** 184 ms from fetch to in use; about 18 MB of memory, nearly all outside the JS heap (one string plus typed-array indexes). Indexing runs in slices.
- **Using it:** one more source for the form store; a form takes its word's level with no lookup; nothing is copied into the lemma cache. Arabic words have their vowel marks stripped before the lookup.
- **Choosing between candidates:** the reader's correction; then a candidate the reader has given a level; then what a lookup of this word gave; then the table's first candidate. The first version of this sprint used "the larger family of forms" in fourth place, as specified, and that sent common words to verbs (casa → casar, como → comer, vino → venir; several thousand forms per language); it was replaced before shipping. For Norwegian the Wiktionary table is asked first and the word bank second, because the word bank lists some inflected forms as base words (dragen beside drage). Checked on the real tables: casa → casa, como → como, para → para, vino → vino, fue → ir (ser offered), podía → poder, casas → casa, dio → dar; hus → hus, verden → verden, verdens → verden, gikk → gå, dragen, dragene, drager → drage, bøkene → bok, større → stor.
- **"Status follows"** lists the table's candidates and now also the word itself.
- **Genitive -s and compounds** (Norwegian) resolve from the table: militærledelsen → militær + ledelse.
- **First run:** 6,300 saved forms of 3,000 words moved in one transaction in 38 ms, one undo for conflicts; the safety copy is taken before.
- **Timings, 30,000-word section, with the real table:** show 345 ms (333 before); CPU slowed 4× 1,237 ms (1,248); Mark known 365 ms (325) after repainting only words printed on the page (it had been 909 ms). The phone chapter change into that section varied between runs (1.5 to 2.5 s); not explained.
- **Popup:** the state line now sits above the level row, so the level buttons and Previous / Next keep their height whether the line is there or not (the owner's report); a browser test compares the positions.
- **Fetch-ahead** also asks for words shown as known whose dictionary form is unknown, where a language has no table.

Open: the licence notice needs a reader who knows licences; how GitHub Pages serves the files was not checked (the page does not depend on it); Arabic and Norwegian tables not tried on a real book in the app; Arabic spans with vowel marks may be missed when their word's level changes; nothing tried on the owner's stored data.

## iOS Safari in the simulator, third round: the form tables and the state line (2026-11-30)

| Check | Result |
|---|---|
| The live site serves `forms/forms.es.txt.gz` | 200, `application/gzip`, 1,365,440 bytes, no content encoding: the page decompresses it itself, as built. |
| Reload, then update, with the Spanish test book open | The book reopened both times with the marked word kept. |
| A form's word known without a lookup | Stepping to "relojes", the popup showed "Status of reloj, shared by its forms" while the definition was still loading: the dictionary form came from the table. |
| The state line above the buttons | The level row and Previous / Next were at the same height on "que" (no line) and "relojes" (line shown). |
| Reading place after a reload | Reproduced twice: each reload puts the text about three lines lower and the percentage drops (43 % → 39 %); it corrected itself to 43 % once the reader moved. Being looked at in the phrase sprint. |

## A saved expression in another shape (V.1 to V.4), and the menu fixes that did not wait (2026-11-30)

Checked together after merging: type check clean, 1,316 unit tests, 182 browser tests. In the full run `lookups:fetchAheadFillsTheCache` failed once and passed alone (a fourth test that fails only under load), and `placement:aCountOpensTheVocabularyPanelFiltered` failed for a real reason, fixed below. Details of V.1 to V.4 are in `docs/phrase-selection-plan.md`.

- **Partial match:** two or more content words of a saved phrase, same dictionary forms, saved order, only grammar words between (at most three), within a block; a full match wins; nothing from one content word or from the commonest words alone. Grammar words: the analyser's mark for Japanese; hand-written lists for Spanish, Norwegian, Arabic, English, French, German, Italian, Portuguese; one- and two-letter words elsewhere. The lists have not been tried on real books.
- **Drawn** as a dotted line in the phrase's level colour under the matched words and the gap, lower than a word's own line; the words keep their marks. Faint at desktop size.
- **Settled once:** "Same expression" stores a variant on the phrase (optional fields `variants`, `notSame`; no version bump; in the backup); "Not the same" stops the suggestion for that run of forms everywhere.
- **Setting words aside (trial):** a button beside each word's line in the sheet; what to delete to remove it is listed in the plan.
- **Escape in "Fix this word"** goes back to the definition.
- **Reading place after a reload:** not reproduced in Chrome. Guarded on the likely cause (text reflowing after the place is restored, which Safari does not compensate for): the first visible word is held for three seconds or until the reader acts. Not yet confirmed in iOS Safari.
- **Timings, 30,000-word section with 20 saved phrases, CPU slowed 4×:** all marked 1,886 → about 2,000 ms.

Menu fixes (S5, S7, S9, S10, S11): colour circles show the shade the mark draws; "No mark" for every level; the "Underline unknown words" switch is removed, and a reader who had it off gets Unknown set to "No mark" (the old key is still read and written; a backup from before restores to the same look; an older app version cannot read "No mark" on a level other than Known and falls back to default levels); More menu radii and "Close book" no longer red; Help in one grid; toasts never cut, lifted above a dialog's pinned footer, with a quiet action; focus-mode exit at 0.7 opacity; 44 px targets for the search and sort fields, Contents links and the level-name field.

Fixed when merging: the menu fixes had made each bottom-bar count's touch area at least 44 px wide; the counts stand closer than that, so the areas lay over each other and a tap on one count went to its neighbour. The width is back to the middle of the gap at each side; the areas are still 44 px tall.

Left: S1 to S4, S6, S8 wait for the owner's two answers (primary button as an ink fill or violet; panels in the page's colour); the dead `data-unknown='hide'` rules in `book-words.css`; the before/after sheet for the menu fixes was looked at only in part.

## Sprint U1, test readers A and B on a phone (2026-11-30)

Two readers played by an agent acting only on screenshots of the built app at 375 px, with real dictionary lookups: A, a beginner in Spanish, on the test book; B, someone who has never used such an app, on the test book and then a real Spanish novel of the owner's (read in place). Sessions and screenshots: scratchpad `readers/a-b/` (temporary). Translation could not be judged: the test browser blocked the model host.

Actions needed: marking a first page 7 (A) and 8 with 3 wrong (B); the meaning of a word 2 and 3; twenty words in a row 38 and 45 taps; saving a phrase 3, finding it again 3.

| # | Finding | Who | How bad |
|---|---|---|---|
| 1 | Sentence translation stays at "Getting Spanish to English ready: 0%" with no message when the files cannot be fetched; practice then says no translation was saved | A, B | Blocked (in this test browser) |
| 2 | A meaning needs a hold of about half a second; a shorter touch marks the word; the hint is on the start screen only | B blocked, A slowed | |
| 3 | Practice cannot be reached with a book open: Review is the word-by-word walk, More and the vocabulary panel's menu do not list it, Help does not mention it; it is on the start screen after closing the book | A, B | Slowed, about 14 actions of searching |
| 4 | Nothing says "save" for a phrase: choosing a level is the save; the ends of a selection cannot be moved | A, B | Slowed |
| 5 | A backup gives no confirmation | A, B | Trust |
| 6 | A tap on a word marks it when the sheet is closed and only moves the sheet when it is open; no undo for a stray mark | B | Slowed |
| 7 | Marking one word changes others without saying so: "ella" set to Learning tinted every "la"; "una" tinted "uno" | A, B | Trust. A fault in the order of candidates, being fixed: a word that is a headword of its own keeps its own level |
| 8 | The sheet changes height when the definition arrives, so the "⋯" button moves under the finger (y 562, 493, 543, 414 in four screenshots) | B | A tap missed |
| 9 | The numbers mean different things in different places: the bottom bar counts occurrences on the page, the vocabulary panel counts words, practice counts due cards; none is labelled | A, B | Annoyed |
| 10 | "Go to the next word after marking" and "Toolbar at the bottom" are off and deep in Settings; a one-thumb reader needs both | A | Twice the taps per word |
| 11 | Start screen: the sample sentence looks tappable and is not; "epub" is explained after the button; nothing says the book stays on the device | B | |
| 12 | A real book opens on its cover; Contents highlights the cover entry while the page shown is the next file | B | Defect |
| 13 | Meanings out of context: "mañana" as tomorrow in "cada mañana"; a name glossed as an animal; a practice card listing six senses and no sentence although sentences are on | A, B | |
| 14 | The "Phrase saved" toast stays over the vocabulary panel and covers a button | A, B | |
| 15 | "Set aside" is not explained; a count reads "9 words" where one is a phrase | B, A | |

Worked without trouble: place, marks, text size and level looks survive closing and reopening; marking a name; "This is a name" offered at once when a word has no definition; text size and colour scheme change at once; selecting a phrase with a finger.

## Sprint U1, test readers C, D and E (2026-11-30)

C: intermediate Japanese on a phone, wants vertical text. D: learning Arabic on a phone. E: Norwegian on a laptop with the keyboard only, on a real Norwegian book of the owner's (read in place). Sessions and 218 screenshots: scratchpad `readers/c-d-e/` (temporary). Translation could not be judged here either.

Actions: marking a first page 9 taps (C), 4 (D), 2 keys (E); a meaning 1 long press with up to 5 s of waiting (C), 1 (D), 1 key (E); twenty words 40 taps (C), 26 (D), one key each (E, ten words done); saving a phrase 16 actions before success (C), 2 (D), 16 keys of which 11 Tabs (E).

| # | Finding | Who | How bad |
|---|---|---|---|
| 1 | Saving a phrase cannot be discovered: found only through Help; holding and then dragging opens a word's sheet | C | 16 actions |
| 2 | The vocabulary panel's "⋯" menu cannot be used from the keyboard: no item takes focus, arrows do nothing, Tab leaves it; a backup could not be made | E | Blocked |
| 3 | Practice cannot be reached with a book open (34 Tabs went past it; no key; C and D closed the book) | C, D, E | Same as readers A and B |
| 4 | Right to left: the arrow between a word's forms in the sentence list does not mirror, so it reads base form to printed form | D | Defect |
| 5 | The sheet's height jumps when the definition arrives; the "⋯" and close buttons move under the finger | C, D (two misses each) | Same as reader B |
| 6 | Vertical text is a switch at the foot of Settings' first screen; the book opens horizontal although the epub declares vertical | C | |
| 7 | Whole-sentence translation stays at "ready: 0%" in all three languages | C, D, E | Probably the test browser; no message either way |
| 8 | The phrase sheet has no number chips on its level buttons and the number keys do nothing there; Learning is the eleventh Tab stop | E | |
| 9 | Help's shortcut list is below the fold; arrow and Page Down keys do not scroll it until one more Tab; Space on the focused Close closes it | E | |
| 10 | "Review" is taken for practice | C | Same as A and B |

Lower: no backup confirmation, and "saved" does not count phrases; a toast covers the vocabulary panel's footer on a phone for over a minute; Arabic headwords are left-aligned in the popup, the sentence rows and the practice card; an Arabic noun with the article shows a verb first; Japanese particles are counted as unknown (733 at the start); in vertical text taps at the edges do not page, progress jumps from 3 % to 25 %, and the focused word is half under the sheet; keyboard focus lands on the page body after Contents and the panels, "Shift+Tab to the toolbar" goes to the bottom bar, the Text button needed nine Shift+Tabs, and Text size, Settings and Back up have no key; the focus box is split on drop-cap and heading words, and a stale box stays around a saved phrase; a missed practice card grows the counter from "of 3" to "4 of 4". Opening the vocabulary panel fetches a dictionary entry for every saved word, and the first Tab and the sentence view fetch neighbours: more than half the dictionary requests in these sessions were not asked for by the reader.

### What all five readers agree on

Hit by three or more readers: Practice cannot be found with a book open; "Review" reads as practice; the sheet's height changes under the finger; a backup gives no confirmation; translation that cannot start says nothing. Hit by two: saving a phrase is not discoverable or not named; how to get a meaning (hold) is learned by accident; counts are unlabelled. These are fixed first.

## Notes; words in phrases; two faults from the test readers and the simulator (2026-11-30)

Checked: type check clean, 1,340 unit tests; the builder's full browser run 187 of 187 (426 s); the notes, reading, tables, practice and popup tests rerun before the push. Details in `docs/phrase-selection-plan.md`.

- **Notes.** A note is kept per language under the word a level follows, in a new database `hilight-notes` v1, so a note written on one form shows on the others; it moves when a word's dictionary form changes, and two notes meeting are joined. In the popup it sits in the scrolling part under the definition; writing does not trigger keys, close the popup or move the level row on a phone. Phrase notes are a field on the phrase row. Notes are in the backup (merged, both texts kept when they differ), in the panel's search, and marked with an icon. On desktop, when the card sits below its word, opening the field moves the level row down: open.
- **Words in phrases.** An index from a dictionary form to the saved phrases and variants containing it; gap, meaning-in-place and side-by-side cards for content words not yet known (at most three per phrase), scheduled apart from words and whole phrases under `hilight-practice-phrase-words` (in the backup); a session kind on the practice start screen; no level changes. Not done: the level chips do not filter these cards; whole-phrase practice records and the "Saved phrases" setting are still not in the backup.
- **A headword keeps its own level.** Found by the test readers: "ella" set to Learning tinted every "la". A form that is the table's own first candidate now stays itself whatever other candidates have levels. On the real tables: la stays la with a level on ella; una stays una; fue follows ser when only ser has a level; casas → casa; dragen → drage.
- **Reading place at a chapter's end.** Seen in iOS Safari as text sitting two to three lines lower after a reload from the very end of a chapter. Not reproduced in Chrome as such; with a late reflow the three-second hold of the first visible word pushed the end below the screen. When the restored place is the section's end, the end is now held in view. Not confirmed in iOS Safari; a first occurrence there predates the hold, so the cause may be only partly found.
- **Translation on an iPhone.** In iOS Safari (simulator) "Download and translate" answered "This device is offline" on a working connection: the browser's offline flag was wrong there. The download is now always attempted, and the flag only words a failure that has happened.

## iOS Safari in the simulator, fourth round: translation on the device; the end of a chapter (2026-11-30)

| Check | Result |
|---|---|
| "Whole sentence" on a 17-word sentence | Opened as a phrase, outlined across five lines, no word limit. |
| "Download and translate" before the fix | "This device is offline. Connect to the internet and try again." on a working connection, twice (once after a first fix that only distrusted the flag inside the worker). |
| After the second fix (always attempt; the flag only words a failure) | The 42.1 MB download ran with a rising percentage and finished in about two minutes; the sentence was translated on the device. |
| An update from the very end of a chapter, with the end-of-chapter fix in the new version | The place was kept (43 %, the "Next chapter" row still in view). One occurrence; the same reload shifted the text in earlier versions. |

Seen on the way: in the phrase sheet the lower edge of "Download and translate" is cut by the level row; the outline of a long sentence leaves an empty box where a short line ends.

## Fix round from the test readers' findings (2026-11-30)

Thirteen items, all built. Checked: type check clean, 1,352 unit tests, 200 browser tests of which one is recorded as a known defect. The full browser run did not pass in one go: Chrome's updater was running on this Mac again (as on 2026-11-28) and the run took 58 minutes with eight tests failing after stalls of 2.5 to 16 minutes each; all eight passed when run alone (54 s together).

1. Practice is the first row of the More menu, a button at the top of the vocabulary panel, and the L key.
2. On a phone a word's sheet has a fixed default height (header, three lines of definition, level row, Previous / Next); the "⋯" button was at 517 px at first paint, after the definition arrived and after Next onto a long entry.
3. A backup is followed by a notice naming the file and its counts.
4. One shared module for menu keys (`src/app/menu-keys.ts`) serves the popup's menu, the vocabulary panel's and the toolbar's More: focus on the first item, arrows, Home, End, Escape and Tab. After a panel opened by a key closes, focus goes to the text.
5. The phrase sheet has "Save phrase" before saving, + and − at each end of the selection, and number chips and keys on its level buttons.
6. A one-time hint line above the bottom bar on the first book (`hilight-first-hint`).
7. A tap that marks a word offers Undo for four seconds; each tap replaces the last notice.
8. The translation line shows megabytes received; after 15 s with nothing received it ends in the failure message with "Try again". A saved phrase without a translation keeps one made later.
9. Bottom-bar counts are named; the saved count names phrases; practice says "due now".
10. Right to left: the arrow between forms points the other way and headwords, word lines and cards align by their language. Vertical text: the sheet goes to the top of the screen when the word is low in its column. The Japanese book opened horizontal because the setting's default is "off"; left as it is.
11. The vocabulary panel looked up the dictionary form of every saved word on opening: 600 requests within three seconds for 300 words. Now only rows on screen, two at a time, at most 30 words a visit: 22 requests on opening, 60 for a visit scrolled to the end.
12. A cover's Contents entry is no longer marked for the files after it.
13. The "Phrase saved" undo stays in the sheet's state line and raises no notice.

Known defect, recorded in `e2e/practice.e2e.mjs`: after a practice session on a phone, "Practise again" counts 2 due where 1 is expected. Suspected, not confirmed: a word learned during the session to be a form of another moves its practice record while the card's answer is being stored.

Left for the owner: the name "Review"; the defaults of "Go to the next word after marking", "Toolbar at the bottom" and vertical text; the start screen; L as the key for Practice. The phrase sheet now carries many controls (ends, "Set aside" per word, "Save phrase", levels): to look at with the owner.

## The owner on their own phone, on a real novel (2026-12-01)

Seven screenshots from iPhone Safari with a five-level setup, and three statements: a notice on every tap is not what notices are for; note-taking on the iPhone is very buggy and messy; Previous and Next should always be there, for a single word and for a phrase alike.

| # | Seen in the screenshot | Kind |
|---|---|---|
| 1 | A tap that changes a word's level raises a notice ("cuentas: Familiar · Undo · ×") over the last lines of text | Remove (it was added in the fix round from the test readers; the owner does not want it) |
| 2 | Writing a note: with the keyboard up the sheet sits at the top of the screen, the note field is cut off by the level row after a few pixels, the close button lies on the field, and the page shows through below | Defect |
| 3 | The word popup shows "Status of pequeño, shared by its forms" under a definition whose heading already says pequeño | Remove the line: the owner says it tells nothing the popup does not already show. ("Status follows", the choice between two base words, stays where there is a real choice.) I first read this screenshot as two lines overlapping; the owner corrected that |
| 4 | The phrase sheet, saved phrase: the list of words is cut to a sliver ("· · ,") above "Phrase saved as Learning"; with five levels the level row takes two rows and little is left | Defect: the scrolling part can shrink to a few pixels |
| 5 | The phrase sheet, new phrase: header, the row "+ − Start … End − +", a sliver of the translation, "Like your phrase: …", "Same expression / Not the same", "Save phrase", two rows of levels | Too much at once; the translation, the thing asked for, is the part cut off |
| 6 | The phrase sheet has no Previous and Next | Missing |
| 7 | With a word's popup open ("haya"), the outline of the phrase selected before ("Quien-usted-sabe") is still drawn | Defect: a stale outline |
| 8 | "haya" follows the noun (beech) and not "haber", because the table lists a word that is a headword of its own first | Consequence of the rule adopted the day before; the reader can choose "haber" once. To consider: prefer the other candidate when the headword is rare and the form belongs to a very common verb (no frequency data in the tables today) |

## The level ring; the owner's phone findings fixed; use record; backup gaps (2026-12-01)

Checked: type check clean, 1,411 unit tests. Browser tests in batches (the full suite was not run in one go: Chrome's updater had about 1,800 processes running on this Mac and long runs stalled): every test file passed at least once on the final code. Tried in iOS Safari in the simulator from a local server before pushing.

- **Level ring (R.1 to R.4).** Touch: a tap (lifted before 500 ms, moved 10 px or less) moves a word one level along; a slide along the line before 500 ms selects a phrase; a hold of 500 ms then a lift opens the definition (on the lift, about 5 ms later); a hold then a slide of more than 12 px opens a ring of the reader's levels around the finger, and lifting on a sector sets that level. Near an edge the whole ring shifts to stay on screen. A setting, "Tap a word to change its level" (`hilight-tap-changes-level`), turns the tap off. In iOS Safari: a hold-then-slide set "mañana" to Learning and "la" to Known; a hold-then-lift opened the definition; no callout or text selection appeared.
- **Practice count.** A word found during a session to be a form of another had its answer stored under the printed form while its level had moved; the answer is now stored under the word the level belongs to.
- **The owner's findings** (table above): the notice after a tap is removed; "Status of …, shared by its forms" is removed; a note is written in a view of its own (in iOS Safari with the real keyboard: the sheet sat on the keyboard, the field and both buttons were whole, digits and letters went into the field, Save returned to the popup); the sheets grow to keep three lines of scrolling room, with a fade and a hairline at the cut edge (a second cause found: the sheet was not measured again when a state line appeared); Previous and Next in the phrase sheet; the phrase sheet's end controls, "Set words aside" and the note are behind a "⋯" menu, and "Save as" above the levels replaces the "Save phrase" button; opening a word closes a phrase that is not its own, so one outline is drawn; the scrolling part returns to the top when the word or phrase changes.
- **Found in the simulator and fixed:** the file chooser had been given `multiple` in the edge-case round, which on an iPhone turns "tap the book" into "tick the book, then Open"; it is single-file again (several files can still be dropped).
- **Use record (U2.1).** Off by default; daily counts under `hilight-use-record`, never words or text, never sent, not in the backup; a table of the last seven days in Settings with "Save as a file" and "Delete the record". A tap, a popup button and the ring are not all told apart yet (two one-line calls would do it).
- **Backup** now also holds the whole-phrase practice records and the settings for phrases in practice, "show last lookup", "tap changes level" and the per-language word-forms switches; every stored key is listed in `backup.ts` with whether it is backed up and why not.

Open: with a note saved, its text sits just below the visible part of the popup at the default height (one scroll away); "haya" follows the noun and not "haber" (needs word frequencies); "Save as" shows above a row whose Unknown button looks pressed; the menus work (S1 to S4, S6, S8) waits for the owner's two answers; the accessibility audit is running.

## Browser tests moved off the owner's Chrome (2026-12-01)

Every test run had launched `/Applications/Google Chrome.app` headless. Two effects on the owner's Mac: macOS took the windowless test process for "the" Chrome app, so the owner could not open Chrome while tests ran; and each launch woke Chrome's updater, whose helper processes were never reaped while an update was pending (about 1,800 of them, load average 20 to 30), which stretched a seven-minute suite to an hour and caused the "stalls" recorded since 2026-11-28.

`e2e/lib/chrome.mjs` now prefers a Chrome for Testing: `CHROME_PATH`, then this project's copy under `~/Library/Caches/hilight-chrome-for-testing` (installed with `npx @puppeteer/browsers install chrome@stable --path …`, version 158.0.8127.88, downloaded with the owner's approval), then other tools' cached copies, and only last the installed Chrome, with a printed warning. Every script that launches a browser goes through this one function.

A first full run on an older cached copy (version 145) lost the browser in one test and failed everything after it: not used further. On version 158 the full suite ran in one go without a stall: 217 of 219 passed in 626 s; `edge-surfaces:phoneSheetAndPanel` passed when run alone; `lookups:fetchAheadTargetOnASlowedPhone` timed the definition from the hold time, and since the level ring the definition opens when the finger lifts: the test now times from the lift (about 50 ms on the slowed phone, three runs). The updater's process count did not grow during the runs.

## Unknown as a button, or no button: six simulated readers (launch plan B11, 2026-12-01)

Both ways are built behind a setting (Settings, Word levels, "Back to unknown"; `src/levels/unknown-choice.ts`). **Unknown button** (the default, as before): Unknown is a button of the level row of words and phrases, pressed while nothing is saved. **Tap level again**: no Unknown button; nothing is pressed until a level is chosen, and tapping the pressed level again makes the word or phrase unknown again (the popup then stays on its word). The phrase sheet's "Save as" caption is gone in both. The number keys follow the buttons shown.

Six readers played by an agent acting only on 375 × 812 screenshots, through a phone driven over HTTP (`e2e/simulated-reader.mjs`, every touch logged per task), on the Spanish test book with "Go to the next word after marking" and "Toolbar at the bottom" on. Three personas, each once on each way: Kim (careful, new to reading apps), Lars (two years of LingQ, acts from habit), Noor (one thumb, impatient). No reader knew there were two ways. Tasks: mark the first paragraph word by word (13 words given as known, the rest new); save "junto al río"; mark "taller" known, then put it back as it was; forget the saved phrase.

All six ended every task in the right state (one known word left at Learning by Lars on A, through the tap on the text, not the level row).

| Touches per task | 1 Paragraph | 2 Phrase | 3 Word back | 4 Phrase forgotten |
|---|---|---|---|---|
| A, Unknown button: Kim, Lars, Noor | 55, 50, 41 | 6, 7, 13 | 6, 5, 6 | 4, 14, 3 |
| B, Tap level again: Kim, Lars, Noor | 40, 43, 59 | 12, 15, 4 | 6, 5, 7 | 4, 4, 2 |

The fewest touches possible are the same in both: one to put a word back once its popup is open, one to forget a phrase once its sheet is open. The counts differ by reader far more than by way.

**How readers got back to unknown.**

| | Word (task 3) | Phrase (task 4) |
|---|---|---|
| A | Unknown in the popup, all three. None had to guess. | Unknown in the sheet, all three. Lars first looked for "Remove" in the ⋯ menu (14 touches, two stray taps on the page); "using the same Unknown button to remove a phrase surprised me". Kim: "I did not know in advance that Unknown on a phrase would delete it; 'Phrase forgotten' explained it afterwards". |
| B | Kim and Lars tapped the pressed Known again, both by guessing ("nothing says that tapping a selected button turns it off"; "there is no New or Reset button, so I guessed"). Noor never opened a word's popup and cycled the word on the page back to new with taps. | All three tapped the pressed Learning again, by guessing, and it worked first time. Noor: "clearer than the word case". |

Sureness that it had worked, as the readers put it: A 90 % for the word, 95 % for the phrase (Kim); B 85 % and 90 % (Lars). Every reader on both ways checked the counts in the bottom bar and the word's underline, and for phrases the "Phrase forgotten" line.

**Seen with A only.** Unknown moves on to the next word when "Go to the next word after marking" is on, as any level does: after putting "taller" back, Kim and Lars were taken on to "donde" and Lars worried that "donde" had been changed. With B a clear stays on the word.

**Seen with both, not about the level row** (for other items of the plan):

- 6 of 6 marked words by tapping them on the page before finding the popup; the tap's cycle (new, learning, known, new) has no label, and known words took two taps with the first one saving the word as Learning. Three readers overshot or missed and went round again.
- 6 of 6 first tried hold-then-slide for a phrase; it does nothing. All found the plain slide by trying.
- The popup skipping known words in Word by word put three readers out of step: "tenía" was marked Known by mistake twice (Lars on B, Noor on A), "amarillas" was left unmarked.
- Previous skips known words, so going back to a word just marked Known by mistake does not reach it (Kim on A and on B); both closed the popup and held the word instead.

**Reading.** Both ways work and cost the same. A is self-explaining: nobody had to guess where unknown was. B was guessed correctly by every reader who used the row, but every one of them said they guessed. A's one real cost is the phrase: "Unknown" does not read as "remove" until the sheet says "Phrase forgotten". Six simulated readers are a small sample, and the simulation cannot judge feel or how the row looks; the owner tries both on the phone.

**Decided by the owner (2026-12-01): the Unknown button stays, and it no longer moves on to the next word.** Unknown puts a word back as it was, which is a correction, so the popup stays on that word, whether Unknown is chosen with the button or with its number key, and whether "Go to the next word after marking" is on or off. The second way ("Tap level again") and the setting for it are removed. The phrase sheet keeps its new look without the "Save as" caption.

## Three gesture schemes, nine naive simulated readers (launch plan A9, 2026-12-01)

The three options of `docs/gestures.md`, behind a setting (Settings, Appearance, "Touch gestures"; `src/reader/gestures.ts`, `src/app/gesture-scheme.ts`):

- **Today**: tap moves a word one level along; hold and lift gives the meaning; hold and slide opens the ring; a quick slide along the line selects a phrase.
- **Phone style**: as today, but hold and slide *along the line* selects a phrase (as text is selected elsewhere on a phone), and hold and slide *up* opens the ring. The ring is drawn as today, not as a half ring.
- **Tap opens**: tap gives the meaning (the sheet with its levels); a hold opens the ring at once, and lifting without sliding closes it; a quick slide along the line selects a phrase.

Same method as for B11, with no teaching at all (no hint line, no Help opened by anyone). The rig now has `/down`, `/move` and `/up`, so that a reader can see what appears under a finger that is still down. Three personas (Kim, careful; Lars, ex-LingQ; Noor, one thumb, impatient), each once on each scheme, nine readers. "Go to the next word after marking" and "Toolbar at the bottom" on. Tasks: mark the first two sentences (13 known words given); find the meaning of "jardín"; get the translation of "un árbol viejo" (the translation model cannot be fetched in this test browser, so reaching the phrase's sheet counts); tap "hermano" once and undo whatever that did; mark "relojes" known in as few touches as possible.

All nine ended every task in the right state.

**What the readers expected before they started.** 9 of 9: a tap shows the meaning. For a hold, most expected options, marking or selecting. For a slide: scrolling, or selecting several words.

**What they tried first, and touches per task** (Kim, Lars, Noor):

| | 1 Mark two sentences | 2 Meaning | 3 Phrase | 4 Stray tap undone | 5 Known, fewest |
|---|---|---|---|---|---|
| Today | tap ×3; 27, 38, 36 | tap, hold, hold; 3, 1, 1 | hold-slide ×2, tap; 6, 2, 8 | changed the word ×3; 4, 4, 4 | ring ×3; 1, 1, 1 |
| Phone style | tap ×3; 27, 27, 41 | hold ×3; 1, 1, 1 | hold-slide ×3; **1, 1, 2** | changed the word ×2; 4, 2, 4 | slide ×3, none found the ring; 3, 3, 3 |
| Tap opens | tap ×3; 28, 25, 25 | **tap ×3; 1, 1, 1** | hold ×2, slide; 7, 4, 3 | **changed nothing ×3**; 3, 2, 1 | ring ×2, hold; 1, 1, 5 |

(Lars on Phone style tapped "hermano" with the sheet already open, so his tap only moved the sheet.)

**Findings.**

1. **A tap is expected to show the meaning (9 of 9).** On Today and Phone style the first tap silently turned a word yellow; three readers did not notice it at all ("nothing visible happened"); three others learned the cycle and marked by tapping, and two of them overshot it (a third tap sends a word back to new). On Tap opens the first tap opened the sheet, and all three then marked the sentences with its buttons, one press per word (25 to 28 touches, the fewest).
2. **A phrase is first tried with hold, then slide (8 of 9: 3 of 3 on Today, 3 of 3 on Phone style, 2 of 3 on Tap opens).** On Phone style it worked at once for all three (1 to 2 touches). On Today and Tap opens it opened the ring instead; every reader then found the quick slide by trial, at 2 to 8 touches, and one reader's finger landed on Known in the ring by accident.
3. **A stray tap costs nothing on Tap opens (3 of 3).** On the other two it changed the word, which then took 2 to 4 touches to undo; nobody saw an undo, and two readers did not trust tapping on round the cycle and used the sheet's Unknown.
4. **The ring was found only by accident, while looking for phrases.** Readers who had met it in task 3 used it in task 5 as a one-gesture "Known" (Today 3 of 3, Tap opens 2 of 3). On Phone style, where hold and slide along selects, nobody met the ring and nobody found "slide up": they used the sheet (2 touches).
5. **Defect found and fixed: on Tap opens a hold near the right edge chose a level.** The ring is moved inwards near an edge, so the finger lifted where it came down was over a sector: Noor's "relojes" turned Learning by a plain hold. Now a ring opened by the hold alone and lifted without sliding chooses nothing.
6. As in B11: marking one word changes every copy of it (surprised 5 readers), and the sheet's Next skips known words (two readers marked "tenía", the first word of the next sentence, by running past the end).

**Reading.** No scheme wins on every task. Tap opens matches what every reader expected of a tap, made the stray-tap task free, and was as fast or faster for marking; it loses the one-tap level change, which nobody in this test missed. Phone style is the only scheme on which the phrase worked at the first try for everyone, because hold-then-slide is what readers do. The ring is the hard part in all three: it is found by accident, and on Phone style not at all.

The combination these results point to: **tap opens the meaning; hold and slide along the line selects a phrase; hold and slide up (or hold still, then slide) opens the ring.** That is Tap opens with Phone style's hold. It was not tested as a whole; its weak spot is the same as Phone style's (a finger drifting up while selecting), and the ring would still need to be taught (D2). Nine simulated readers on screenshots are a small sample and cannot judge feel; the owner tries the schemes on the phone.

## Two more schemes: Mixed and Hold menu, six naive simulated readers (launch plan A9, 2026-12-01)

Two schemes were added behind the same "Touch gestures" setting and tested as a whole, with the same method, personas and five tasks as above:

- **Mixed** (the combination the last section pointed to): tap gives the meaning; hold and lift gives it too; hold and slide along the line selects a phrase; hold and slide up opens the ring.
- **Hold menu** (the owner's idea: as a phone shows a menu over a word it selects): tap gives the meaning; a hold outlines the word and at once shows the top half of the ring above it, Unknown on the left, Learning straight up, Known on the right. Sliding up into it (rising more than 20° from the line) chooses a level; sliding along the line or down closes it and selects a phrase from the held word; lifting without sliding closes it and gives the meaning. Below and beside the finger nothing is drawn, so the slide along the line stays free.

All six ended every task in the right state.

**Touches per task** (Kim, Lars, Noor), with the earlier rows for comparison:

| | 1 Mark two sentences | 2 Meaning | 3 Phrase | 4 Stray tap undone | 5 Known, fewest |
|---|---|---|---|---|---|
| Today | 27, 38, 36 | 3, 1, 1 | 6, 2, 8 | 4, 4, 4 | 1, 1, 1 |
| Phone style | 27, 27, 41 | 1, 1, 1 | 1, 1, 2 | 4, 2, 4 | 3, 3, 3 |
| Tap opens | 28, 25, 25 | 1, 1, 1 | 7, 4, 3 | 3, 2, 1 | 1, 1, 5 |
| **Mixed** | 25, 25, 27 | 1, 1, 1 | 4, 1, 5 | 2, 3, 2 (changed nothing ×3) | 2, 3, 3 (sheet ×3, nobody found the ring) |
| **Hold menu** | 27, 25, 27 | 1, 2, 1 | **2, 2, 2** | 2, 3, 1 (changed nothing ×3) | **1**, 2, **1** (ring ×2) |

(Task 4 counts include closing the sheet. Noor on Mixed reached "jardín" with the sheet's Next.)

**Findings.**

1. **On Hold menu the ring was found without teaching (2 of 3).** Kim and Noor met it while reaching for the phrase in task 3, understood it as a quick way to mark ("a quick-mark wheel"), and used it in task 5 as one gesture for Known. Lars never saw it: the rig's `/hold` lifts after 0.7 s and shows the screen after lifting, so a reader who only holds sees the meaning and never the menu that a real finger would see while still down. On Mixed, as on Phone style, nobody found "slide up" (0 of 3).
2. **On Hold menu the phrase worked in 2 touches for all three,** and the menu did not get in the way of it: Kim slid out of it towards the text and the selection grew from the held word ("sliding away from the fan extends a selection"). Two readers were briefly worried by it: Kim that lifting would change "un", Noor that it "covers the line above" and is "easy to trigger by accident" (her hold landed on the wrong word, she slid to its current level and lifted, and nothing changed). On Mixed the phrase took 1 to 5 touches; Kim tried the sheet's "..." menu first.
3. **A tap giving the meaning was again what everyone expected (6 of 6),** and the stray tap again changed nothing (6 of 6).
4. **A hold that does the same as a tap disappointed.** On Mixed (and for Lars on Hold menu) readers hoping for a shortcut held the word and got the same sheet as a tap: "a hold did the same as a tap, so I got nothing extra". On Hold menu, readers who saw the menu said the hold "did open both a panel and a fan", as they had expected.
5. **Side finding, in every scheme: a tap one pixel past a word does nothing.** Four of six readers' first tap, on "vivía", landed at x = 100, just past the word's right edge (x = 99), in the gap before "en", and nothing happened ("wondered if the tap was broken"). A tap in a gap is ignored on purpose, because on Today it would change a word the reader did not touch. Where a tap only opens the meaning (Tap opens, Mixed, Hold menu), it changes nothing, so a tap in a gap could open the nearest word instead. **Built 2026-12-01** (owner's yes): in those schemes a finger tap in the gap, or within 12 px of a word, opens the nearest word's meaning; on Today it still changes nothing.

**Reading.** Hold menu did best on the two hard tasks (phrase and the one-gesture Known) and is the only scheme on which readers discovered the ring without teaching; it keeps Tap opens' safe tap and its marking speed. Its cost is that a hold always shows the menu, which some readers find surprising, and a reader who wanted a phrase must slide out of it. Mixed fixes the tap but hides the ring as completely as Phone style did. Recommendation: **keep Hold menu** as the candidate, and make a tap near a word open that word's meaning in the schemes where a tap only shows the meaning. Six simulated readers on screenshots are a small sample and cannot judge feel or the 20° rule against a real thumb; the owner tries it on the phone.

## Measured accessibility audit (U3.1), 2026-12-01

Script `e2e/a11y-audit.mjs`; three colour schemes at 375 × 667 and 1280 × 800, plus 320 px, 200 % and 400 % zoom, reduced motion, forced colours, and the accessibility tree. Measured on the code before the phone fixes of the same day, on a Chrome for Testing of version 145; raw records in the scratchpad (temporary). No screen reader was run: announcements are inferred from the accessibility tree and from changes to live regions.

**Blocks a keyboard or screen-reader user**
1. Contents: the "Jump through book" slider has no name.
2. A level set in the word popup is not announced: the pressed button changes, nothing is spoken.
3. Focus cannot be seen on the selected option of a segmented control (Settings, the vocabulary filters): the ring is drawn inside a fill of nearly its own colour, 1.0 to 2.0:1.

**Hard to use**
4. The phrase sheet's "Set aside" buttons all have the same name. 5. In Settings' word levels the name field, style options and colours repeat the same names for every level. 6. In the popup the close button is read before the word. 7. Notices, undo offers and status lines are inserted together with their text, which many screen readers announce late or not at all (only the error notice is an alert). 8. The translation progress line keeps announcing after its sheet has closed. 9. In forced colours the ring's sector under the finger shows a blank label. 10. On a narrow phone the phrase sheet's close button lies over a neighbouring control (measured before the sheet was thinned out). 11. The interface does not grow with the browser's own text size: its sizes are in pixels, and the app's text-size setting changes the book only. 12. Bottom-bar count names are cut at 320 and 375 px. 13. At 400 % zoom the More menu and the Text sheet are taller than the screen and cannot be scrolled. 14. At 200 % zoom the Text sheet's labels start left of the screen. 15. The reading page has one landmark and no top heading. 16. The book's title and chapter name in the bars, and the popup's label, are not marked with the book's language.

**Below a threshold but usable**
Text under 4.5:1: the "no mark" sample in Settings (2.4 to 3.4), the "Tinted" caption on the start screen (3.1 to 4.5), the key chip on a chosen level button (3.9), one count in the dark scheme (4.49); all other text passes in all three schemes. Word marks against the page: the unknown underline 1.9 light, 2.2 sepia, 3.2 dark; the learning tint 1.2, 1.3, 2.0 (the text on it passes; `prefers-contrast: more` already strengthens both). Borders of secondary buttons 1.3 to 1.4:1. Targets under 24 px on a phone: the three links on the start screen (16 px high) and two bottom-bar counts (16 px wide); level buttons are 42 px high.

**Passed outright**
Reduced motion stops every animation; closed panels hold nothing focusable; dialogs keep Tab inside and return focus to their opener; menus work from the keyboard, the vocabulary panel's included; no control lacks a name except the slider; no sideways scrolling at 320 px, 200 % or 400 %; focus rings elsewhere are 5.4 to 6.1:1; Tab order follows the visual order.

Not measured: a vertical Japanese book (the popup did not open in that run); real screen-reader speech.

## Accessibility fixes; the level ring redrawn (2026-12-01)

Built from the sixteen audit findings above, the four contrast items under a threshold, three leftovers (unsaved phrase, saved note, use record sources) and the owner's request for a softer ring with a clear middle.

Checks run on the final code: type check clean; 1,417 unit tests (three time out when the Mac is under heavy load from other jobs and pass when their files run alone); browser suite 231 tests, 230 passed in one run. The one that failed, `edge-surfaces:phoneSheetAndPanel`, counted the canned 404 answers of definitions fetched ahead as console errors; it now ignores them as the other tests in that file do, and passes. No real screen reader was run: what one would say is inferred from the accessibility tree and the live regions.

The audit script was corrected in five places (it measured the focus ring on a hidden radio, judged inset rings against the wrong colour, counted controls scrolled under a pinned footer as overlaps, counted a popup with an empty live region as "inserted with its text", and read a ring element that no longer exists), so some before and after counts are not like for like.

| Finding | Before | After (375 px, three colour schemes) |
|---|---|---|
| Controls without a name | 1 (Contents slider) | 0; the slider is "Jump through book" with the entry as its value |
| A level change is announced | nothing said | "{word}: {level}" from one page live region, for tap, button, key and ring |
| Weak focus rings on a chosen option | 18 / 19 / 19 | 0 / 0 / 0 (lowest ring contrast measured 5.41) |
| Repeated control names | 31 | 5 (Off/Mixed radios inside named groups; the two "Next chapter" banners) |
| Popup reading order | Expand, Close, word | word, More, Expand, Close |
| Live regions inserted with their text | 10 | 3 (the error alert and two lines that appear with their dialog) |
| Translation progress | silent | said at 25, 50 and 75 %, then the result |
| Forced colours, ring's chosen sector | blank name | HighlightText on Highlight, 19.09 |
| Text at 200 % root size | 6 clipped, 9 overlaps | 1 clipped on purpose (chapter name), 0 overlaps; 150 % also 0 |
| Bottom-bar names at 320 px | 6 clipped | 0 |
| More menu and Text sheet at 320 × 200 | 2 too tall | 0 |
| Text sheet labels at 200 % zoom | 4 off screen | 0 |
| Landmarks on the reading page | main only, no heading | main, nav "Book", region for the counts, h1 with the book title |
| Book language | not marked | title, chapter names, Contents entries and the popup's word carry the book's `lang` |
| Text under 4.5 | 2 per scheme | 0 |
| Control borders under 3 | 16 | 0 |
| Start-screen links on a phone | 16 px tall | 47 px (Project Gutenberg), 32 px (Vocab Tracker, LingQ; 44 px would need looser line spacing) |

Sizes moved from px to rem so the interface follows the browser's text size; hairlines, radii, the 44 px finger target and the ring's geometry stay in px.

Leftovers: an unsaved phrase shows no level as chosen; a saved note's first three lines are in view without scrolling; the use record tells apart a level set by a tap, a popup button, a key and the ring.

The level ring: no disc, rim or spokes. Paper at 0.92 opacity seen through a radial mask, clear to 40 px from the centre, full from about 53 to 97 px, gone by 110 px. The sector under the finger gets a 16 % tint and its name turns semibold; the word's current level is semibold with a dot. When the ring is moved in from a screen edge, the mask leaves the held word's box clear. Label contrast with the darkest book text behind it: 4.74 at worst (the blue "Almost there…" in light). Timings, directions and the cancel zone are unchanged. In the iPhone simulator a hold and slide set a word's level as before; the simulator cannot take a picture with a finger down, so the ring's look in iOS Safari is unconfirmed.

Open, for the owner: the word marks are below 3:1 against the page in light and sepia (Unknown underline 1.85 / 2.22 / 3.19, Learning tint 1.21 / 1.30 / 2.00 in light / sepia / dark). Options: (a) a 1 px darker edge under each tint and a darker underline, (b) stronger colours everywhere, (c) a "Stronger marks" setting.

## The accessibility work brought onto main (2026-12-01)

The audit and its fixes were made on the branch `rewrite` from `abcf291`, before the menus and panels work (B1) and the Unknown decision (B11) reached `main`. Brought across with `main` winning where the two differ:

- An unsaved phrase shows Unknown pressed, with no "Save as" caption (B4, B11), not "no level chosen". The tests that expected the caption now expect Unknown.
- Unknown does not move on to the next word (B11); the use record still tells a button from a key.
- B1's colours, secondary buttons (`--border` on `--control`) and frame header stay. The branch's contrast fixes were measured on the violet and white colours B1 replaced.
- B1's new sizes in px that hold text are in rem as well (list rows 2.5rem, the practice word 1.5rem).
- One new fix: a marked word in the start screen's caption ("Tinted") takes the text colour, since muted text on the learning tint was under 4.5:1.

The audit run again on the result, at 375 × 667 in the three colour schemes and in layout at 320 px, 200 % and 400 % zoom (Chromium on Linux, so the fallback typefaces):

- Text under 4.5:1: none in light and sepia; in dark one count in the bottom bar at 4.49.
- Control edges under 3:1: the secondary buttons (Smaller and Larger text, Practice, Re-fetch, Did not know, Practise again, Other colour), 1.17 light, 1.39 sepia, 1.18 dark, from B1's choice of `--border`. Their text names them, so they stay usable; whether their edge should reach 3:1 is a design question for B1.
- Targets under 24 px: the two bottom-bar counts are 16 px wide (44 px tall); four Settings rows are 21 to 22 px tall.
- Layout: no sideways scrolling, nothing too tall, nothing off screen. The book title is cut with an ellipsis at 200 % on purpose. At 320 px the vocabulary panel's filters overlap the list rows scrolled under them, which is the sticky header doing its job.

Browser tests touched by the merge (93): 89 pass. The other four: `unknown-choice:phoneUnknownForgetsASavedPhrase` read the popup's old name and now reads `popupLabel()` (passes); `phrases:phoneScrollTapAndHoldStillWork`, `phrases:phoneVerticalTextSelectsDownAColumn` and `wordmode:phoneSheetMovesAndKeepsTheWordAboveIt` fail the same way on `main` in this Linux container, so they are not caused by the merge. The full suite was not run here: it belongs on the owner's Mac.

