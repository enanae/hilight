# What the code asks about each language

Made by `node tools/language-questions/build.mjs`. Don’t edit it by hand: the questions are in `tools/language-questions/questions.mjs`.

The code asks 93 questions about a language, in 257 places in 119 files. Files that belong to one language are not counted; they are listed at the end.

A dot means yes, or that the language has words, steps or files for it. An empty cell means no, or that nobody has looked yet: the code doesn’t tell the two apart.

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
| Does a capital inside a sentence need a look-up of its own? | setting | ● |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Which marks are left out when two spellings are compared? | words |  |  |  |  |  |  |  |  |  | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |
| Which other rules does its spelling have when words are saved and compared? | setting |  |  |  |  |  |  |  |  |  | ● | ● | ● |  | ● |  | ● |  |  |  |  |  |  |  |
| Are some words often printed in another spelling than the dictionary’s? | own steps |  |  |  |  |  |  |  | ● | ● | ● | ● |  | ● |  |  |  |  |  |  |  |  |  |  |
| Can it be written in two sets of characters? | own steps |  |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Are its characters shown with their reading? | setting |  |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Does a sentence need its own rule for where it ends? | own steps |  |  |  |  |  |  |  | ● | ● |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |
| Which short forms end in a full stop inside a sentence (Mr., Sra.)? | words | ● | ● | ● | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  | ● |  | ● | ● |  |
| What does it call a chapter? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |  | ● | ● | ● | ● |  | ● | ● | ● | ● | ● | ● |
| Which quotation marks does it use? | setting |  |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Do its free books come in a notation of their own? | own steps |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Is a line broken at any character, so that a joined line needs no space? | setting |  |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Does it need a book font or line height of its own? | setting |  |  |  |  |  |  | ● | ● | ● | ● |  |  | ● | ● |  |  |  |  |  |  |  |  |  |
| On which side of a vertical line does a mark stand? | setting |  |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |

<details><summary>Where the code asks, and where the answer goes in a description of a language</summary>

- Is it written without spaces between words? Goes in `writing.spacesBetweenWords`. Asked in `text/script.ts#writtenWithoutSpaces`, `text/examples.ts#hasNoSpaces`, `text/book-text.ts#NO_SPACES`, `app/mark-strength.ts#writtenWithoutSpaces`, `app/components/sort/not-a-word.ts#offersNotAWord`, `app/components/settings/MarksTab.tsx#sampleWords`, `import/join-lines.ts#NO_SPACES`, `import/join-lines.ts#HANGUL`, `import/pdf-layout.ts#NO_SPACES`, `import/pdf-layout.ts#wordCount`, `import/plain-text.ts#wordCount`, `practice/phrase-in-sentence.ts#UNSPACED`, `styles/book-words.css#styles`, `phrases/outline.ts#padAlongFor`
- Is it written from right to left? Goes in `writing.rightToLeft`. Asked in `text/script.ts#RIGHT_TO_LEFT`, `app/sample-sentences.ts#fontSample`, `app/sample-sentences.ts#sampleWords`, `app/components/BookText.tsx#LETTER`
- Is it written in another alphabet than the Latin one? Goes in `writing.alphabet`. Asked in `text/foreign-blocks.ts#NOT_LATIN`, `practice/phrase-definition.ts#LATIN_SCRIPT`, `text/foreign-blocks.ts#LATIN_LETTER`, `text/foreign-blocks.ts#OTHER_LETTER`, `practice/phrase-definition.ts#OTHER_SCRIPT`, `text/word-key.ts#withoutAccents`
- Does its alphabet alone tell which language a book is in? Goes in `writing.alphabet`. Asked in `text/script.ts#languageOfScript`, `text/script.ts#SCRIPTS`, `text/script.ts#KANA`, `import/text-encoding.ts#scriptOf`; data: `alphabet`
- Which little words show that a book is in it? Goes in `writing.commonWords`. Asked in `text/language-of-words.ts#COMMON_WORDS`
- Which words tell it apart from a close neighbour? Goes in `writing.wordsUnlikeNeighbour`. Asked in `text/language-of-words.ts#CLOSE`
- Does it write every noun with a capital? Goes in `writing.nounsHaveCapitals`. Asked in `text/word-key.ts#CAPITALISED_NOUNS`, `text/examples.ts#NOUNS_WITH_CAPITALS`, `text/book-names.ts#NOUNS_WITH_CAPITALS`, `text/name-guess.ts#CAPITALS_MEAN_NOTHING`, `forms/registry.ts#CAPITAL_NOUNS`, `phrases/dictionary.ts#NOUN_CAPITALS`, `app/components/word-panel/panel-senses.ts#looksLikeName`, `app/book-words.ts#ordinaryForNames`, `dictionary/compounds.ts#asWritten`, `dictionary/fallback-forms.ts#capitalised`, `dictionary/lookup.ts#find`
- Does a capital inside a sentence need a look-up of its own? Goes in `definitions.capitalInsideSentence`. Asked in `dictionary/casing.ts#lookupCasing`
- Which marks are left out when two spellings are compared? Goes in `writing.savedSpelling`. Asked in `app/join-words.ts#MARKS`, `phrases/expressions.ts#match`, `phrases/expressions.ts#expressionAt`
- Which other rules does its spelling have when words are saved and compared? Goes in `writing.savedSpelling`. Asked in `text/word-key.ts#RULES`, `text/word-key.ts#composed`
- Are some words often printed in another spelling than the dictionary’s? Goes in `dictionaryForm.otherSpellings`. Asked in `phrases/expressions.ts#writtenAs`, `dictionary/hindi-nukta.ts#files`, `dictionary/hindi-nukta.ts#nuktaSpelling`, `dictionary/hindi-spelling.ts`, `forms/arabic-hamza.ts`, `text/analysers/chinese-variants.ts`, `phrases/japanese-spellings.ts`
- Can it be written in two sets of characters? Goes in `writing.twoSetsOfCharacters`. Asked in `app/analysers.ts#conversionKey`, `app/analysers.ts#conversionMessage`, `app/analysers.ts#convertSavedWords`, `app/analysers.ts#planMoves`, `app/open-book.ts#openBookFile`, `reader/book-fonts.ts#bookFontReady`, `vocab/counting-words.ts#shownSpelling`, `vocab/both-scripts.ts#sharesScripts`, `app/variant-spellings.ts#moveVariantSpellings`, `app/chinese-from-book.ts#followFirstChineseBook`
- Are its characters shown with their reading? Goes in `writing.readingAboveCharacters`. Asked in `app/components/HanReading.tsx#HanReading`, `app/components/HanReading.tsx#HAN_RUN`, `app/components/WordReading.tsx#WordReading`, `families/families.ts#shownReading`, `families/families.ts#wordReading`, `dictionary/wiktionary-history.ts#readingAfter`
- Does a sentence need its own rule for where it ends? Goes in `words.divideSentences`. Asked in `text/tokenizer.ts#sentenceBounds`, `text/tokenizer.ts#THAI_SENTENCE_GAP`, `import/plain-text.ts#CJK_SENTENCE_END`, `reader/story-start.ts#hasSentence`, `reader/story-start.ts#lowercaseWords`
- Which short forms end in a full stop inside a sentence (Mr., Sra.)? Goes in `words.abbreviations`. Asked in `text/tokenizer.ts#ENDS_WITH_INITIAL`
- What does it call a chapter? Goes in `writing.chapterWords`. Asked in `reader/story-start.ts#CHAPTER_HEADING`, `import/plain-text.ts#CHAPTER_HEADING`, `app/editions.ts#chapterCore`, `app/components/TocPanel.tsx#NAME_NUMBERED`
- Which quotation marks does it use? Goes in `writing.quotationMarks`. Asked in `app/components/diary/DiaryBook.tsx#quoted`
- Do its free books come in a notation of their own? Stays out of the description: Reading a file format is the job of the code that opens books. Asked in `import/aozora.ts`
- Is a line broken at any character, so that a joined line needs no space? Goes in `writing.linesBreakAnywhere`. Asked in `epub/cjk-line-breaks.ts#CJK`, `import/plain-text.ts#width`
- Does it need a book font or line height of its own? Goes in `writing.bookFont`. Asked in `reader/book-fonts.ts#FACES`, `reader/book-fonts.ts#FACE_SAMPLES`, `styles/book-lang-faces.css#styles`, `styles/book-theme.css#styles`, `styles/reader-area.css#styles`, `styles/start-screen.css#styles`, `styles/vocab-word-page.css#styles`, `styles/word-parts.css#styles`
- On which side of a vertical line does a mark stand? Goes in `writing.markSideInVerticalText`. Asked in `levels/sample.ts#markSide`

