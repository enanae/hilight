# Starter books

One free book per language, offered on the start screen. Starter books should be written in the last fifty years, in today's spelling, under an open licence. Most languages get graded stories from Global Storybooks or Let's Read (below).

## Finnish

Neither Global Storybooks nor Let's Read has Finnish stories, and until December 2026 the starter was Project Gutenberg's *Satukirja lapsille*, folk tales in a translation of 1917 with the spelling of its time (kept in `tests/fixtures/satukirja.epub` for the tests). Now fi.epub is built by HiLight (`node tools/starters/finnish-book.mjs <folder>`) from [Opiskelijan hetkiä 1 and 2](https://www.finna.fi/L1Record/aoe.5200) (VIERKO 2, 2025 and 2026, edited by Tuija Takala): 21 short stories about students at vocational schools, written by their teachers for adults who are learning Finnish. Both collections carry the mark for easy Finnish of Selkokeskus, the Finnish centre for easy language.

The collections are under CC BY-SA 4.0, as each file says on its last page, so **this book is under CC BY-SA 4.0 too**. The writers are named in Finnish on the last page of the book, with the source, the licence and what was changed: the short lines are joined into paragraphs, a few slips are corrected, and the pictures, questions, word lists and the two Swedish stories are left out.

The collections give the stories no levels, so the book names none. The stories are ordered by the length of their sentences and by how many of their words are among the 5,000 most common in Finnish (wordfreq 3); the one in spoken Finnish comes last.

## English and French

Until December 2026 these were Gutenberg books: Beatrix Potter's stories (1902 to 1912; kept in `tests/fixtures/potter.epub` for the tests that need a long book with many chapters) and H. A. Guerber's *Contes et légendes* (Guerber died in 1929), a French reader with an English preface. Both broke the fifty-year rule. Now each is built by HiLight (`node tools/starters/storybooks-book.mjs en|fr <folder>`) from [Storybooks UK](https://global-asp.github.io/storybooks-uk/stories/en/): the 29 CC BY stories from African Storybook, ordered by level, as in the other Global Storybooks books below. The English stories were written in English and have no translator; the French ones were translated for Global Storybooks.

## Norwegian

Gutenberg's Norwegian books are in the spelling of their time (Hamsun's *Sult* of 1890 was the starter until December 2026), which would teach a learner forms that today's Bokmål and its dictionary no longer use. So nb.epub is built by HiLight (`node tools/starters/norwegian-book.mjs <folder>`) from [Global Storybooks](https://global-asp.github.io/storybooks-minnesota/stories/nb/): 29 short stories from [African Storybook](https://africanstorybook.org/), translated into modern Bokmål (mostly by Espen Stranger-Johannessen), ordered by level from 1 (one sentence a page) to 5. Only the text is taken, not the pictures.

Only stories under CC BY 3.0 or CC BY 4.0 are in the book; the eleven under CC BY-NC 3.0 are left out, so the book can be shared and changed freely as long as its writers and translators are credited. The book credits each story's writer, translator, source and licence on its last page, in Norwegian.

## Korean

Until December 2026 the Korean starter was twelve fairy tales by 방정환 (Bang Jeong-hwan, died 1931), built from Korean Wikisource by `tools/starters/korean-book.mjs`: public domain, but written in the 1920s, and starter books should be written in the last fifty years. Now ko.epub is built by HiLight in the same way as the Japanese one (`node tools/starters/storybooks-book.mjs ko <folder>`) from the 29 CC BY stories of [Storybooks Korea](https://global-asp.github.io/storybooks-korea/stories/ko/), in modern Korean, ordered by level from 1 to 5; the stories under CC BY-NC are left out. The credits are in Korean on the last page. The 방정환 tales are kept in `tests/fixtures/bang-jeonghwan.epub` (CC BY-SA 4.0 for Wikisource's edits, credited on its last page) for the tests that need them.

## Thai

Global Storybooks has no Thai, and Project Gutenberg's few Thai books are a century old. So th.epub (*นิทานจากหลายประเทศ*, "Stories from many countries") is built by HiLight (`node tools/starters/letsread-book.mjs th <folder of EPUB files>`) from 28 stories in today's Thai from [Let's Read](https://www.letsreadasia.org/), The Asia Foundation's library of picture books: stories first published by Let's Read itself, Pratham Books, Room to Read, Book Dash, African Storybook and CANVAS, all of which began in 2000 or later, and translated into Thai for Let's Read between 2017 and 2024. Only stories under CC BY 4.0 are taken (Let's Read also has many Thai books under CC BY-NC, left out). They are ordered by Let's Read's level (1, 2, 3 and 5), easiest first. Only the story text is taken from Let's Read's own EPUB of each story: not the pictures, the funders' notices, the original publisher's description, a back-cover blurb or an answer key. The credits, with each story's address on Let's Read, are in Thai on the last page.

Eleven more CC BY 4.0 stories (`HELD_OUT` in `tools/starters/letsread-th.mjs`) are kept out of the book on purpose: fresh Thai for checking how well HiLight reads Thai.

## Indonesian

Global Storybooks has no Indonesian, and Project Gutenberg next to none. So id.epub (*Cerita dari Berbagai Negeri*, "Stories from many countries") is built by HiLight in the same way as the Thai book (`node tools/starters/letsread-book.mjs id <folder of EPUB files>`) from 29 stories in today's Indonesian from [Let's Read](https://www.letsreadasia.org/): stories first published by Let's Read itself, Pratham Books, Book Dash, Room to Read, CANVAS and Singapore's National Library Board, translated into Indonesian for Let's Read between 2017 and 2023. Only stories under CC BY 4.0 are taken, by the licence each story's own file names. They are ordered by Let's Read's level (1 to 5), easiest first. The credits, with each story's address on Let's Read, are in Indonesian on the last page.

Fourteen more CC BY 4.0 stories (`HELD_OUT` in `tools/starters/letsread-id.mjs`) are kept out of the book on purpose: fresh Indonesian for checking how well HiLight reads Indonesian.

## Chinese

Gutenberg's Chinese books are a century old (魯迅's *吶喊* of 1923 was the starter until December 2026). So zh.epub is built by HiLight (`node tools/starters/taiwan-chinese-book.mjs <folder>`) from the same 29 CC BY stories as the Norwegian book, in the Mandarin translations of [Global Storybooks](https://global-asp.github.io/storybooks-minnesota/stories/zh/) (by dohliam and Vicky Liu), ordered by level. The site's Mandarin is in Simplified characters; the book is written in Traditional characters with Taiwan's words for things by [OpenCC](https://github.com/BYVoid/OpenCC) (opencc-js, preset cn → twp), a change CC BY allows and the book's last page states. Only the text is taken, not the pictures. The credits are in Chinese on the last page.

## Danish, Dutch, German, Italian, Polish, Portuguese, Spanish and Swedish

Until December 2026 these starters were Gutenberg books: in the spelling of their time (Portuguese *afflicta, creança*; Danish *saa, Kjøbenhavn* and Jutlandic dialect; Swedish *af, öfver, hvilka*; Dutch *zoo, leeren*; German *muß, daß*; Spanish *á, fué*), or, for Polish (*Sklepy cynamonowe*), with a paragraph break at every printed line. Now each is built by HiLight (`node tools/starters/storybooks-book.mjs <language> <folder>`) from the same African Storybook stories as the Norwegian book, in that language's translation on a Global Storybooks site:

| File | Title | Site |
|---|---|---|
| da.epub | Fortællinger fra Global Storybooks | [Børnebøger for Danmark](https://global-asp.github.io/storybooks-danmark/stories/da/) |
| de.epub | Geschichten von Global Storybooks | [Storybooks Minnesota](https://global-asp.github.io/storybooks-minnesota/stories/de/) |
| es.epub | Cuentos de Global Storybooks | [Storybooks Minnesota](https://global-asp.github.io/storybooks-minnesota/stories/es/) |
| it.epub | Storie da Global Storybooks | [Børnebøger for Danmark](https://global-asp.github.io/storybooks-danmark/stories/it/) |
| nl.epub | Verhalen van Global Storybooks | [Storybooks Ireland](https://global-asp.github.io/storybooks-ireland/stories/nl/) (10 stories, levels 1 and 2; Let's Read has no Dutch either, checked 14 December 2026) |
| pl.epub | Opowiadania z Global Storybooks | [Børnebøger for Danmark](https://global-asp.github.io/storybooks-danmark/stories/pl/) |
| pt.epub | Histórias do Global Storybooks | [Storybooks UK](https://global-asp.github.io/storybooks-uk/stories/pt/) (Brazilian Portuguese) |
| sv.epub | Berättelser från Global Storybooks | [Storybooks Minnesota](https://global-asp.github.io/storybooks-minnesota/stories/sv/) |

As in the Norwegian book, only the stories under CC BY 3.0 or CC BY 4.0 are taken (29 in each, 10 in Dutch), ordered by level, the text without the pictures, and the last page credits each story's writer, translator, source and licence in the book's own language. Gutenberg's Ratón Pérez is kept in `tests/fixtures/raton-perez.epub` for the tests that need its pictures and notes.

## Arabic, Hindi, Russian, Turkish, Ukrainian and Vietnamese

These languages had no starter book until December 2026 (Ukrainian came with the language itself, on 24 December). Each is now built by HiLight in the same way (`node tools/starters/storybooks-book.mjs <language> <folder>`), from the same African Storybook stories in that language's translation on a Global Storybooks site:

| File | Title | Site |
|---|---|---|
| ar.epub | قصص من أفريقيا | [Storybooks Arabic](https://global-asp.github.io/storybooks-arabic/stories/ar/) (fully vowelled) |
| hi.epub | अफ़्रीका की कहानियाँ | [Børnebøger for Danmark](https://global-asp.github.io/storybooks-danmark/stories/hi/) |
| ru.epub | Истории из Африки | [Børnebøger for Danmark](https://global-asp.github.io/storybooks-danmark/stories/ru/) (17 stories, levels 1 to 5: the site has 27 Russian stories, ten of them under CC BY-NC) |
| tr.epub | Global Storybooks'tan Hikâyeler | [Børnebøger for Danmark](https://global-asp.github.io/storybooks-danmark/stories/tr/) |
| uk.epub | Історії з Африки | [Storybooks UK](https://global-asp.github.io/storybooks-uk/stories/uk/) |
| vi.epub | Truyện từ Global Storybooks | [Børnebøger for Danmark](https://global-asp.github.io/storybooks-danmark/stories/vi/) |

Only the stories under CC BY 3.0 or CC BY 4.0 are taken (29 in each, 17 in Russian; the ones under CC BY-NC 3.0 are left out), ordered by level, the text without the pictures, and the last page credits each story's writer, translator, source and licence in the book's own language. The Arabic, Hindi and Russian books give their title and African Storybook's name on the title page in their own script, as the Chinese book does, so that no English words are read as unknown ones. The Arabic book's pages are marked right to left (`dir="rtl"`, and the spine's `page-progression-direction="rtl"`). The text is the sites' own, typing slips included.

## Japanese

Until December 2026 the Japanese starter was 芥川龍之介's *羅生門* (1915, Gutenberg 1982): a short classic, but in the literary style of its time and far too hard for a learner. Now ja.epub is built by HiLight in the same way (`node tools/starters/storybooks-book.mjs ja <folder>`) from the 29 CC BY stories of [Storybooks Japan](https://global-asp.github.io/storybooks-japan/stories/ja/), in modern Japanese, ordered by level from 1 to 5; the eleven stories under CC BY-NC are left out. The credits are in Japanese on the last page. *羅生門* is kept in `tests/fixtures/rashomon.epub` for the tests that need it.

## Definitions of the words (definitions-<language>.txt.gz)

Each starter book has a file with the dictionary pages HiLight asks for when its words are looked up, so that a word's definition is there at once, also without internet. The pages are from [English Wiktionary](https://en.wiktionary.org/), written by its contributors, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), shortened to what the app reads. `node tools/starters/build-definitions.mjs <language>` makes the file again: do so after a starter book has been changed, or the way its words are cut or looked up.
