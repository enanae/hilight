# One description for each language

Today the facts about a language are spread over the app: 117 files ask which language they are dealing with. [The table of questions](../language-questions.md) lists what they want to know, and each language's answer. This page says how those answers can stand in one place per language, so that adding or correcting a language means editing that place.

The questions move into the app one at a time, to [`src/languages/`](../../src/languages/), which has one file for each language. A question that has moved there is marked "Answered there now" under its table in the list of questions. The files on this page are the plan for the rest.

- [`shape.ts`](shape.ts) is the shape every language fills in.
- [`spanish.ts`](spanish.ts) and [`korean.ts`](korean.ts) try it out on two languages that differ a lot. Long lists are cut short there.

## The rules behind the shape

1. **Every question needs an answer.** The answer is a value, `'no'`, or `'not checked'`. Leaving a field out is an error in the type check. Today an empty place can mean "no" or "nobody has looked", and nobody can tell which. An answer that more than half of the languages share stands once, in [`most-languages.ts`](../../src/languages/most-languages.ts), and a language's own file says only where it differs. The test `tests/language-descriptions.test.ts` lists the languages that rely on each shared answer. It fails for a new language until every one of those questions has been answered for it.
2. **The code asks for the fact, not for the language.** `if (language === 'de')` becomes "does this language write its nouns with a capital?". A new language then gets the right behaviour from its answers.
3. **A fact stands in one place.** Spanish pronouns joined to a verb are listed twice today, and the capitals of German nouns eight times.
4. **An answer is one of four things:** a setting, a list of words, a step of code that only some languages need, or a number from a test. A number carries the day it was measured.
5. **Steps have a fixed place.** A language can add a step after the text is divided into words, or put the definitions in another order, but it can't change the look-up from the inside.
6. **There are two parts.** `LanguageBasics` is small and always loaded, because HiLight has to guess the language of a book before it is opened. `LanguageDetails` is fetched with the book, so that a reader of Spanish never downloads what is only for Korean.
7. **What a file list already knows is not written again.** Whether there is a voice or a dictionary to download follows from the files.

## What the trial on Spanish and Korean showed

Of the 93 questions, 81 have a place in the description. They fit in 76 fields, because some questions ask the same thing in two ways. Both languages fill in every field, and both pass the type check.

Filling them in changed the shape in five places:

- Korean's language pack finds the dictionary form, the word class and the names itself. The word class can therefore be answered with "the language pack says".
- The pieces of a printed word come from the form table in Spanish and from the language pack in Korean. The step is given both.
- Korean's set phrases are written as grammar patterns, because their verbs change form inside the phrase. A language can name several files.
- The usual sense of a word is a file for Spanish and depends on the word class in Korean. Both are allowed.
- Whether to ask for the whole Wiktionary page at once rests on a test, and only a comment said when it was made. The day is now part of the answer.

For 9 questions about Spanish and 15 about Korean, nothing in the code shows that anyone has looked. They say `'not checked'`.

### What doesn't fit, and where it stays

| Fact | Where it stays |
| --- | --- |
| Which files there are to download (6 questions: word forms, form tables, dictionary, word families, translation, voice) | The list of files, made by the build |
| How earlier versions chose a dictionary form | The code that updates saved words. It is about HiLight's past |
| How Wiktionary writes its notes | The code that reads Wiktionary's pages |
| Which code another program uses for a language | Beside the call to that program |
| Settings only one language has, such as hanja beside Korean words | The Settings page. The reader answers them |
| How a kind of book file is written, such as Aozora's | The code that opens books |
| How names are found in a Korean, Chinese or Thai book | The language pack, or the step after dividing |
| Line height and spacing on the page | The style sheets, which can't read the description. The book font is in the description |
| Which alphabet a piece of text is in | The code that looks at the text. A Spanish book can hold a Korean word |
| What the English of a definition says | A description of the reader's language, if HiLight explains words in more languages than English one day |

## Order of the move

`lookup.ts` is divided into steps first. Then the questions move, one or a few at a time, each for all 23 languages at once. Moving Spanish and Korean first was the earlier plan, but every question would then have been answered in two places until the last language had moved. Each move is measured before and after in every language it touches. `node tools/language-questions/build.mjs --count` says how many files still ask which language it is; the goal is at most 15.