</details>

## Dividing text into words

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Does it need a language pack to find its words? | setting |  |  |  |  |  |  | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Can the reader choose between two language packs? | setting |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Which settings of its own does it have? | own steps |  |  |  |  |  |  | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Does the text need a step of its own after it is divided into words? | own steps |  |  | ● |  |  |  |  | ● |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |
| Which short words are joined to the next word by an apostrophe (l’eau)? | words |  |  | ● |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Which short words start with an apostrophe (’t)? | words |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● |  |  |  |  |
| Does a hyphen always join two parts of one word? | setting |  |  |  |  |  |  |  |  |  |  | ● | ● |  |  |  |  | ● |  |  |  |  |  |  |
| Which words are written with a hyphen? | words |  |  | ● |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Which small words can stand inside a name (de la)? | words |  | ● | ● |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  | ● |  |  |  |  |
| Are the names in a book found first, so that its words are divided in the right places? | own steps |  |  |  |  |  |  | ● |  | ● |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |
| Does HiLight suggest which words are names? | setting |  |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Can a word be divided into characters or shorter words with a definition each? | own steps |  |  |  |  |  |  |  | ● | ● |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |

<details><summary>Where the code asks, and where the answer goes in a description of a language</summary>

- Does it need a language pack to find its words? Goes in `words.languagePacks`. Asked in `app/marked-without-pack.ts#PACKED`, `vocab/level-forms.ts#ANALYSED`, `dictionary/wiktionary.ts#ANALYSED`, `app/components/WordListQuestion.tsx#WHY`, `text/analysers/index.ts#ENTRIES`, `text/analysers/index.ts#JAPANESE_SMALL`, `text/analysers/index.ts#JAPANESE_SUDACHI`, `text/analysers/index.ts#KOREAN_KIWI`, `text/analysers/index.ts#allAnalysers`, `app/open-word.ts#GLOSS_SOURCES`
- Can the reader choose between two language packs? Goes in `words.languagePacks`. Asked in `text/analysers/index.ts#CHOICES`, `text/analysers/index.ts#picked`, `app/analysers.ts#startAnalyser`, `app/analysers.ts#takeInJapaneseWords`, `app/components/settings/FixPage.tsx#JAPANESE_OPTIONS`, `app/components/settings/FixPage.tsx#JAPANESE_MEMORY_NOTE`, `app/marked-without-pack.ts#takeInPackWords`, `app/marked-without-pack.ts#KANA_ONLY`
- Which settings of its own does it have? Stays out of the description: The Settings page asks these questions, and the reader answers them. Asked in `app/components/settings/FixPage.tsx#LanguageSentence`, `app/analysers.ts#(file)`, `app/sort-first.tsx#offerTitlePage`
- Does the text need a step of its own after it is divided into words? Goes in `words.afterDividing`. Asked in `text/tokenizer.ts#splitWords`, `app/open-book.ts#loadWordList`, `text/book-text.ts#tokenizeBlock`, `text/book-text.ts#KANA`, `text/tokenizer.ts#KANA_ONLY`, `text/tokenizer.ts#HAS_HAN`, `text/thai-words.ts`, `text/vietnamese-words.ts`
- Which short words are joined to the next word by an apostrophe (l’eau)? Goes in `words.joinedByApostrophe`. Asked in `text/tokenizer.ts#ELIDED_PREFIXES`
- Which short words start with an apostrophe (’t)? Goes in `words.startWithApostrophe`. Asked in `text/tokenizer.ts#PROCLITICS`
- Does a hyphen always join two parts of one word? Goes in `words.hyphenJoins`. Asked in `text/tokenizer.ts#HYPHEN_JOINS`
- Which words are written with a hyphen? Goes in `words.hyphenatedWords`. Asked in `text/hyphenated-words.ts#files`; data: `src/text/hyphenated-words`
- Which small words can stand inside a name (de la)? Goes in `words.smallWordsInNames`. Asked in `text/name-guess.ts#LINKING_WORDS`
- Are the names in a book found first, so that its words are divided in the right places? Stays out of the description: The language pack or the step after dividing does it, and nothing else in the app asks. Asked in `text/analysers/korean-names.ts`, `text/analysers/chinese-names.ts`, `text/thai-names.ts`
- Does HiLight suggest which words are names? Goes in `words.suggestNames`. Asked in `app/names.ts#suggestsNames`, `text/names.ts#HAN`
- Can a word be divided into characters or shorter words with a definition each? Goes in `words.smallerWords`. Asked in `text/character-parts.ts#characterParts`

