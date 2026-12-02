# Starter books

One public-domain book per language, offered on the start screen: the easiest children's book, fairy tales or folk tales Project Gutenberg has in the language, else a short classic. Every author, and every translator, died before 1955.

`gutenberg/` holds Project Gutenberg's own EPUBs, unchanged. The app ships the books in `public/starters/`, made from these by `node tools/clean-starters.mjs`: each opens on its first story, one story per chapter, without Project Gutenberg's notice and licence, title pages, contents, transcriber's notes, or the English prefaces, notes and vocabularies of the books made for English-speaking learners. How each book is cut is in `books.mjs`.

Project Gutenberg's licence (section 1.C) allows a changed copy of a public-domain text when every reference to Project Gutenberg is removed from it, so the shipped books carry none. This list, kept beside the originals, is where the texts are credited.

After changing how a book is cut, raise `STARTER_EDITION` in `src/app/starter-books.ts` when places in the book move: readers who kept the older cut then get the new one, opened at its start.

| File | Title | Author (died) | Gutenberg |
|---|---|---|---|
| en.epub | A Collection of Beatrix Potter Stories | Beatrix Potter (1943) | [582](https://www.gutenberg.org/ebooks/582.epub3.images) |
| es.epub | Ratón Pérez: cuento infantil | Luis Coloma (1915) | [36558](https://www.gutenberg.org/ebooks/36558.epub3.images) |
| fr.epub | Contes et légendes. 1re Partie | H. A. Guerber (1929) | [18873](https://www.gutenberg.org/ebooks/18873.epub3.images) |
| de.epub | Märchen und Erzählungen für Anfänger. Erster Teil | H. A. Guerber (1929) | [35794](https://www.gutenberg.org/ebooks/35794.epub3.images) |
| it.epub | Lezioni e Racconti per i bambini | Ida Baccini (1911) | [17805](https://www.gutenberg.org/ebooks/17805.epub.noimages) |
| pt.epub | Contos para a infância | Guerra Junqueiro (selector) (1923) | [16429](https://www.gutenberg.org/ebooks/16429.epub3.images) |
| ja.epub | 羅生門 | 芥川龍之介 (1927) | [1982](https://www.gutenberg.org/ebooks/1982.epub3.images) |
| zh.epub | 吶喊 | 魯迅 (1936) | [27166](https://www.gutenberg.org/ebooks/27166.epub3.images) |
| nl.epub | Dubbele Twee: Leesboek voor het vierde leerjaar | Jacob van der Klei (1951) | [29144](https://www.gutenberg.org/ebooks/29144.epub3.images) |
| sv.epub | Helena Nybloms Sagor | Helena Nyblom (1926) | [53173](https://www.gutenberg.org/ebooks/53173.epub3.images) |
| nb.epub | Sult | Knut Hamsun (1952) | [30027](https://www.gutenberg.org/ebooks/30027.epub3.images) |
| da.epub | Fra Mindebo: Jyske Folkeæventyr | Evald Tang Kristensen (1929) | [46278](https://www.gutenberg.org/ebooks/46278.epub3.images) |
| fi.epub | Satukirja lapsille | Peter Christen Asbjørnsen and Jørgen Moe (1885), translated by D. K. Wyyryläinen (1917) | [74758](https://www.gutenberg.org/ebooks/74758.epub3.images) |
| pl.epub | Sklepy cynamonowe | Bruno Schulz (1942) | [8119](https://www.gutenberg.org/ebooks/8119.epub3.images) |

Japanese, Chinese, Norwegian and Polish keep a short classic: Gutenberg has no easier book in them whose rights are clear. No starter book yet for Russian, Korean, Arabic, Hindi, Thai, Vietnamese or Turkish. Those readers get the link to Project Gutenberg's list and their own file.
