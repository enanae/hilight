# What the code asks about each language

Made by `node tools/language-questions/build.mjs`. Don’t edit it by hand: the questions are in `tools/language-questions/questions.mjs`.

The code asks 102 questions about a language, in 147 places in 85 files. Files that belong to one language are not counted; they are listed at the end.

A dot means yes, or that the language has words, steps or files for it. A question mark means that nobody has looked, and an empty cell means no. Where the answer is not in the descriptions in `src/languages/`, an empty cell can also mean that nobody has looked.

## Writing

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Is it written without spaces between words? | setting |  |  |  |  |  |  |  | ● | ● |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |
| Is it written from right to left? | setting |  |  |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Is it written in another alphabet than the Latin one? | setting |  |  |  |  |  |  | ● | ● | ● | ● | ● | ● | ● | ● |  |  |  |  |  |  |  |  |  |
| Does its alphabet alone tell which language a book is in? | setting |  |  |  |  |  |  | ● | ● | ● | ● | ● | ● | ● | ● |  |  |  |  |  |  |  |  |  |
| Which little words show that a book is in it? | words | ● | ● | ● | ● | ● | ● |  |  |  |  |  |  |  |  | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which words tell it apart from a close neighbour? | words |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● | ● |  |
| Does it write every noun with a capital? | setting |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Do ordinary words have a capital inside names of several words (Supreme Court)? | setting | ● | ● | ? | ? | ● | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ? | ? | ? | ? |
| Which words are always a name when they have a capital (John)? | words | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| Which marks are left out when two spellings are compared? | words |  |  |  |  |  |  |  |  |  | ● | ● | ● |  | ● |  | ● |  |  |  |  |  |  |  |
| Which other rules does its spelling have when words are saved and compared? | setting |  |  |  |  |  |  |  |  |  | ● | ● | ● |  | ● |  | ● |  |  |  |  |  |  |  |
| Are some words often printed in another spelling than the dictionary’s? | own steps | ? | ? | ? | ? | ? | ? | ? | ● | ● | ● | ● | ? | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| Can it be written in two sets of characters? | own steps |  |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Are its characters shown with their reading? | setting |  |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Does a sentence need its own rule for where it ends? | own steps |  |  |  |  |  |  |  | ● | ● |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |
| Which short forms end in a full stop inside a sentence (Mr., Sra.)? | words | ● | ● | ● | ● | ● | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ? | ● | ● | ? |
| What does it call a chapter? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which quotation marks does it use? | setting | ? | ? | ? | ? | ? | ? | ? | ● | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| Do its free books come in a notation of their own? | own steps |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Is a line broken at any character, so that a joined line needs no space? | setting |  |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Does it need a book font or line height of its own? | setting |  |  |  |  |  |  | ● | ● | ● | ● |  |  | ● | ● |  |  |  |  |  |  |  |  |  |
| On which side of a vertical line does a mark stand? | setting |  |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |

<details><summary>Where the code asks, and which field of the descriptions has the answer</summary>