</details>

## Finding the dictionary form

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Is there a table of word forms? | file |  | ● | ● | ● | ● | ● |  |  |  | ● | ● | ● | ● |  |  | ● | ● | ● | ● | ● | ● | ● | ● |
| Which dictionary form is meant most often? | words |  | ● | ● | ● | ● | ● |  |  |  | ● | ● | ● | ● |  |  | ● | ● | ● | ● | ● | ● | ● | ● |
| How did earlier versions of HiLight choose that form? | own steps |  |  | ● |  | ● | ● |  |  |  | ● | ● |  | ● |  |  |  |  |  | ● | ● | ● | ● |  |
| Which endings can be taken off when no table knows the word? | own steps | ● |  |  | ● |  | ● | ● |  |  | ● |  |  |  |  |  | ● | ● |  | ● | ● | ● | ● | ● |
| Does the table need help with endings it does not list? | own steps |  |  |  |  |  |  |  |  |  | ● |  | ● |  |  |  | ● | ● |  |  |  |  |  |  |
| Does a noun take an -s that means “of”? | setting |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● | ● | ● |  |
| How do participles change their ending? | words |  |  | ● |  | ● | ● |  |  |  |  | ● | ● |  |  |  |  |  | ● | ● |  |  |  |  |
| Which older spellings should be read as today’s? | words |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● | ● |  |
| How do names change their ending? | words |  |  |  |  |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |
| Which pronouns are written onto the end of a verb (dámelo)? | words |  | ● |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Is a printed word shown with the pieces written onto it? | own steps |  | ● |  |  | ● | ● | ● | ● | ● | ● |  |  |  |  |  | ● | ● |  |  |  |  |  | ● |
| Are long words made by joining two (Haustür)? | words |  |  |  | ● |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  | ● | ● | ● | ● | ● |
| Which particle belongs to a verb that stands apart from it (fängt … an)? | words |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● | ● | ● | ● |  |
| Can the last verb of a joined verb be looked up instead? | own steps |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |

<details><summary>Where the code asks, and where the answer goes in a description of a language</summary>

