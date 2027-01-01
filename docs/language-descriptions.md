# One description for each language

What HiLight knows about a language stands in one place, in [`src/languages/`](../src/languages/). Each language has two files there. `src/languages/spanish.ts` has what the start page and the look-up need: how Spanish is written, divided into words and looked up. `src/languages/reading/spanish.ts` has what matters only once a book is open: phrases, the word's page and Practice. It is loaded with the book, because the start page must be quick on a slow phone. Adding or correcting a language means editing those two files. [The table of questions](language-questions.md) shows what the code wants to know about a language, and each language's answer.

- [`shape.ts`](../src/languages/shape.ts) says which questions there are, and what each one means, for both files.
- [`most-languages.ts`](../src/languages/most-languages.ts) has the answers that more than half of the languages share. The second file has [its own](../src/languages/reading/most-languages.ts).
- [`all.ts`](../src/languages/all.ts) lists the languages. `descriptionOf(code)` gives the description of one, and `readingDescriptionOf(code)` in [`reading/all.ts`](../src/languages/reading/all.ts) the second half.
- [`others.ts`](../src/languages/others.ts) has the few facts HiLight needs about languages it does not offer, because a book can be in one of them.

## The rules

1. **Every question needs an answer.** The answer is a value, `'no'`, or `'not checked'`. Leaving one out is an error in the type check. A language's own files say only where it differs from the shared answers. The test `tests/language-descriptions.test.ts` lists the languages that rely on each shared answer, and it fails for a new language until each of those questions has been looked at for it.
2. **The code asks for the fact, not for the language.** `if (language === 'de')` becomes "does this language write its nouns with a capital?". A new language then gets the right behaviour from its answers.
3. **A fact stands in one place.**
4. **An answer is one of four things:** a setting, a list of words, a step of code that only some languages need, or a number from a test. A number carries the day it was measured.
5. **What a list of files already knows is not written again.** Whether there is a voice or a dictionary to download follows from the files.

## What stays outside the descriptions

| Fact | Where it stays |
| --- | --- |
| Which files there are to download (word forms, form tables, dictionary, word families, translation, voice) | The list of files, made by the build |
| Long lists of words: HiLight's own definitions, usual senses, grammar words, set phrases, grammar patterns | One file per language, fetched with the book. Having the file is the answer |
| Which endings to take off when no table knows the word, and how a printed word is divided into the pieces written onto it | One table or function each, which names a program per language |
| How the tables of a word's forms are laid out | `src/forms/paradigm-layout.ts` and `src/forms/more-layouts.ts` |
| What the words around a word say about its class, where only one language needs the step | `src/app/class-in-sentence.ts` |
| Whether the words on both sides of a word make it a verb or a noun | `src/text/verb-or-noun.ts`, which names the rules of each language |
| Which words are "what" or "how" in a question and "that" or "as" elsewhere | `src/text/question-words.ts`, which names the words and steps of each language |
| Which language packs there are, and the choice between two for Japanese | `src/text/analysers/index.ts` |
| How earlier versions chose a dictionary form | The code that updates saved words. It is about HiLight's past |
| How Wiktionary writes its notes, and which code another program uses for a language | Beside the code that reads the page or calls the program |
| Settings only one language has, such as hanja beside Korean words | The Settings page. The reader answers them |
| How a kind of book file is written, such as Aozora's | The code that opens books |
| How names are found in a Korean, Chinese or Thai book | The language pack, or the step after dividing |
| Line height and spacing on the page | The style sheets, which can't read the description |
| Which alphabet a piece of text is in | The code that looks at the text. A Spanish book can hold a Korean word |
| What the English of a definition says | The code that reads definitions, for as long as HiLight explains words in English only |

## Adding a language

1. Write its two files, and add it to the lists in `src/languages/all.ts` and `src/languages/reading/all.ts`. The type check names each question that has no shared answer. If the language is in `others.ts`, take it out there.
2. Run `npx vitest run tests/language-descriptions.test.ts`. It names each shared answer the language now relies on. Look at every one for this language before adding its code to the list in the test.
3. Add its starter book to `public/starters/`, and its other files: the table of word forms, the dictionary to download, set phrases, grammar words. `docs/language-questions.md` shows which files the other languages have.
4. Measure how well its definitions fit, and write the score in its file. `tests/language-scores.test.ts` fails until then.
5. Where the language needs steps of its own, write them as a file for that language, and add it to the table or function named above under "What stays outside the descriptions".

Tried with Czech on 26 December 2026, without its book, word forms and score: two new files and a line in each of the two lists were enough for the app to know the language. Ukrainian, added two days earlier, needed changes in 20 files of the app.

## Before a change

`node tools/language-questions/build.mjs` writes the table of questions again. It fails when a new place in the code asks which language it is and nobody has said in `tools/language-questions/questions.mjs` what it wants to know. With `--count` it only says how many places and files ask. A change to an answer is measured before and after in every language it touches (`node tools/compare-lookups/compare.mjs`).