- Is it written without spaces between words? Answered in `writing.spacesBetweenWords`. Also asked in `app/components/practice/card-parts.tsx#UNSPACED`, `import/join-lines.ts#NO_SPACES`, `import/join-lines.ts#HANGUL`, `import/pdf-layout.ts#NO_SPACES`, `import/pdf-layout.ts#wordCount`, `import/plain-text.ts#wordCount`, `practice/phrase-in-sentence.ts#UNSPACED`, `styles/book-words.css#styles`, `phrases/outline.ts#padAlongFor`
- Is it written from right to left? Answered in `writing.rightToLeft`. Also asked in `app/components/BookText.tsx#LETTER`
- Is it written in another alphabet than the Latin one? Answered in `writing.alphabet`. Also asked in `text/foreign-blocks.ts#LATIN_LETTER`, `text/foreign-blocks.ts#OTHER_LETTER`, `practice/phrase-definition.ts#OTHER_SCRIPT`, `text/word-key.ts#withoutAccents`
- Does its alphabet alone tell which language a book is in? Answered in `writing.alphabet`. Also asked in `text/script.ts#LETTERS_OF`, `import/text-encoding.ts#scriptOf`
- Which little words show that a book is in it? Answered in `writing.commonWords`. Also asked in no other place
- Which words tell it apart from a close neighbour? Answered in `writing.wordsUnlikeNeighbour`. Also asked in no other place
- Does it write every noun with a capital? Answered in `writing.nounsHaveCapitals`. Also asked in `dictionary/fallback-forms.ts#capitalised`
- Do ordinary words have a capital inside names of several words (Supreme Court)? Answered in `writing.capitalsInLongNames`. Also asked in `dictionary/definition-layers.ts#isNameOfItsOwn`, `dictionary/casing.ts#ordinaryOrName`
- Which words are always a name when they have a capital (John)? Answered in `words.surelyNames`. Also asked in no other place
- Which marks are left out when two spellings are compared? Answered in `writing.savedSpelling`. Also asked in no other place
- Which other rules does its spelling have when words are saved and compared? Answered in `writing.savedSpelling`. Also asked in no other place
- Are some words often printed in another spelling than the dictionary’s? Answered in `dictionaryForm.otherSpellings`. Also asked in `dictionary/hindi-nukta.ts#files`, `dictionary/hindi-nukta.ts#usualHindiSpelling`, `dictionary/spellings-to-try.ts#withCyrillicLetters`, `dictionary/hindi-spelling.ts`, `forms/arabic-hamza.ts`, `text/analysers/chinese-variants.ts`, `phrases/japanese-spellings.ts`
- Can it be written in two sets of characters? Answered in `writing.twoSetsOfCharacters`. Also asked in `reader/book-fonts.ts#bookFontReady`, `app/chinese-from-book.ts#followFirstChineseBook`
- Are its characters shown with their reading? Answered in `writing.readingAboveCharacters`. Also asked in `app/components/HanReading.tsx#HAN_RUN`, `dictionary/wiktionary-history.ts#readingAfter`
- Does a sentence need its own rule for where it ends? Answered in `words.sentenceEndsWithSpace`. Also asked in `text/tokenizer.ts#THAI_SENTENCE_GAP`, `import/plain-text.ts#CJK_SENTENCE_END`, `reader/story-start.ts#hasSentence`, `reader/story-start.ts#lowercaseWords`
- Which short forms end in a full stop inside a sentence (Mr., Sra.)? Answered in `words.titlesWithFullStop`. Also asked in no other place
- What does it call a chapter? Answered in `writing.headingWords`. Also asked in no other place
- Which quotation marks does it use? Answered in `writing.quotationMarks`. Also asked in no other place
- Do its free books come in a notation of their own? Not in the descriptions: Reading a file format is the job of the code that opens books. Asked in `import/aozora.ts`
- Is a line broken at any character, so that a joined line needs no space? Not in the descriptions: It is asked of each character, not of the language: a line of Chinese can stand in a French book. Asked in `epub/cjk-line-breaks.ts#CJK`, `import/plain-text.ts#width`
- Does it need a book font or line height of its own? Answered in `writing.bookFont`. Also asked in `styles/book-lang-faces.css#styles`, `styles/book-theme.css#styles`, `styles/reader-area.css#styles`, `styles/start-screen.css#styles`, `styles/vocab-word-page.css#styles`, `styles/word-parts.css#styles`
- On which side of a vertical line does a mark stand? Answered in `writing.markSideInVerticalText`. Also asked in no other place

</details>

## Dividing text into words

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Does it need a language pack to find its words? | setting |  |  |  |  |  |  | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Can the reader choose between two language packs? | setting |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Which settings of its own does it have? | own steps |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Does the text need a step of its own after it is divided into words? | own steps |  |  | ● |  |  |  |  | ● |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |
| Which short words are joined to the next word by an apostrophe (l’eau)? | words | ? |  | ● | ? | ● | ? |  |  |  |  | ? | ? |  |  | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| Which short words start with an apostrophe (’t)? | words | ? |  | ? | ? | ? | ? |  |  |  |  | ? | ? |  |  | ? | ? | ? | ? | ● | ? | ? | ? | ? |
| Does a hyphen always join two parts of one word? | setting | ? |  |  | ? | ? |  | ? | ? | ? | ? | ● | ● | ? | ? | ? | ? | ● | ? | ? | ? | ? | ? | ? |
| Which words are written with a hyphen? | words |  |  | ● |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Which small words can stand inside a name (de la)? | words | ? | ● | ● | ? | ● | ● |  |  |  |  | ? | ? |  |  | ? | ? | ? | ? | ● | ? | ? | ? | ? |
| Are the names in a book found first, so that its words are divided in the right places? | own steps |  |  |  |  |  |  | ● |  | ● |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |
| Does HiLight suggest which words are names? | setting |  |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Can a word be divided into characters or shorter words with a definition each? | own steps |  |  |  |  |  |  |  | ● | ● |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |

<details><summary>Where the code asks, and which field of the descriptions has the answer</summary>