- Is there a table of word forms? Stays out of the description: The list of files made by the build already says so. Asked in the file list; data: `forms`
- Which dictionary form is meant most often? Goes in `dictionaryForm.usualForm`. Asked in `forms/usual.ts#files`; data: `src/forms/usual`
- How did earlier versions of HiLight choose that form? Stays out of the description: It is about HiLight’s past, not the language: it stays with the code that updates saved words. Asked in `forms/usual-lists.ts#EARLIER_LISTS`, `forms/usual-lists.ts#PARTICIPLES_UNDER_VERBS_SINCE`
- Which endings can be taken off when no table knows the word? Goes in `dictionaryForm.withoutEndings`. Asked in `dictionary/fallback-forms.ts#FORMS`, `dictionary/fallback-forms.ts#NORDIC`, `dictionary/fallback-forms.ts#feminineFirst`, `dictionary/fallback-forms.ts#ownFirstLetter`, `dictionary/fallback-forms.ts#arabicForms`, `dictionary/fallback-forms.ts#dutchForms`, `dictionary/fallback-forms.ts#finnishForms`, `dictionary/fallback-forms.ts#englishOwner`, `dictionary/fallback-forms.ts#englishForms`, `dictionary/fallback-forms.ts#indonesianForms`, `dictionary/fallback-forms.ts#fallbackLimit`
- Does the table need help with endings it does not list? Goes in `dictionaryForm.missingFromTable`. Asked in `forms/registry.ts#lookUpForms`
- Does a noun take an -s that means “of”? Goes in `dictionaryForm.genitiveS`. Asked in `forms/registry.ts#GENITIVE_S`, `forms/compound-heads.ts#S_GENITIVE`
- How do participles change their ending? Goes in `dictionaryForm.participleEndings`. Asked in `forms/participles.ts#RULES`, `forms/participle-rows.ts#RULES`
- Which older spellings should be read as today’s? Goes in `dictionaryForm.olderSpellings`. Asked in `forms/older-spellings.ts#OLDER`
- How do names change their ending? Goes in `dictionaryForm.nameEndings`. Asked in `dictionary/name-cases.ts#RULES`
- Which pronouns are written onto the end of a verb (dámelo)? Goes in `dictionaryForm.joinedPronouns`. Asked in `forms/enclitics.ts#ENCLITICS`, `dictionary/joined-pronouns.ts#JOINING`, `text/romance-pieces.ts#PRONOUNS`, `text/romance-pieces.ts#VERB_ENDING`
- Is a printed word shown with the pieces written onto it? Goes in `wordPage.pieces`. Asked in `app/components/word-panel/joined-row.ts#joinedSplit`, `text/analysers/korean-endings.ts`, `text/analysers/japanese-endings.ts`, `text/analysers/chinese-endings.ts`
- Are long words made by joining two (Haustür)? Goes in `dictionaryForm.joinedWords`. Asked in `dictionary/compounds.ts#LINKERS`, `dictionary/compounds.ts#ENDINGS_AFTER_DOUBLE`, `dictionary/compounds.ts#DROPPED_VOWELS`, `dictionary/compounds.ts#NAME_GENITIVES`, `dictionary/compounds.ts#PREFIXES`, `dictionary/compounds.ts#SUFFIXES`, `dictionary/compounds.ts#compoundSplits`, `dictionary/compounds.ts#S_TAKING_ENDINGS`, `dictionary/compounds.ts#TABLE_SPLITS_ONLY`, `dictionary/compounds.ts#tableSplit`, `dictionary/korean-parts.ts#withPartSenses`, `forms/compound-list.ts#LANGUAGES`, `forms/registry.ts#NOUN_ENDINGS`
- Which particle belongs to a verb that stands apart from it (fängt … an)? Goes in `dictionaryForm.separateParticles`. Asked in `text/particle-verbs.ts#CLAUSE_END`, `text/particle-verbs.ts#AFTER_VERB`, `text/particle-verbs.ts#STRANDING`, `text/particle-verbs.ts#NEVER_JOINED`, `text/particle-verbs.ts#ADVERB_NOT_VERB`, `text/particle-verbs.ts#BETWEEN`, `text/particle-verbs.ts#PREPOSITIONS`
- Can the last verb of a joined verb be looked up instead? Goes in `dictionaryForm.lastVerb`. Asked in `forms/last-verb.ts#VERB_LIKE`, `forms/last-verb.ts#withLastVerbs`

</details>

## Definitions

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| What does Wiktionary call it? | setting | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Are some of its words listed under a second language on Wiktionary? | setting |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● |  |  |
| Is the Wiktionary page asked for at the same time as the short answer? | measured |  |  |  |  |  |  | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Does searching Wiktionary find the right dictionary form? | measured |  |  |  |  |  |  |  |  |  |  | ● |  | ● |  |  | ● |  |  |  |  |  |  | ● |
| How are Wiktionary’s notes and labels told apart from definitions? | own steps | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● | ● |  | ● |  |
| Is there a dictionary to download? | file | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which definitions has HiLight written itself? | words |  |  |  | ● |  |  | ● |  |  | ● |  | ● | ● | ● | ● |  | ● |  |  | ● | ● | ● |  |
| Which definitions of grammar words come first? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which sense of a word is the usual one? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which word class does a spelling have most often? | words | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● |  |  |
| What do the words around a word say about its word class? | own steps | ● |  |  |  |  |  | ● | ● | ● | ● | ● | ● |  | ● | ● |  |  | ● | ● | ● | ● | ● |  |
| Does the look-up need steps of its own? | own steps | ● |  |  |  |  |  |  |  | ● | ● |  |  | ● |  |  |  |  |  |  |  |  |  |  |
| Which pronoun means several persons (sie)? | words |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● |  |  |  |  |

<details><summary>Where the code asks, and where the answer goes in a description of a language</summary>

