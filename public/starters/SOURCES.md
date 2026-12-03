# Starter books

One free book per language, offered on the start screen: the easiest children's book, fairy tales or folk tales Project Gutenberg has in the language, else a short classic. Each file is Project Gutenberg's own EPUB, unchanged, with Project Gutenberg's licence inside. Every author, and every translator, died before 1955.

The French reader's file is labelled English (its preface is in English); the app opens every starter book in the language listed in `src/app/starter-books.ts`.

| File | Title | Author (died) | Gutenberg |
|---|---|---|---|
| en.epub | A Collection of Beatrix Potter Stories | Beatrix Potter (1943) | [582](https://www.gutenberg.org/ebooks/582.epub3.images) |
| es.epub | Ratón Pérez: cuento infantil | Luis Coloma (1915) | [36558](https://www.gutenberg.org/ebooks/36558.epub3.images) |
| fr.epub | Contes et légendes. 1re Partie | H. A. Guerber (1929) | [18873](https://www.gutenberg.org/ebooks/18873.epub3.images) |
| de.epub | Märchen und Erzählungen für Anfänger. Erster Teil | H. A. Guerber (1929) | [35794](https://www.gutenberg.org/ebooks/35794.epub3.images) |
| it.epub | Lezioni e Racconti per i bambini | Ida Baccini (1911) | [17805](https://www.gutenberg.org/ebooks/17805.epub.noimages) |
| pt.epub | Contos para a infância | Guerra Junqueiro (selector) (1923) | [16429](https://www.gutenberg.org/ebooks/16429.epub3.images) |
| ja.epub | 羅生門 | 芥川龍之介 (1927) | [1982](https://www.gutenberg.org/ebooks/1982.epub3.images) |
| nl.epub | Dubbele Twee: Leesboek voor het vierde leerjaar | Jacob van der Klei (1951) | [29144](https://www.gutenberg.org/ebooks/29144.epub3.images) |
| sv.epub | Helena Nybloms Sagor | Helena Nyblom (1926) | [53173](https://www.gutenberg.org/ebooks/53173.epub3.images) |
| da.epub | Fra Mindebo: Jyske Folkeæventyr | Evald Tang Kristensen (1929) | [46278](https://www.gutenberg.org/ebooks/46278.epub3.images) |
| fi.epub | Satukirja lapsille | Peter Christen Asbjørnsen and Jørgen Moe (1885), translated by D. K. Wyyryläinen (1917) | [74758](https://www.gutenberg.org/ebooks/74758.epub3.images) |
| pl.epub | Sklepy cynamonowe | Bruno Schulz (1942) | [8119](https://www.gutenberg.org/ebooks/8119.epub3.images) |

Japanese and Polish keep a short classic: Gutenberg has no easier book in them whose rights are clear.

## Norwegian

Gutenberg's Norwegian books are in the spelling of their time (Hamsun's *Sult* of 1890 was the starter until December 2026), which would teach a learner forms that today's Bokmål and its dictionary no longer use. So nb.epub is built by HiLight (`node tools/starters/norwegian-book.mjs <folder>`) from [Global Storybooks](https://global-asp.github.io/storybooks-minnesota/stories/nb/): 29 short stories from [African Storybook](https://africanstorybook.org/), translated into modern Bokmål (mostly by Espen Stranger-Johannessen), ordered by level from 1 (one sentence a page) to 5. Only the text is taken, not the pictures.

Only stories under CC BY 3.0 or CC BY 4.0 are in the book; the eleven under CC BY-NC 3.0 are left out, so the book can be shared and changed freely as long as its writers and translators are credited. The book credits each story's writer, translator, source and licence on its last page, in Norwegian.

## Korean

Gutenberg has no Korean book, so ko.epub is built by HiLight (`node tools/starters/korean-book.mjs <folder>`) from Korean Wikisource: twelve fairy tales by 방정환 (Bang Jeong-hwan, died 1931), first published in the children's magazine 《어린이》 between 1923 and 1930. The tales are public domain in Korea (life plus 70 years), in the United States (they were already public domain in Korea in 1996, so their US copyright was never restored) and in the EU. The text is Wikisource's transcription in modern spelling; Wikisource's edits are under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), so the book carries that licence and credits [위키문헌](https://ko.wikisource.org/wiki/저자:방정환) on its last page, in Korean.

No starter book yet for Russian, Arabic, Hindi, Thai, Vietnamese or Turkish. Those readers get the link to Project Gutenberg's list and their own file.

## Chinese

Gutenberg's Chinese books are a century old (魯迅's *吶喊* of 1923 was the starter until December 2026). So zh.epub is built by HiLight (`node tools/starters/taiwan-chinese-book.mjs <folder>`) from the same 29 CC BY stories as the Norwegian book, in the Mandarin translations of [Global Storybooks](https://global-asp.github.io/storybooks-minnesota/stories/zh/) (by dohliam and Vicky Liu), ordered by level. The site's Mandarin is in Simplified characters; the book is written in Traditional characters with Taiwan's words for things by [OpenCC](https://github.com/BYVoid/OpenCC) (opencc-js, preset cn → twp), a change CC BY allows and the book's last page states. Only the text is taken, not the pictures. The credits are in Chinese on the last page.