- Does it need a language pack to find its words? Answered in `words.needsLanguagePack`. Also asked in `app/components/WordListQuestion.tsx#WHY`, `text/analysers/index.ts#ENTRIES`, `text/analysers/index.ts#JAPANESE_SMALL`, `text/analysers/index.ts#JAPANESE_SUDACHI`, `text/analysers/index.ts#KOREAN_KIWI`, `text/analysers/index.ts#allAnalysers`, `app/open-word.ts#GLOSS_SOURCES`
- Can the reader choose between two language packs? Not in the descriptions: One table names the packs of each language, and only Japanese has two to choose from. Asked in `text/analysers/index.ts#CHOICES`, `text/analysers/index.ts#picked`, `app/analysers.ts#savedWordsMoved`, `app/analysers.ts#startAnalyser`, `app/analysers.ts#takeInJapaneseWords`, `app/components/settings/FixPage.tsx#JAPANESE_OPTIONS`, `app/components/settings/FixPage.tsx#JAPANESE_MEMORY_NOTE`, `app/marked-without-pack.ts#takeInPackWords`, `app/marked-without-pack.ts#KANA_ONLY`
- Which settings of its own does it have? Not in the descriptions: The Settings page asks these questions, and the reader answers them. Asked in `app/components/settings/FixPage.tsx#LanguageSentence`, `app/analysers.ts#(file)`, `app/sort-first.tsx#offerTitlePage`
- Does the text need a step of its own after it is divided into words? Answered in `words.afterDividing`. Also asked in `text/book-text.ts#KANA`, `text/tokenizer.ts#KANA_ONLY`, `text/tokenizer.ts#HAS_HAN`, `text/thai-words.ts`, `text/vietnamese-words.ts`
- Which short words are joined to the next word by an apostrophe (l’eau)? Answered in `words.joinedByApostrophe`. Also asked in no other place
- Which short words start with an apostrophe (’t)? Answered in `words.startWithApostrophe`. Also asked in no other place
- Does a hyphen always join two parts of one word? Answered in `words.hyphenJoins`. Also asked in no other place
- Which words are written with a hyphen? Not in the descriptions: Its words stand in a file per language, and having the file is the answer. Asked in `text/hyphenated-words.ts#files`; data: `src/text/hyphenated-words`
- Which small words can stand inside a name (de la)? Answered in `words.smallWordsInNames`. Also asked in no other place
- Are the names in a book found first, so that its words are divided in the right places? Not in the descriptions: The language pack or the step after dividing does it, and nothing else in the app asks. Asked in `text/analysers/korean-names.ts`, `text/analysers/chinese-names.ts`, `text/thai-names.ts`
- Does HiLight suggest which words are names? Answered in `words.suggestNames`. Also asked in `text/names.ts#HAN`
- Can a word be divided into characters or shorter words with a definition each? Answered in `words.smallerWords`. Also asked in `text/character-parts.ts#characterParts`

</details>

## Finding the dictionary form

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Is there a table of word forms? | file | ● | ● | ● | ● | ● | ● |  |  |  | ● | ● | ● | ● |  |  | ● | ● | ● | ● | ● | ● | ● | ● |
| Which dictionary form is meant most often? | words | ● | ● | ● | ● | ● | ● |  |  |  | ● | ● | ● | ● |  |  | ● | ● | ● | ● | ● | ● | ● | ● |
| How did earlier versions of HiLight choose that form? | own steps | ● | ● | ● | ● | ● | ● |  |  |  | ● | ● | ● | ● |  |  | ● | ● | ● | ● | ● | ● | ● | ● |
| Which endings can be taken off when no table knows the word? | own steps | ● |  |  | ● |  | ● | ● |  |  | ● |  |  |  |  |  | ● | ● |  | ● | ● | ● | ● | ● |
| Is the table asked before an ending is guessed? | setting | ? | ? | ? | ● | ? | ? | ● | ? | ? | ? | ? | ? | ? | ? | ? | ● | ● | ? | ● | ● | ● | ● | ● |
| Does the table need help with endings it does not list? | own steps | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ? | ? | ? | ● | ● | ? | ? | ? | ? | ? | ? |
| Does a noun take an -s that means “of”? | setting | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ● | ● | ? |
| Which endings does a participle take, as an adjective does? | words | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ● | ? | ? | ? | ? | ? | ● | ? | ? | ? | ? | ● |
| Do the forms of a participle that agree with a noun belong to its verb? | own steps | ? | ? | ● | ? | ● | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ? | ? | ? | ? |
| Which older spellings should be read as today’s? | words | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ● | ? |
| How do names change their ending? | words | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ● | ? | ? | ? | ? | ? | ● | ? | ? | ? | ? | ? |
| Which small words are written after a hyphen on any word (послухай-но)? | words | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| Which pronouns are written onto the end of a verb (dámelo)? | words | ? | ● | ? | ? | ● | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| Is a printed word shown with the pieces written onto it? | own steps |  | ● |  |  | ● | ● | ● | ● | ● | ● |  |  |  |  |  | ● | ● |  |  |  |  |  | ● |
| Are long words made by joining two (Haustür)? | words | ? | ? | ? | ● | ? | ? | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ● | ● | ● | ● |
| Which particle belongs to a verb that stands apart from it (fängt … an)? | words | ? | ? | ? | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ● | ● | ● | ? |
| Can the last verb of a joined verb be looked up instead? | own steps | ? | ? | ? | ? | ? | ? | ● | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? |

<details><summary>Where the code asks, and which field of the descriptions has the answer</summary>