- What does Wiktionary call it? Goes in `definitions.nameOnWiktionary`. Asked in `dictionary/wiktionary.ts#WIKTIONARY_LANGUAGE_NAMES`
- Are some of its words listed under a second language on Wiktionary? Goes in `definitions.secondNameOnWiktionary`. Asked in `dictionary/wiktionary.ts#SISTERS`
- Is the Wiktionary page asked for at the same time as the short answer? Goes in `definitions.askForPageAtOnce`. Asked in `dictionary/wiktionary-lookup.ts#PAGE_ALONGSIDE`, `dictionary/wiktionary-lookup.ts#fetchPage`, `dictionary/wiktionary-lookup.ts#KANA_ONLY`
- Does searching Wiktionary find the right dictionary form? Goes in `definitions.searchFindsForm`. Asked in `dictionary/wiktionary-search.ts#SEARCH_LANGUAGES`
- How are Wiktionary’s notes and labels told apart from definitions? Stays out of the description: It is about how Wiktionary writes its pages: it stays with the code that reads them. Asked in `dictionary/wiktionary.ts#isNote`, `dictionary/wiktionary.ts#entryFrom`, `dictionary/offline-dictionary.ts#definitionHtml`, `dictionary/offline-dictionary.ts#SENSE_GENDER_IN`
- Is there a dictionary to download? Stays out of the description: The list of files made by the build already says so. Asked in `dictionary/offline-dictionary.ts#readSimplePart`; data: `dictionaries`
- Which definitions has HiLight written itself? Goes in `definitions.ownDefinitions`. Asked in `dictionary/word-glosses.ts#files`; data: `src/dictionary/glosses`
- Which definitions of grammar words come first? Goes in `definitions.grammarWords`. Asked in `dictionary/grammar-senses.ts#files`, `dictionary/grammar-senses.ts#grammarSensesOf`, `dictionary/grammar-senses.ts#inEntrysClasses`; data: `src/dictionary/grammar-senses`
- Which sense of a word is the usual one? Goes in `definitions.usualSenses`. Asked in `dictionary/usual-senses.ts#files`, `dictionary/usual-senses.ts#withUsualSenses`, `text/analysers/korean-usual-senses.ts`, `text/analysers/korean-collocations.ts`, `text/analysers/korean-bound-nouns.ts`; data: `src/dictionary/usual-senses`
- Which word class does a spelling have most often? Goes in `definitions.usualWordClass`. Asked in `dictionary/word-types.ts#files`, `text/english-word-class.ts#tables`; data: `word classes`
- What do the words around a word say about its word class? Goes in `definitions.wordClassInSentence`. Asked in `app/class-in-sentence.ts#classInSentence`, `text/degree-words.ts#classFromWordBefore`, `text/degree-words.ts#ADJECTIVE_BEFORE_NOUN`, `text/english-word-class.ts`, `text/chinese-class-in-context.ts`, `text/analysers/japanese-word-class.ts`, `text/analysers/korean-lemma.ts`, `dictionary/arabic-word-class.ts`
- Does the look-up need steps of its own? Goes in `definitions.lookUpSteps`. Asked in `dictionary/ways-to-find.ts#otherHindiSpelling`, `dictionary/other-ways.ts#ownGlosses`, `dictionary/usual-lemma.ts#WRITTEN_WITHOUT_VOWELS`, `dictionary/chinese-reading-order.ts#chineseInCommonReadingOrder`, `dictionary/simple-english.ts#isEnglish`
- Which pronoun means several persons (sie)? Goes in `phrases.pronounForSeveral`. Asked in `app/pronoun-person.ts#FACTS`

</details>

## Phrases and grammar

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Which set phrases does it have? | words | ● | ● | ● | ● | ● | ● |  |  |  | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which grammar patterns are explained? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| How do its verbs work (endings, pronouns, helping verbs)? | words |  | ● | ● | ● | ● | ● |  |  |  |  | ● |  |  |  |  |  |  | ● | ● | ● | ● | ● |  |
| Can a set phrase be found when its first word changes form? | setting |  | ● | ● | ● | ● | ● |  |  |  |  | ● |  |  |  |  | ● |  | ● | ● | ● | ● | ● | ● |
| When do words that look like a set phrase mean something else? | own steps |  |  | ● | ● |  | ● |  |  |  |  |  |  |  |  |  |  |  |  |  | ● | ● | ● |  |
| Which words are grammar words, by type? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● |  | ● | ● |  |  |  | ● | ● | ● | ● | ● | ● | ● | ● |
| Which grammar words does the older, shorter list have? | words | ● | ● | ● | ● | ● | ● |  |  |  | ● |  |  |  |  |  |  |  | ● | ● | ● | ● | ● |  |
| Are many of its words only one or two characters long? | setting |  |  |  |  |  |  | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |

<details><summary>Where the code asks, and where the answer goes in a description of a language</summary>

- Which set phrases does it have? Goes in `phrases.setPhrases`. Asked in `phrases/expressions.ts#files`; data: `src/phrases/expressions` Korean’s stand among its grammar patterns (patterns-ko-phrases.txt), and many Chinese ones in the language pack.
- Which grammar patterns are explained? Goes in `phrases.patterns`. Asked in `phrases/grammar-patterns.ts#files`, `phrases/grammar-patterns.ts#intoName`, `app/expression-here.ts#patternEndHere`; data: `src/phrases/patterns`
- How do its verbs work (endings, pronouns, helping verbs)? Goes in `phrases.verbs`. Asked in `text/verbs.ts#FACTS`
- Can a set phrase be found when its first word changes form? Goes in `phrases.verbs`. Asked in `text/verbs.ts#FACTS`, `text/verbs.ts#MATCHING_ONLY`
- When do words that look like a set phrase mean something else? Goes in `phrases.notThisPhrase`. Asked in `phrases/expressions.ts#PASSIVE`, `phrases/expressions.ts#SUPPLETIVE`, `phrases/expressions.ts#participleBeforeParticle`, `phrases/expressions.ts#MOOD_AFTER`, `phrases/expressions.ts#POLITE_YOU`, `phrases/expressions.ts#particleAtEnd`, `phrases/expressions.ts#joinedVerbAtEnd`, `phrases/expressions.ts#OF`, `phrases/expressions.ts#inNounPlace`
- Which words are grammar words, by type? Goes in `phrases.grammarWords`. Asked in `text/grammar-lists.ts#files`; data: `src/text/grammar`
- Which grammar words does the older, shorter list have? Goes in `phrases.grammarWords`. Asked in `phrases/grammar-words.ts#GRAMMAR`, `phrases/grammar-words.ts#COMMON`
- Are many of its words only one or two characters long? Goes in `phrases.manyShortWords`. Asked in `phrases/grammar-words.ts#SHORT_WORDS`

</details>