- Is there a table of word forms? Not in the descriptions: The list of files made by the build already says so. Asked in the file list; data: `forms`
- Which dictionary form is meant most often? Not in the descriptions: Its words stand in a file per language, and having the file is the answer. Asked in `forms/usual.ts#files`; data: `src/forms/usual`
- How did earlier versions of HiLight choose that form? Not in the descriptions: It is about HiLight’s past, not the language: it stays with the code that updates saved words. Asked in `forms/usual-lists.ts#tableReadAsAt`, `forms/usual-lists.ts#EARLIER_LISTS`, `forms/usual-lists.ts#PARTICIPLES_UNDER_VERBS_SINCE`
- Which endings can be taken off when no table knows the word? Not in the descriptions: The answer is a program for each language, and one table names them. Asked in `dictionary/fallback-forms.ts#FORMS`, `dictionary/fallback-forms.ts#NORDIC`, `dictionary/fallback-forms.ts#feminineFirst`, `dictionary/fallback-forms.ts#endingInYaFirst`, `dictionary/fallback-forms.ts#ownFirstLetter`, `dictionary/fallback-forms.ts#arabicForms`, `dictionary/fallback-forms.ts#dutchForms`, `dictionary/fallback-forms.ts#finnishForms`, `dictionary/fallback-forms.ts#englishOwner`, `dictionary/fallback-forms.ts#englishForms`, `dictionary/fallback-forms.ts#indonesianForms`, `dictionary/fallback-forms.ts#fallbackLimit`
- Is the table asked before an ending is guessed? Answered in `dictionaryForm.askedForAForm`. Also asked in no other place
- Does the table need help with endings it does not list? Answered in `dictionaryForm.missingFromTable`. Also asked in no other place
- Does a noun take an -s that means “of”? Answered in `dictionaryForm.genitiveS`. Also asked in no other place
- Which endings does a participle take, as an adjective does? Answered in `dictionaryForm.declinedParticiples`. Also asked in no other place
- Do the forms of a participle that agree with a noun belong to its verb? Answered in `dictionaryForm.agreeingParticiples`. Also asked in no other place
- Which older spellings should be read as today’s? Answered in `dictionaryForm.olderSpellings`. Also asked in no other place
- How do names change their ending? Answered in `wordPage.nameEndings`. Also asked in no other place
- Which small words are written after a hyphen on any word (послухай-но)? Answered in `wordPage.smallWordsAfterHyphen`. Also asked in no other place
- Which pronouns are written onto the end of a verb (dámelo)? Answered in `dictionaryForm.joinedPronouns`. Also asked in no other place
- Is a printed word shown with the pieces written onto it? Not in the descriptions: The answer is a program for each language, and one function chooses it. Asked in `app/components/word-panel/joined-row.ts#joinedSplit`, `text/portuguese-pronouns.ts#pronounsAfterVerb`, `text/analysers/korean-endings.ts`, `text/analysers/japanese-endings.ts`, `text/analysers/chinese-endings.ts`
- Are long words made by joining two (Haustür)? Answered in `dictionaryForm.joinedWords`. Also asked in no other place
- Which particle belongs to a verb that stands apart from it (fängt … an)? Answered in `dictionaryForm.separateParticles`. Also asked in no other place
- Can the last verb of a joined verb be looked up instead? Answered in `dictionaryForm.lastVerb`. Also asked in no other place

</details>

## Definitions

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| What does Wiktionary call it? | setting | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Are some of its words listed under a second language on Wiktionary? | setting |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● |  |  |
| Is the Wiktionary page asked for at the same time as the short answer? | measured | ? |  | ? |  | ? | ? | ● | ? | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| Does searching Wiktionary find the right dictionary form? | measured | ? | ? | ? |  | ? | ? | ? | ? | ? |  | ● | ? | ● | ? | ? | ● | ? |  | ? | ? |  | ? | ● |
| How are Wiktionary’s notes and labels told apart from definitions? | own steps | ● |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  | ● | ● |  | ● |  |
| Is there a dictionary to download? | file | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which definitions has HiLight written itself? | words |  |  |  | ● |  |  | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |  |  | ● | ● | ● |  |
| Which definitions of grammar words come first? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which sense of a word is the usual one? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which word class does a spelling have most often? | words | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● |  |  |
| What do the words around a word say about its word class? | own steps | ● | ● | ● | ? | ● | ● | ● | ● | ● | ● | ● | ● | ? | ● | ● | ? | ? | ● | ● | ● | ● | ● | ? |
| Do the words on both sides of a word tell a verb from a noun? | own steps |  | ● | ● | ● | ● | ● |  |  |  |  |  |  | ● |  |  | ● | ● |  | ● | ● | ● | ● | ● |
| Which words are "what" or "how" in a question and "that" or "as" elsewhere? | own steps |  |  | ● | ● | ● | ● |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  | ● | ● |  |
| Does the look-up need steps of its own? | own steps | ● |  |  |  |  |  |  |  | ● | ● |  |  | ● |  |  |  |  |  |  |  |  |  |  |
| Which pronoun means several persons (sie)? | words | ? | ? | ? | ● | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ? | ? | ? | ? |

<details><summary>Where the code asks, and which field of the descriptions has the answer</summary>

- What does Wiktionary call it? Answered in `definitions.nameOnWiktionary`. Also asked in no other place
- Are some of its words listed under a second language on Wiktionary? Answered in `definitions.secondNameOnWiktionary`. Also asked in no other place
- Is the Wiktionary page asked for at the same time as the short answer? Answered in `definitions.askForPageAtOnce`. Also asked in `dictionary/wiktionary-lookup.ts#fetchPage`, `dictionary/wiktionary-lookup.ts#KANA_ONLY`
- Does searching Wiktionary find the right dictionary form? Answered in `definitions.searchFindsForm`. Also asked in no other place
- How are Wiktionary’s notes and labels told apart from definitions? Not in the descriptions: It is about how Wiktionary writes its pages: it stays with the code that reads them. Asked in `dictionary/offline-dictionary.ts#dictionaryFormIn`, `dictionary/wiktionary.ts#isNote`, `dictionary/wiktionary.ts#entryFrom`, `dictionary/offline-dictionary.ts#definitionHtml`, `dictionary/offline-dictionary.ts#SENSE_GENDER_IN`
- Is there a dictionary to download? Not in the descriptions: The list of files made by the build already says so. Asked in `dictionary/offline-dictionary.ts#readSimplePart`; data: `dictionaries`
- Which definitions has HiLight written itself? Not in the descriptions: Its words stand in a file per language, and having the file is the answer. Asked in `dictionary/reworded-definitions.ts#files`, `dictionary/word-glosses.ts#files`; data: `src/dictionary/glosses`
- Which definitions of grammar words come first? Not in the descriptions: Its words stand in a file per language, and having the file is the answer. Asked in `dictionary/grammar-senses.ts#files`; data: `src/dictionary/grammar-senses`
- Which sense of a word is the usual one? Not in the descriptions: Its words stand in a file per language, and having the file is the answer. Asked in `dictionary/usual-senses.ts#files`, `text/analysers/korean-usual-senses.ts`, `text/analysers/korean-collocations.ts`, `text/analysers/korean-bound-nouns.ts`; data: `src/dictionary/usual-senses`
- Which word class does a spelling have most often? Not in the descriptions: Its words stand in a file per language, and having the file is the answer. Asked in `dictionary/word-types.ts#files`, `text/english-word-class.ts#tables`; data: `word classes`
- What do the words around a word say about its word class? Answered in `definitions.adjectives`. Also asked in `app/class-in-sentence.ts#classInSentence`, `text/english-word-class.ts`, `text/chinese-class-in-context.ts`, `text/analysers/japanese-word-class.ts`, `text/analysers/korean-lemma.ts`, `dictionary/arabic-word-class.ts`
- Do the words on both sides of a word tell a verb from a noun? Not in the descriptions: The answer is a program for each language, and one table names them. Asked in `text/verb-or-noun.ts#RULES`, `text/verb-or-noun.ts#COMMANDS`, `text/verb-or-noun.ts#NOT_AFTER_COMMAND`, `text/verb-or-noun.ts#FIRST_PERSON`, `text/verb-or-noun.ts#SECOND_PERSON`, `text/verb-or-noun.ts#AFTER_NOUN`, `text/verb-or-noun.ts#isUnsaidSubject`, `text/verb-or-noun.ts#GRAMMAR_WORD_RULES`, `text/verb-or-noun.ts#SWEDISH_FEW_OR_GET`
- Which words are "what" or "how" in a question and "that" or "as" elsewhere? Not in the descriptions: Several of its languages have a small program as part of the answer, and one table names them. Asked in `text/question-words.ts#QUESTION_WORDS`
- Does the look-up need steps of its own? Answered in `writing.shortVowelsLeftOut`. Also asked in `dictionary/chinese-reading-order.ts#chineseInCommonReadingOrder`, `dictionary/simple-english.ts#isEnglish`
- Which pronoun means several persons (sie)? Answered in `phrases.pronounForSeveral`. Also asked in no other place

</details>

## Phrases and grammar

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Which set phrases does it have? | words | ● | ● | ● | ● | ● | ● |  |  |  | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which set phrases do everyday sentences use most, to offer as wrong answers in Practice? | words | ● | ● | ● | ● | ● | ● |  |  |  | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which grammar patterns are explained? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| How do its verbs work (endings, pronouns, helping verbs)? | words | ? | ● | ● | ● | ● | ● | ? | ? | ? | ? | ● | ● | ? | ? | ? | ? | ? | ● | ● | ● | ● | ● | ? |
| Can a set phrase be found when its first word changes form? | setting |  | ● | ● | ● | ● | ● | ? | ? | ? | ? | ● |  |  | ? | ? | ● | ? | ● | ● | ● | ● | ● | ● |
| When do words that look like a set phrase mean something else? | own steps |  |  | ● | ● |  | ● | ? | ? | ? | ? | ? | ? |  | ? |  | ? | ? |  |  | ● | ● | ● |  |
| Which words are grammar words, by type? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● |  | ● | ● |  |  |  | ● | ● | ● | ● | ● | ● | ● | ● |
| Which grammar words does the older, shorter list have? | words | ● | ● | ● | ● | ● | ● | ? | ? | ? | ● | ? | ? | ? | ? | ? | ? | ? | ● | ● | ● | ● | ● | ? |
| Are many of its words only one or two characters long? | setting |  |  |  |  |  |  | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |

<details><summary>Where the code asks, and which field of the descriptions has the answer</summary>

- Which set phrases does it have? Not in the descriptions: Its words stand in a file per language, and having the file is the answer. Asked in `phrases/expressions.ts#files`; data: `src/phrases/expressions` Korean’s stand among its grammar patterns (patterns-ko-phrases.txt), and many Chinese ones in the language pack.
- Which set phrases do everyday sentences use most, to offer as wrong answers in Practice? Not in the descriptions: Its phrases stand in a file per language, and having the file is the answer. Asked in `practice/listed-phrases.ts#everyday`; data: `src/practice/everyday-phrases`
- Which grammar patterns are explained? Not in the descriptions: Its words stand in a file per language, and having the file is the answer. Asked in `phrases/grammar-patterns.ts#files`, `phrases/grammar-patterns.ts#intoName`; data: `src/phrases/patterns`
- How do its verbs work (endings, pronouns, helping verbs)? Answered in `phrases.verbs`. Also asked in no other place
- Can a set phrase be found when its first word changes form? Answered in `phrases.expressionMatching`. Also asked in no other place
- When do words that look like a set phrase mean something else? Answered in `phrases.notThisPhrase`. Also asked in no other place
- Which words are grammar words, by type? Not in the descriptions: Its words stand in a file per language, and having the file is the answer. Asked in `text/grammar-lists.ts#files`; data: `src/text/grammar`
- Which grammar words does the older, shorter list have? Answered in `phrases.grammarWords`. Also asked in no other place
- Are many of its words only one or two characters long? Answered in `phrases.manyShortWords`. Also asked in no other place

</details>

## A word’s page and Practice

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Is there a file with tables of its forms? | file | ● | ● | ● | ● | ● | ● | ● | ● |  | ● | ● | ● | ● |  |  | ● |  | ● | ● | ● | ● | ● | ● |
| How are those tables laid out? | words | ● | ● | ● | ● | ● | ● | ● | ● |  | ● | ● | ● | ● |  |  | ● |  | ● | ● | ● | ● | ● | ● |
| Do its nouns have an article that shows their gender? | words |  | ● | ● | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  | ● | ● | ● | ● |  |
| What else is shown beside the word (plural, root, hanja)? | setting | ? | ? | ? | ● | ? | ? | ● | ? | ? | ● | ? | ? | ? | ? | ? | ? | ? | ● | ? | ? | ? | ? | ? |
| Is there a file of word families? | file | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |  |  | ● | ● | ● | ● | ● | ● | ● | ● |
| What do its prefixes and endings mean? | words | ● | ● | ● | ● | ● | ● | ● | ● | ? | ? | ● | ● | ? | ? | ? | ● | ● | ● | ● | ● | ● | ● | ● |
| Is a word’s history shown through its characters? | setting |  |  |  |  |  |  | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Does it count things with measure words? | words |  |  |  |  |  |  | ? | ? | ● |  |  |  |  | ● | ● |  | ? |  |  |  |  |  |  |
| How are its words compared (bigger, biggest)? | own steps | ● | ? | ? | ● | ? | ? | ? | ? | ? | ? | ● | ● | ? | ? | ? | ? | ? | ● | ● | ● | ● | ● | ● |
| Does saying a word twice change what it means? | own steps | ? | ? | ? | ? | ? | ? | ? | ? | ● | ? | ? | ? | ? | ? | ● | ? | ? | ? | ? | ? | ? | ? | ? |
| Are family words used for “I” and “you”? | words | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | ● | ? | ? | ? | ? | ? | ? | ? | ? |
| Does the word panel show the whole sentence? | setting |  |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Can Practice ask for the right form of a word? | setting | ● | ● | ● | ● | ● | ● | ? | ? |  | ? | ● | ● | ● |  |  | ? |  | ● | ● | ● | ● | ● | ● |
| Do its words never change form? | setting |  |  |  |  |  |  |  |  | ● |  |  |  |  | ● | ● |  | ● |  |  |  |  |  |  |
| Can an infinitive also be a noun with its own table? | setting |  | ● | ● |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Do its nouns have no gender? | setting | ● |  |  |  |  |  | ● | ● | ● |  |  |  |  | ● | ● | ● | ● |  |  |  |  |  | ● |
| Does the start of a word change the word before it (l’âne, an apple)? | words | ● |  | ● |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |

<details><summary>Where the code asks, and which field of the descriptions has the answer</summary>