## A word’s page and Practice

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Is there a file with tables of its forms? | file | ● | ● | ● | ● | ● | ● | ● | ● |  | ● | ● | ● | ● |  |  | ● |  | ● | ● | ● | ● | ● | ● |
| How are those tables laid out? | words | ● | ● | ● | ● | ● | ● | ● | ● |  | ● | ● | ● | ● |  |  | ● |  | ● | ● | ● | ● | ● | ● |
| Do its nouns have an article that shows their gender? | words |  | ● | ● | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  | ● | ● | ● | ● |  |
| What else is shown beside the word (plural, root, hanja)? | setting |  |  |  | ● |  |  | ● |  |  | ● |  |  |  |  |  |  |  | ● |  |  |  |  |  |
| Is there a file of word families? | file | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |  |  | ● | ● | ● | ● | ● | ● | ● | ● |
| What do its prefixes and endings mean? | words | ● | ● | ● | ● | ● | ● | ● | ● |  |  | ● | ● |  |  |  | ● | ● | ● | ● | ● | ● | ● | ● |
| Is a word’s history shown through its characters? | setting |  |  |  |  |  |  | ● | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Does it count things with measure words? | words |  |  |  |  |  |  |  |  | ● |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |
| Does saying a word twice change what it means? | own steps |  |  |  |  |  |  |  |  | ● |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |
| Are family words used for “I” and “you”? | words |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |
| Does the word panel show the whole sentence? | setting |  |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Can Practice ask for the right form of a word? | setting | ● | ● | ● | ● | ● | ● |  |  |  |  | ● | ● | ● |  |  |  |  | ● | ● | ● | ● | ● | ● |
| Do its words never change form? | setting |  |  |  |  |  |  |  |  | ● |  |  |  |  | ● | ● |  | ● |  |  |  |  |  |  |
| Can an infinitive also be a noun with its own table? | setting |  | ● | ● |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Do its nouns have no gender? | setting | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ● |

<details><summary>Where the code asks, and where the answer goes in a description of a language</summary>

- Is there a file with tables of its forms? Stays out of the description: The list of files made by the build already says so. Asked in `forms/paradigms.ts#PARADIGM_LANGUAGES`; data: `paradigms`
- How are those tables laid out? Goes in `wordPage.formTables`. Asked in `forms/paradigm-layout.ts#LAYOUTS`, `forms/more-layouts.ts#MORE_LAYOUTS`, `forms/paradigm-layout.ts#GRIDS`, `forms/more-layouts.ts#MORE_GRIDS`, `forms/form-meaning.ts#formMeaning`, `forms/form-meaning.ts#PAST_IS_NOW`, `app/components/word-panel/FormCard.tsx#cardHolding`
- Do its nouns have an article that shows their gender? Goes in `wordPage.articles`. Asked in `dictionary/head-facts.ts#ARTICLE_LANGUAGES`, `dictionary/head-facts.ts#singularArticle`, `dictionary/head-facts.ts#pluralArticle`
- What else is shown beside the word (plural, root, hanja)? Goes in `wordPage.besideTheWord`. Asked in `app/components/word-panel/use-head-facts.ts#wanted`, `app/components/word-panel/use-head-facts.ts#afterFor`, `app/components/word-panel/use-head-facts.ts#useHeadFacts`, `app/components/word-panel/use-word-parts.ts#useFamilyHanja`, `app/components/word-panel/use-word-parts.ts#useHanjaToAsk`, `forms/noun-facts.ts#nounFactsFromTable`
- Is there a file of word families? Stays out of the description: The list of files made by the build already says so. Asked in `families/families.ts#FAMILY_LANGUAGES`, `families/families.ts#hanCharacters`, `families/families.ts#characterFacts`, `families/families.ts#HAN_CHARACTER`, `families/families.ts#koreanHanja`, `families/tree.ts#HAN`, `families/word-parts.ts#syllablesWithHanja`; data: `families`
- What do its prefixes and endings mean? Goes in `wordPage.prefixesAndEndings`. Asked in `families/word-parts.ts#AFFIXES`, `dictionary/korean-parts.ts`, `text/analysers/japanese-suffixes.ts`
- Is a word’s history shown through its characters? Goes in `wordPage.historyThroughCharacters`. Asked in `dictionary/word-history.ts#drawnAsCharacters`, `app/components/vocab/WordHistory.tsx#CHARACTER_LANGUAGES`, `app/components/vocab/WordHistory.tsx#useWordHistory`, `app/components/vocab/WordHistory.tsx#HAN`
- Does it count things with measure words? Goes in `wordPage.measureWords`. Asked in `vocab/counting-words.ts#LANGUAGES`
- Does saying a word twice change what it means? Goes in `wordPage.saidTwice`. Asked in `app/components/vocab/WordTables.tsx#useDoubled`
- Are family words used for “I” and “you”? Goes in `wordPage.familyWordsForYou`. Asked in `vocab/address-words.ts#isAddressWord`
- Does the word panel show the whole sentence? Goes in `wordPage.wholeSentenceInPanel`. Asked in `app/components/word-panel/sentence-window.ts#wholeSentence`
- Can Practice ask for the right form of a word? Goes in `practice.chooseForm`. Asked in `practice/choose.ts#FORM_TABLE_CHOOSE`
- Do its words never change form? Goes in `practice.wordsNeverChange`. Asked in `practice/choose.ts#UNCHANGING_CHOOSE`, `practice/choose.ts#unchangingOptions`
- Can an infinitive also be a noun with its own table? Goes in `practice.infinitiveAsNoun`. Asked in `practice/choose.ts#INFINITIVE_NOUNS`
- Do its nouns have no gender? Goes in `practice.nounsHaveGender`. Asked in `practice/choose.ts#GENDERLESS` Asked only of the languages where Practice asks for a form, so Turkish and others are missing here without harm.

</details>

## Translating and reading aloud

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Can sentences be translated into English on the device? | file |  | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Does the text have to be changed before it is translated? | own steps |  |  |  |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Does another program know it under another code? | setting |  |  |  |  |  |  |  |  | ● |  |  |  |  |  |  |  |  |  |  |  | ● |  |  |
| Is there a voice to download? | file | ● | ● | ● | ● | ● | ● | ● | ● |  | ● | ● | ● | ● |  | ● | ● |  | ● | ● | ● | ● | ● | ● |