- Is there a file with tables of its forms? Not in the descriptions: The list of files made by the build already says so. Asked in `forms/paradigms.ts#PARADIGM_LANGUAGES`; data: `paradigms`
- How are those tables laid out? Not in the descriptions: The answer is a drawing of tables, long in each language: two files hold them, and only the word page reads them. Asked in `forms/paradigm-layout.ts#LAYOUTS`, `forms/more-layouts.ts#MORE_LAYOUTS`, `forms/paradigm-layout.ts#GRIDS`, `forms/more-layouts.ts#MORE_GRIDS`, `forms/form-meaning.ts#formMeaning`, `forms/form-meaning.ts#PAST_IS_NOW`
- Do its nouns have an article that shows their gender? Answered in `wordPage.articles`. Also asked in no other place
- What else is shown beside the word (plural, root, hanja)? Answered in `wordPage.besideTheWord`. Also asked in no other place
- Is there a file of word families? Not in the descriptions: The list of files made by the build already says so. Asked in `families/families.ts#FAMILY_LANGUAGES`, `families/families.ts#hanCharacters`, `families/families.ts#characterFacts`, `families/families.ts#HAN_CHARACTER`, `families/families.ts#koreanHanja`, `families/tree.ts#HAN`, `families/word-parts.ts#syllablesWithHanja`; data: `families`
- What do its prefixes and endings mean? Answered in `wordPage.prefixesAndEndings`. Also asked in `dictionary/korean-parts.ts`, `text/analysers/japanese-suffixes.ts`
- Is a word’s history shown through its characters? Answered in `wordPage.historyThroughCharacters`. Also asked in `dictionary/word-history.ts#drawnAsCharacters`, `app/components/vocab/WordHistory.tsx#HAN`
- Does it count things with measure words? Answered in `wordPage.measureWords`. Also asked in no other place
- How are its words compared (bigger, biggest)? Answered in `wordPage.comparison`. Also asked in no other place
- Does saying a word twice change what it means? Answered in `wordPage.saidTwice`. Also asked in no other place
- Are family words used for “I” and “you”? Answered in `wordPage.familyWordsForYou`. Also asked in no other place
- Does the word panel show the whole sentence? Answered in `wordPage.wholeSentenceInPanel`. Also asked in no other place
- Can Practice ask for the right form of a word? Answered in `practice.chooseForm`. Also asked in no other place
- Do its words never change form? Answered in `practice.wordsNeverChange`. Also asked in `practice/choose.ts#unchangingOptions`
- Can an infinitive also be a noun with its own table? Answered in `practice.infinitiveAsNoun`. Also asked in no other place
- Do its nouns have no gender? Answered in `practice.nounsHaveGender`. Also asked in no other place
- Does the start of a word change the word before it (l’âne, an apple)? Answered in `practice.startsThatChangeWordBefore`. Also asked in no other place

</details>

## Translating and reading aloud

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Can sentences be translated into English on the device? | file |  | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Does the text have to be changed before it is translated? | own steps |  |  |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Does another program know it under another code? | setting |  |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  | ● |  |  |
| Is there a voice to download? | file | ● | ● | ● | ● | ● | ● | ● | ● |  | ● | ● | ● | ● |  | ● | ● |  | ● | ● | ● | ● | ● | ● |

<details><summary>Where the code asks, and which field of the descriptions has the answer</summary>

- Can sentences be translated into English on the device? Not in the descriptions: The list of files made by the build already says so. Asked in the file list; data: `translation`
- Does the text have to be changed before it is translated? Answered in `writing.twoSetsOfCharacters`. Also asked in no other place
- Does another program know it under another code? Not in the descriptions: It is a fact about the other program, and stays beside the call to it. Asked in `translate/bergamot.ts#ENGINE_CODES`, `translate/translator.ts#CODES`, `app/starter-books.ts#GUTENBERG_CODES`
- Is there a voice to download? Not in the descriptions: The list of files made by the build already says so. Asked in the file list; data: `voices`

</details>

## What HiLight offers and says

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| What is it called, and is it on the list? | setting | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which book comes with it? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Does Project Gutenberg have too few books in it? | setting |  |  |  |  |  |  | ● |  |  | ● |  | ● | ● | ● | ● | ● | ● |  |  |  |  |  |  |
| Which sentence and words show how it looks in Settings? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| How many definitions fit, and how many mislead? | measured | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| How well are set phrases and grammar marked? | measured | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |

<details><summary>Where the code asks, and which field of the descriptions has the answer</summary>

- What is it called, and is it on the list? Answered in `offered.name`. Also asked in `app/languages.ts#LANGUAGE_ALIASES`
- Which book comes with it? Answered in `offered.starterBook`. Also asked in no other place
- Does Project Gutenberg have too few books in it? Answered in `offered.fewBooksOnGutenberg`. Also asked in no other place
- Which sentence and words show how it looks in Settings? Answered in `offered.sample`. Also asked in no other place
- How many definitions fit, and how many mislead? Answered in `offered.definitionScore`. Also asked in no other place
- How well are set phrases and grammar marked? Answered in `offered.phraseScore`. Also asked in no other place

</details>

## Files that belong to one language

- en: `app/components/word-panel/use-in-english.ts`, `dictionary/english-forms.ts`, `dictionary/simple-english.ts`, `languages/english.ts`, `languages/reading/english.ts`, `phrases/english-verb-forms.ts`, `phrases/gap-english.ts`, `phrases/words-in-english.ts`, `text/english-word-class.ts`
- es: `dictionary/joined-pronouns.ts`, `text/romance-pieces.ts`
- it: `dictionary/joined-pronouns.ts`, `text/romance-pieces.ts`
- pt: `text/romance-pieces.ts`
- ko: `app/hanja-question.ts`, `dictionary/korean-particles.ts`, `dictionary/korean-parts.ts`, `languages/korean.ts`, `languages/reading/korean.ts`, `text/analysers/kiwi-urls.ts`, `text/analysers/kiwi.worker.ts`, `text/analysers/korean-book-nouns.ts`, `text/analysers/korean-bound-nouns.ts`, `text/analysers/korean-collocations.ts`, `text/analysers/korean-endings.ts`, `text/analysers/korean-headwords.ts`, `text/analysers/korean-kiwi.ts`, `text/analysers/korean-lemma.ts`, `text/analysers/korean-misreadings.ts`, `text/analysers/korean-names.ts`, `text/analysers/korean-usual-senses.ts`
- ja: `app/both-japanese-packs.ts`, `import/aozora.ts`, `languages/japanese.ts`, `languages/reading/japanese.ts`, `phrases/japanese-spellings.ts`, `text/analysers/ipadic.worker.ts`, `text/analysers/japanese-both-readings.ts`, `text/analysers/japanese-dashes.ts`, `text/analysers/japanese-endings.ts`, `text/analysers/japanese-idioms.ts`, `text/analysers/japanese-ipadic.ts`, `text/analysers/japanese-kana-words.ts`, `text/analysers/japanese-marked-words.ts`, `text/analysers/japanese-misreadings.ts`, `text/analysers/japanese-split-versions.ts`, `text/analysers/japanese-sudachi-words.ts`, `text/analysers/japanese-sudachi.ts`, `text/analysers/japanese-suffixes.ts`, `text/analysers/japanese-word-class.ts`, `text/analysers/japanese.ts`, `text/analysers/sudachi-glue.d.ts`, `text/analysers/sudachi-urls.ts`, `text/analysers/sudachi.worker.ts`, `text/furigana.ts`
- zh: `app/chinese-from-book.ts`, `dictionary/chinese-reading-order.ts`, `languages/chinese.ts`, `languages/reading/chinese.ts`, `text/analysers/cedict.worker.ts`, `text/analysers/chinese-apart.ts`, `text/analysers/chinese-character-readings.ts`, `text/analysers/chinese-endings.ts`, `text/analysers/chinese-names.ts`, `text/analysers/chinese-pack.ts`, `text/analysers/chinese-places.ts`, `text/analysers/chinese-shared-pieces.ts`, `text/analysers/chinese-split-words.ts`, `text/analysers/chinese-variants.ts`, `text/analysers/chinese-words.ts`, `text/analysers/chinese.ts`, `text/analysers/hanzi-entries.ts`, `text/analysers/hanzi-table.ts`, `text/analysers/pinyin.ts`, `text/analysers/zhuyin.ts`, `text/cedict-wording.ts`, `text/chinese-class-in-context.ts`, `text/chinese-reading-style.ts`, `text/chinese-script.ts`
- ar: `dictionary/arabic-lemma.ts`, `dictionary/arabic-vowels.ts`, `dictionary/arabic-word-class.ts`, `forms/arabic-hamza.ts`, `languages/arabic.ts`, `languages/reading/arabic.ts`, `text/arabic-marks.ts`, `text/arabic-pieces.ts`
- uk: `forms/ukrainian-verbs.ts`, `languages/reading/ukrainian.ts`, `languages/ukrainian.ts`
- hi: `dictionary/hindi-nukta.ts`, `dictionary/hindi-spelling.ts`, `languages/hindi.ts`, `languages/reading/hindi.ts`, `text/hindi-second-verb.ts`
- th: `app/thai-words-apart.ts`, `languages/reading/thai.ts`, `languages/thai.ts`, `text/thai-class-in-context.ts`, `text/thai-names.ts`, `text/thai-syllable-parts.ts`, `text/thai-words-across.ts`, `text/thai-words-told-apart.ts`, `text/thai-words.ts`
- vi: `languages/reading/vietnamese.ts`, `languages/vietnamese-family-words.ts`, `languages/vietnamese.ts`, `text/vietnamese-class-in-context.ts`, `text/vietnamese-describing-words.ts`, `text/vietnamese-tone-spelling.ts`, `text/vietnamese-words-list.ts`, `text/vietnamese-words.ts`
- tr: `dictionary/turkish-endings.ts`, `forms/turkish-nouns.ts`, `forms/turkish-verbs.ts`, `forms/turkish-words.ts`, `languages/reading/turkish.ts`, `languages/turkish.ts`, `text/turkish-pieces.ts`
- id: `forms/indonesian-words.ts`, `languages/indonesian.ts`, `languages/reading/indonesian.ts`, `text/indonesian-pieces.ts`
- fi: `languages/finnish-participles.ts`, `languages/finnish.ts`, `languages/reading/finnish.ts`, `text/finnish-pieces.ts`