<details><summary>Where the code asks, and where the answer goes in a description of a language</summary>

- Can sentences be translated into English on the device? Stays out of the description: The list of files made by the build already says so. Asked in the file list; data: `translation`
- Does the text have to be changed before it is translated? Goes in `definitions.beforeTranslating`. Asked in `translate/model-text.ts#asEngineReadsIt`
- Does another program know it under another code? Stays out of the description: It is a fact about the other program, and stays beside the call to it. Asked in `translate/bergamot.ts#ENGINE_CODES`, `translate/translator.ts#CODES`, `app/starter-books.ts#GUTENBERG_CODES`
- Is there a voice to download? Stays out of the description: The list of files made by the build already says so. Asked in the file list; data: `voices`

</details>

## What HiLight offers and says

| Question | Answer is | en | es | fr | de | it | pt | ko | ja | zh | ar | ru | uk | hi | th | vi | tr | id | pl | nl | sv | nb | da | fi |
| --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| What is it called, and is it on the list? | setting | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Which book comes with it? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Does Project Gutenberg have too few books in it? | setting |  |  |  |  |  |  | ● |  |  | ● |  | ● | ● | ● | ● | ● | ● |  |  |  |  |  |  |
| Which sentence and words show how it looks in Settings? | words | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| How many definitions fit, and how many mislead? | measured | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| How well are set phrases and grammar marked? | measured |  | ● | ● | ● | ● | ● | ● | ● | ● |  | ● |  |  |  | ● |  |  |  |  | ● | ● | ● | ● |

<details><summary>Where the code asks, and where the answer goes in a description of a language</summary>

- What is it called, and is it on the list? Goes in `offered.name`. Asked in `app/languages.ts#LANGUAGES`, `app/languages.ts#LANGUAGE_ALIASES`
- Which book comes with it? Goes in `offered.starterBook`. Asked in `app/starter-books.ts#STARTER_BOOKS`
- Does Project Gutenberg have too few books in it? Goes in `offered.fewBooksOnGutenberg`. Asked in `app/starter-books.ts#FEW_ON_GUTENBERG`
- Which sentence and words show how it looks in Settings? Goes in `offered.sample`. Asked in `app/sample-sentences.ts#SAMPLE_SENTENCES`, `app/sample-sentences.ts#SAMPLE_WORDS`, `app/sample-sentences.ts#SAMPLE_FORMS_IN_SENTENCE`, `levels/sample.ts#SAMPLES`, `app/components/settings/stored-downloads.ts#FORM_EXAMPLES`
- How many definitions fit, and how many mislead? Goes in `offered.definitionScore`. Asked in `app/language-scores.ts#LANGUAGE_SCORES`
- How well are set phrases and grammar marked? Goes in `offered.phraseScore`. Asked in `app/language-scores.ts#PHRASE_HELP_SCORES`

</details>

## Where two lists answer the same question differently

Some of these are meant. Each is worth a look before the lists become one.

- **Is it written without spaces between words?**
  - th: yes in `text/script.ts#writtenWithoutSpaces`, `text/examples.ts#hasNoSpaces`, `text/book-text.ts#NO_SPACES`, `app/components/settings/MarksTab.tsx#sampleWords`; no in `app/mark-strength.ts#writtenWithoutSpaces`, `app/components/sort/not-a-word.ts#offersNotAWord`
- **What does it call a chapter?**
  - ko: yes in `import/plain-text.ts#CHAPTER_HEADING`; no in `reader/story-start.ts#CHAPTER_HEADING`, `app/editions.ts#chapterCore`, `app/components/TocPanel.tsx#NAME_NUMBERED`
  - ja: yes in `reader/story-start.ts#CHAPTER_HEADING`, `import/plain-text.ts#CHAPTER_HEADING`, `app/components/TocPanel.tsx#NAME_NUMBERED`; no in `app/editions.ts#chapterCore`
  - zh: yes in `reader/story-start.ts#CHAPTER_HEADING`, `import/plain-text.ts#CHAPTER_HEADING`, `app/components/TocPanel.tsx#NAME_NUMBERED`; no in `app/editions.ts#chapterCore`
  - ar: yes in `import/plain-text.ts#CHAPTER_HEADING`; no in `reader/story-start.ts#CHAPTER_HEADING`, `app/editions.ts#chapterCore`, `app/components/TocPanel.tsx#NAME_NUMBERED`
  - ru: yes in `import/plain-text.ts#CHAPTER_HEADING`, `app/editions.ts#chapterCore`, `app/components/TocPanel.tsx#NAME_NUMBERED`; no in `reader/story-start.ts#CHAPTER_HEADING`
  - hi: yes in `import/plain-text.ts#CHAPTER_HEADING`; no in `reader/story-start.ts#CHAPTER_HEADING`, `app/editions.ts#chapterCore`, `app/components/TocPanel.tsx#NAME_NUMBERED`
  - th: yes in `import/plain-text.ts#CHAPTER_HEADING`; no in `reader/story-start.ts#CHAPTER_HEADING`, `app/editions.ts#chapterCore`, `app/components/TocPanel.tsx#NAME_NUMBERED`
  - vi: yes in `reader/story-start.ts#CHAPTER_HEADING`, `import/plain-text.ts#CHAPTER_HEADING`; no in `app/editions.ts#chapterCore`, `app/components/TocPanel.tsx#NAME_NUMBERED`
  - tr: yes in `reader/story-start.ts#CHAPTER_HEADING`, `import/plain-text.ts#CHAPTER_HEADING`; no in `app/editions.ts#chapterCore`, `app/components/TocPanel.tsx#NAME_NUMBERED`
  - nl: yes in `reader/story-start.ts#CHAPTER_HEADING`, `import/plain-text.ts#CHAPTER_HEADING`, `app/components/TocPanel.tsx#NAME_NUMBERED`; no in `app/editions.ts#chapterCore`
  - fi: yes in `reader/story-start.ts#CHAPTER_HEADING`, `import/plain-text.ts#CHAPTER_HEADING`; no in `app/editions.ts#chapterCore`, `app/components/TocPanel.tsx#NAME_NUMBERED`
- **Does a noun take an -s that means “of”?**
  - sv: yes in `forms/compound-heads.ts#S_GENITIVE`; no in `forms/registry.ts#GENITIVE_S`
  - da: yes in `forms/compound-heads.ts#S_GENITIVE`; no in `forms/registry.ts#GENITIVE_S`
- **Which pronouns are written onto the end of a verb (dámelo)?**
  - it: yes in `dictionary/joined-pronouns.ts#JOINING`, `text/romance-pieces.ts#PRONOUNS`, `text/romance-pieces.ts#VERB_ENDING`; no in `forms/enclitics.ts#ENCLITICS`
  - pt: yes in `text/romance-pieces.ts#PRONOUNS`, `text/romance-pieces.ts#VERB_ENDING`; no in `forms/enclitics.ts#ENCLITICS`, `dictionary/joined-pronouns.ts#JOINING`
- **Is a word’s history shown through its characters?**
  - ko: yes in `app/components/vocab/WordHistory.tsx#CHARACTER_LANGUAGES`; no in `dictionary/word-history.ts#drawnAsCharacters`

## Files that belong to one language

- en: `dictionary/english-forms.ts`, `dictionary/simple-english.ts`, `phrases/english-verb-forms.ts`, `text/english-word-class.ts`
- es: `dictionary/joined-pronouns.ts`, `text/romance-pieces.ts`
- it: `dictionary/joined-pronouns.ts`, `text/romance-pieces.ts`
- pt: `text/romance-pieces.ts`
- ko: `app/hanja-question.ts`, `dictionary/korean-particles.ts`, `dictionary/korean-parts.ts`, `text/analysers/kiwi-urls.ts`, `text/analysers/kiwi.worker.ts`, `text/analysers/korean-bound-nouns.ts`, `text/analysers/korean-collocations.ts`, `text/analysers/korean-endings.ts`, `text/analysers/korean-headwords.ts`, `text/analysers/korean-kiwi.ts`, `text/analysers/korean-lemma.ts`, `text/analysers/korean-names.ts`, `text/analysers/korean-usual-senses.ts`
- ja: `app/both-japanese-packs.ts`, `import/aozora.ts`, `phrases/japanese-spellings.ts`, `text/analysers/ipadic.worker.ts`, `text/analysers/japanese-both-readings.ts`, `text/analysers/japanese-dashes.ts`, `text/analysers/japanese-endings.ts`, `text/analysers/japanese-idioms.ts`, `text/analysers/japanese-ipadic.ts`, `text/analysers/japanese-kana-words.ts`, `text/analysers/japanese-marked-words.ts`, `text/analysers/japanese-split-versions.ts`, `text/analysers/japanese-sudachi-words.ts`, `text/analysers/japanese-sudachi.ts`, `text/analysers/japanese-suffixes.ts`, `text/analysers/japanese-word-class.ts`, `text/analysers/japanese.ts`, `text/analysers/sudachi-glue.d.ts`, `text/analysers/sudachi-urls.ts`, `text/analysers/sudachi.worker.ts`, `text/furigana.ts`
- zh: `app/chinese-from-book.ts`, `dictionary/chinese-reading-order.ts`, `text/analysers/cedict.worker.ts`, `text/analysers/chinese-apart.ts`, `text/analysers/chinese-character-readings.ts`, `text/analysers/chinese-endings.ts`, `text/analysers/chinese-names.ts`, `text/analysers/chinese-pack.ts`, `text/analysers/chinese-places.ts`, `text/analysers/chinese-shared-pieces.ts`, `text/analysers/chinese-split-words.ts`, `text/analysers/chinese-variants.ts`, `text/analysers/chinese-words.ts`, `text/analysers/chinese.ts`, `text/analysers/hanzi-entries.ts`, `text/analysers/hanzi-table.ts`, `text/analysers/pinyin.ts`, `text/analysers/zhuyin.ts`, `text/cedict-wording.ts`, `text/chinese-class-in-context.ts`, `text/chinese-reading-style.ts`, `text/chinese-script.ts`
- ar: `dictionary/arabic-lemma.ts`, `dictionary/arabic-vowels.ts`, `dictionary/arabic-word-class.ts`, `forms/arabic-hamza.ts`, `text/arabic-marks.ts`, `text/arabic-pieces.ts`
- uk: `forms/ukrainian-verbs.ts`
- hi: `dictionary/hindi-nukta.ts`, `dictionary/hindi-spelling.ts`
- th: `text/thai-class-in-context.ts`, `text/thai-names.ts`, `text/thai-words.ts`
- vi: `text/vietnamese-class-in-context.ts`, `text/vietnamese-describing-words.ts`, `text/vietnamese-tone-spelling.ts`, `text/vietnamese-words-list.ts`, `text/vietnamese-words.ts`, `vocab/address-words.ts`
- tr: `forms/turkish-nouns.ts`, `forms/turkish-verbs.ts`, `text/turkish-pieces.ts`
- id: `forms/indonesian-words.ts`, `text/indonesian-pieces.ts`
- fi: `text/finnish-pieces.ts`
