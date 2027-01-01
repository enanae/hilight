/**
 * What each place in the code wants to know about a language, sorted by hand. scan.mjs finds the places; this file
 * says which question each one asks. build.mjs puts the two together into docs/language-questions.md.
 *
 * A question has:
 * - `ask`: the question in plain words.
 * - `answer`: what kind of answer it takes, which decides where it goes in a description of a language:
 *   'setting' (yes, no, or one of a few values), 'words' (a list or a table of the language's words or endings),
 *   'code' (steps of its own that only this language needs), 'file' (which files HiLight has for it) or
 *   'measured' (a number or a choice that came out of a test).
 * - `goesIn`: the field of the descriptions in src/languages/ that answers it. Any answer there but 'no' counts as a yes
 *   to the question. The places beside it look at the letters of a text, or ask one thing more.
 *   `noIs`: the answer there that means no, where it is another: 'Latin', or 'yes' where the question is asked the
 *   other way round.
 * - `staysOut`: why it is not in the descriptions.
 * - `lists`: the places that each give the whole answer, as a list of languages.
 * - `places`: the other places that ask it. Their languages are the answer only where there is no field, no list and no data.
 * - `data`: a data file that knows the answer (build.mjs reads it).
 * - `yes`: the languages for which the answer is yes, read by hand, where the code names the letters and not the
 *   language, or names it for another reason too.
 * - `own`: files of one language (OWN_FILES) that answer it for that language, beside or instead of the lists.
 * - `alsoIn`: other places the scan doesn't find.
 */

/** @typedef {{ ask: string, goesIn?: string, staysOut?: string, answer: 'setting' | 'words' | 'code' | 'file' | 'measured', noIs?: string, lists?: string[], places?: string[], data?: string, yes?: string[], own?: Record<string, string[]>, alsoIn?: string[], note?: string }} Question */

/** @type {{ area: string, questions: Question[] }[]} */
export const AREAS = [
  {
    area: 'Writing',
    questions: [
      {
        ask: 'Is it written without spaces between words?',
        goesIn: 'writing.spacesBetweenWords',
        answer: 'setting',
        noIs: 'yes',
        places: ['app/components/practice/card-parts.tsx#UNSPACED', 'import/join-lines.ts#NO_SPACES', 'import/join-lines.ts#HANGUL', 'import/pdf-layout.ts#NO_SPACES', 'import/pdf-layout.ts#wordCount', 'import/plain-text.ts#wordCount', 'practice/phrase-in-sentence.ts#UNSPACED', 'styles/book-words.css#styles'],
        alsoIn: ['phrases/outline.ts#padAlongFor'],
      },
      { ask: 'Is it written from right to left?', goesIn: 'writing.rightToLeft', answer: 'setting', places: ['app/components/BookText.tsx#LETTER'] },
      { ask: 'Is it written in another alphabet than the Latin one?', goesIn: 'writing.alphabet', answer: 'setting', noIs: 'Latin', places: ['text/foreign-blocks.ts#LATIN_LETTER', 'text/foreign-blocks.ts#OTHER_LETTER', 'practice/phrase-definition.ts#OTHER_SCRIPT', 'text/word-key.ts#withoutAccents'] },
      { ask: 'Does its alphabet alone tell which language a book is in?', goesIn: 'writing.alphabet', answer: 'setting', noIs: 'Latin', places: ['text/script.ts#LETTERS_OF', 'import/text-encoding.ts#scriptOf'] },
      { ask: 'Which little words show that a book is in it?', goesIn: 'writing.commonWords', answer: 'words' },
      { ask: 'Which words tell it apart from a close neighbour?', goesIn: 'writing.wordsUnlikeNeighbour', answer: 'words' },
      {
        ask: 'Does it write every noun with a capital?',
        goesIn: 'writing.nounsHaveCapitals',
        answer: 'setting',
       
        places: ['dictionary/fallback-forms.ts#capitalised'],
      },
      { ask: 'Do ordinary words have a capital inside names of several words (Supreme Court)?', goesIn: 'writing.capitalsInLongNames', answer: 'setting', places: ['dictionary/definition-layers.ts#isNameOfItsOwn', 'dictionary/casing.ts#ordinaryOrName'] },
      { ask: 'Which words are always a name when they have a capital (John)?', goesIn: 'words.surelyNames', answer: 'words' },
      { ask: 'Which marks are left out when two spellings are compared?', goesIn: 'writing.savedSpelling', answer: 'words' },
      { ask: 'Which other rules does its spelling have when words are saved and compared?', goesIn: 'writing.savedSpelling', answer: 'setting' },
      { ask: 'Are some words often printed in another spelling than the dictionary’s?', goesIn: 'dictionaryForm.otherSpellings', answer: 'code', places: ['dictionary/hindi-nukta.ts#files', 'dictionary/hindi-nukta.ts#usualHindiSpelling', 'dictionary/spellings-to-try.ts#withCyrillicLetters'], own: { hi: ['dictionary/hindi-spelling.ts'], ar: ['forms/arabic-hamza.ts'], zh: ['text/analysers/chinese-variants.ts'], ja: ['phrases/japanese-spellings.ts'] } },
      { ask: 'Can it be written in two sets of characters?', goesIn: 'writing.twoSetsOfCharacters', answer: 'code', places: ['reader/book-fonts.ts#bookFontReady', 'app/chinese-from-book.ts#followFirstChineseBook'] },
      { ask: 'Are its characters shown with their reading?', goesIn: 'writing.readingAboveCharacters', answer: 'setting', places: ['app/components/HanReading.tsx#HAN_RUN', 'dictionary/wiktionary-history.ts#readingAfter'] },
      { ask: 'Does a sentence need its own rule for where it ends?', goesIn: 'words.sentenceEndsWithSpace', answer: 'code', places: ['text/tokenizer.ts#THAI_SENTENCE_GAP', 'import/plain-text.ts#CJK_SENTENCE_END', 'reader/story-start.ts#hasSentence', 'reader/story-start.ts#lowercaseWords'], yes: ['ja', 'zh', 'th'] },
      { ask: 'Which short forms end in a full stop inside a sentence (Mr., Sra.)?', goesIn: 'words.titlesWithFullStop', answer: 'words' },
      { ask: 'What does it call a chapter?', goesIn: 'writing.headingWords', answer: 'words' },
      { ask: 'Which quotation marks does it use?', goesIn: 'writing.quotationMarks', answer: 'setting' },
      { ask: 'Do its free books come in a notation of their own?', staysOut: 'Reading a file format is the job of the code that opens books.', answer: 'code', own: { ja: ['import/aozora.ts'] } },
      { ask: 'Is a line broken at any character, so that a joined line needs no space?', staysOut: 'It is asked of each character, not of the language: a line of Chinese can stand in a French book.', answer: 'setting', places: ['epub/cjk-line-breaks.ts#CJK', 'import/plain-text.ts#width'], yes: ['ja', 'zh'] },
      { ask: 'Does it need a book font or line height of its own?', goesIn: 'writing.bookFont', answer: 'setting', lists: ['styles/book-lang-faces.css#styles', 'styles/book-theme.css#styles'], places: ['styles/reader-area.css#styles', 'styles/start-screen.css#styles', 'styles/vocab-word-page.css#styles', 'styles/word-parts.css#styles'] },
      { ask: 'On which side of a vertical line does a mark stand?', goesIn: 'writing.markSideInVerticalText', answer: 'setting' },
    ],
  },
  {
    area: 'Dividing text into words',
    questions: [
      {
        ask: 'Does it need a language pack to find its words?',
        goesIn: 'words.needsLanguagePack',
        answer: 'setting',
       
        places: ['app/components/WordListQuestion.tsx#WHY', 'text/analysers/index.ts#ENTRIES', 'text/analysers/index.ts#JAPANESE_SMALL', 'text/analysers/index.ts#JAPANESE_SUDACHI', 'text/analysers/index.ts#KOREAN_KIWI', 'text/analysers/index.ts#allAnalysers', 'app/open-word.ts#GLOSS_SOURCES'],
      },
      { ask: 'Can the reader choose between two language packs?', staysOut: 'One table names the packs of each language, and only Japanese has two to choose from.', answer: 'setting', lists: ['text/analysers/index.ts#CHOICES', 'text/analysers/index.ts#picked'], places: ['app/analysers.ts#savedWordsMoved', 'app/analysers.ts#startAnalyser', 'app/analysers.ts#takeInJapaneseWords', 'app/components/settings/FixPage.tsx#JAPANESE_OPTIONS', 'app/components/settings/FixPage.tsx#JAPANESE_MEMORY_NOTE', 'app/marked-without-pack.ts#takeInPackWords', 'app/marked-without-pack.ts#KANA_ONLY'] },
      { ask: 'Which settings of its own does it have?', staysOut: 'The Settings page asks these questions, and the reader answers them.', answer: 'code', places: ['app/components/settings/FixPage.tsx#LanguageSentence', 'app/analysers.ts#(file)', 'app/sort-first.tsx#offerTitlePage'] },
      { ask: 'Does the text need a step of its own after it is divided into words?', goesIn: 'words.afterDividing', answer: 'code', places: ['text/book-text.ts#KANA', 'text/tokenizer.ts#KANA_ONLY', 'text/tokenizer.ts#HAS_HAN'], own: { th: ['text/thai-words.ts'], vi: ['text/vietnamese-words.ts'] } },
      { ask: 'Which short words are joined to the next word by an apostrophe (l’eau)?', goesIn: 'words.joinedByApostrophe', answer: 'words' },
      { ask: 'Which short words start with an apostrophe (’t)?', goesIn: 'words.startWithApostrophe', answer: 'words' },
      { ask: 'Does a hyphen always join two parts of one word?', goesIn: 'words.hyphenJoins', answer: 'setting' },
      { ask: 'Which words are written with a hyphen?', staysOut: 'Its words stand in a file per language, and having the file is the answer.', answer: 'words', places: ['text/hyphenated-words.ts#files'], data: 'src/text/hyphenated-words' },
      { ask: 'Which small words can stand inside a name (de la)?', goesIn: 'words.smallWordsInNames', answer: 'words' },
      { ask: 'Are the names in a book found first, so that its words are divided in the right places?', staysOut: 'The language pack or the step after dividing does it, and nothing else in the app asks.', answer: 'code', own: { ko: ['text/analysers/korean-names.ts'], zh: ['text/analysers/chinese-names.ts'], th: ['text/thai-names.ts'] } },
      { ask: 'Does HiLight suggest which words are names?', goesIn: 'words.suggestNames', answer: 'setting', places: ['text/names.ts#HAN'] },
      { ask: 'Can a word be divided into characters or shorter words with a definition each?', goesIn: 'words.smallerWords', answer: 'code', places: ['text/character-parts.ts#characterParts'] },
    ],
  },
  {
    area: 'Finding the dictionary form',
    questions: [
      { ask: 'Is there a table of word forms?', staysOut: 'The list of files made by the build already says so.', answer: 'file', data: 'forms' },
      { ask: 'Which dictionary form is meant most often?', staysOut: 'Its words stand in a file per language, and having the file is the answer.', answer: 'words', places: ['forms/usual.ts#files'], data: 'src/forms/usual' },
      { ask: 'How did earlier versions of HiLight choose that form?', staysOut: 'It is about HiLight’s past, not the language: it stays with the code that updates saved words.', answer: 'code', places: ['forms/usual-lists.ts#tableReadAsAt', 'forms/usual-lists.ts#EARLIER_LISTS', 'forms/usual-lists.ts#PARTICIPLES_UNDER_VERBS_SINCE'] },
      { ask: 'Which endings can be taken off when no table knows the word?', staysOut: 'The answer is a program for each language, and one table names them.', answer: 'code', lists: ['dictionary/fallback-forms.ts#FORMS'], places: ['dictionary/fallback-forms.ts#NORDIC', 'dictionary/fallback-forms.ts#feminineFirst', 'dictionary/fallback-forms.ts#endingInYaFirst', 'dictionary/fallback-forms.ts#ownFirstLetter', 'dictionary/fallback-forms.ts#arabicForms', 'dictionary/fallback-forms.ts#dutchForms', 'dictionary/fallback-forms.ts#finnishForms', 'dictionary/fallback-forms.ts#englishOwner', 'dictionary/fallback-forms.ts#englishForms', 'dictionary/fallback-forms.ts#indonesianForms', 'dictionary/fallback-forms.ts#fallbackLimit'] },
      { ask: 'Is the table asked before an ending is guessed?', goesIn: 'dictionaryForm.askedForAForm', answer: 'setting' },
      { ask: 'Does the table need help with endings it does not list?', goesIn: 'dictionaryForm.missingFromTable', answer: 'code' },
      { ask: 'Does a noun take an -s that means “of”?', goesIn: 'dictionaryForm.genitiveS', answer: 'setting' },
      { ask: 'Which endings does a participle take, as an adjective does?', goesIn: 'dictionaryForm.declinedParticiples', answer: 'words' },
      { ask: 'Do the forms of a participle that agree with a noun belong to its verb?', goesIn: 'dictionaryForm.agreeingParticiples', answer: 'code' },
      { ask: 'Which older spellings should be read as today’s?', goesIn: 'dictionaryForm.olderSpellings', answer: 'words' },
      { ask: 'How do names change their ending?', goesIn: 'wordPage.nameEndings', answer: 'words' },
      { ask: 'Which small words are written after a hyphen on any word (послухай-но)?', goesIn: 'wordPage.smallWordsAfterHyphen', answer: 'words' },
      { ask: 'Which pronouns are written onto the end of a verb (dámelo)?', goesIn: 'dictionaryForm.joinedPronouns', answer: 'words' },
      { ask: 'Is a printed word shown with the pieces written onto it?', staysOut: 'The answer is a program for each language, and one function chooses it.', answer: 'code', lists: ['app/components/word-panel/joined-row.ts#joinedSplit'], places: ['text/portuguese-pronouns.ts#pronounsAfterVerb'], own: { ko: ['text/analysers/korean-endings.ts'], ja: ['text/analysers/japanese-endings.ts'], zh: ['text/analysers/chinese-endings.ts'] } },
      { ask: 'Are long words made by joining two (Haustür)?', goesIn: 'dictionaryForm.joinedWords', answer: 'words' },
      { ask: 'Which particle belongs to a verb that stands apart from it (fängt … an)?', goesIn: 'dictionaryForm.separateParticles', answer: 'words' },
      { ask: 'Can the last verb of a joined verb be looked up instead?', goesIn: 'dictionaryForm.lastVerb', answer: 'code' },
    ],
  },
  {
    area: 'Definitions',
    questions: [
      { ask: 'What does Wiktionary call it?', goesIn: 'definitions.nameOnWiktionary', answer: 'setting' },
      { ask: 'Are some of its words listed under a second language on Wiktionary?', goesIn: 'definitions.secondNameOnWiktionary', answer: 'setting' },
      { ask: 'Is the Wiktionary page asked for at the same time as the short answer?', goesIn: 'definitions.askForPageAtOnce', answer: 'measured', places: ['dictionary/wiktionary-lookup.ts#fetchPage', 'dictionary/wiktionary-lookup.ts#KANA_ONLY'] },
      { ask: 'Does searching Wiktionary find the right dictionary form?', goesIn: 'definitions.searchFindsForm', answer: 'measured' },
      { ask: 'How are Wiktionary’s notes and labels told apart from definitions?', staysOut: 'It is about how Wiktionary writes its pages: it stays with the code that reads them.', answer: 'code', places: ['dictionary/offline-dictionary.ts#dictionaryFormIn', 'dictionary/wiktionary.ts#isNote', 'dictionary/wiktionary.ts#entryFrom', 'dictionary/offline-dictionary.ts#definitionHtml', 'dictionary/offline-dictionary.ts#SENSE_GENDER_IN'] },
      { ask: 'Is there a dictionary to download?', staysOut: 'The list of files made by the build already says so.', answer: 'file', data: 'dictionaries', places: ['dictionary/offline-dictionary.ts#readSimplePart'] },
      { ask: 'Which definitions has HiLight written itself?', staysOut: 'Its words stand in a file per language, and having the file is the answer.', answer: 'words', places: ['dictionary/reworded-definitions.ts#files', 'dictionary/word-glosses.ts#files'], data: 'src/dictionary/glosses' },
      { ask: 'Which definitions of grammar words come first?', staysOut: 'Its words stand in a file per language, and having the file is the answer.', answer: 'words', places: ['dictionary/grammar-senses.ts#files'], data: 'src/dictionary/grammar-senses' },
      { ask: 'Which sense of a word is the usual one?', staysOut: 'Its words stand in a file per language, and having the file is the answer.', answer: 'words', places: ['dictionary/usual-senses.ts#files'], data: 'src/dictionary/usual-senses', own: { ko: ['text/analysers/korean-usual-senses.ts', 'text/analysers/korean-collocations.ts', 'text/analysers/korean-bound-nouns.ts'] } },
      { ask: 'Which word class does a spelling have most often?', staysOut: 'Its words stand in a file per language, and having the file is the answer.', answer: 'words', places: ['dictionary/word-types.ts#files', 'text/english-word-class.ts#tables'], data: 'word classes' },
      { ask: 'What do the words around a word say about its word class?', goesIn: 'definitions.adjectives', answer: 'code', places: ['app/class-in-sentence.ts#classInSentence'], own: { en: ['text/english-word-class.ts'], zh: ['text/chinese-class-in-context.ts'], ja: ['text/analysers/japanese-word-class.ts'], ko: ['text/analysers/korean-lemma.ts'], ar: ['dictionary/arabic-word-class.ts'] }, yes: ['en', 'es', 'fr', 'it', 'pt', 'ko', 'ja', 'zh', 'ar', 'ru', 'uk', 'th', 'vi', 'pl', 'nl', 'sv', 'nb', 'da'] },
      { ask: 'Do the words on both sides of a word tell a verb from a noun?', staysOut: 'The answer is a program for each language, and one table names them.', answer: 'code', lists: ['text/verb-or-noun.ts#RULES'], places: ['text/verb-or-noun.ts#COMMANDS', 'text/verb-or-noun.ts#NOT_AFTER_COMMAND', 'text/verb-or-noun.ts#FIRST_PERSON', 'text/verb-or-noun.ts#SECOND_PERSON', 'text/verb-or-noun.ts#AFTER_NOUN', 'text/verb-or-noun.ts#isUnsaidSubject', 'text/verb-or-noun.ts#GRAMMAR_WORD_RULES', 'text/verb-or-noun.ts#SWEDISH_FEW_OR_GET'] },
      { ask: 'Which words are "what" or "how" in a question and "that" or "as" elsewhere?', staysOut: 'Several of its languages have a small program as part of the answer, and one table names them.', answer: 'code', lists: ['text/question-words.ts#QUESTION_WORDS'] },
      { ask: 'Does the look-up need steps of its own?', goesIn: 'writing.shortVowelsLeftOut', answer: 'code', places: ['dictionary/chinese-reading-order.ts#chineseInCommonReadingOrder', 'dictionary/simple-english.ts#isEnglish'], yes: ['en', 'zh', 'ar', 'hi'] },
      { ask: 'Which pronoun means several persons (sie)?', goesIn: 'phrases.pronounForSeveral', answer: 'words' },
    ],
  },
  {
    area: 'Phrases and grammar',
    questions: [
      { ask: 'Which set phrases does it have?', staysOut: 'Its words stand in a file per language, and having the file is the answer.', answer: 'words', places: ['phrases/expressions.ts#files'], data: 'src/phrases/expressions', note: 'Korean’s stand among its grammar patterns (patterns-ko-phrases.txt), and many Chinese ones in the language pack.' },
      { ask: 'Which set phrases do everyday sentences use most, to offer as wrong answers in Practice?', staysOut: 'Its phrases stand in a file per language, and having the file is the answer.', answer: 'words', places: ['practice/listed-phrases.ts#everyday'], data: 'src/practice/everyday-phrases' },
      { ask: 'Which grammar patterns are explained?', staysOut: 'Its words stand in a file per language, and having the file is the answer.', answer: 'words', places: ['phrases/grammar-patterns.ts#files', 'phrases/grammar-patterns.ts#intoName'], data: 'src/phrases/patterns' },
      { ask: 'How do its verbs work (endings, pronouns, helping verbs)?', goesIn: 'phrases.verbs', answer: 'words' },
      { ask: 'Can a set phrase be found when its first word changes form?', goesIn: 'phrases.expressionMatching', answer: 'setting', yes: ['es', 'fr', 'de', 'it', 'pt', 'ru', 'tr', 'pl', 'nl', 'sv', 'nb', 'da', 'fi'] },
      { ask: 'When do words that look like a set phrase mean something else?', goesIn: 'phrases.notThisPhrase', answer: 'code', yes: ['fr', 'de', 'pt', 'sv', 'nb', 'da'] },
      { ask: 'Which words are grammar words, by type?', staysOut: 'Its words stand in a file per language, and having the file is the answer.', answer: 'words', places: ['text/grammar-lists.ts#files'], data: 'src/text/grammar' },
      { ask: 'Which grammar words does the older, shorter list have?', goesIn: 'phrases.grammarWords', answer: 'words' },
      { ask: 'Are many of its words only one or two characters long?', goesIn: 'phrases.manyShortWords', answer: 'setting' },
    ],
  },
  {
    area: 'A word’s page and Practice',
    questions: [
      { ask: 'Is there a file with tables of its forms?', staysOut: 'The list of files made by the build already says so.', answer: 'file', lists: ['forms/paradigms.ts#PARADIGM_LANGUAGES'], data: 'paradigms' },
      { ask: 'How are those tables laid out?', staysOut: 'The answer is a drawing of tables, long in each language: two files hold them, and only the word page reads them.', answer: 'words', lists: ['forms/paradigm-layout.ts#LAYOUTS+forms/more-layouts.ts#MORE_LAYOUTS'], places: ['forms/paradigm-layout.ts#GRIDS', 'forms/more-layouts.ts#MORE_GRIDS', 'forms/form-meaning.ts#formMeaning', 'forms/form-meaning.ts#PAST_IS_NOW'] },
      { ask: 'Do its nouns have an article that shows their gender?', goesIn: 'wordPage.articles', answer: 'words' },
      { ask: 'What else is shown beside the word (plural, root, hanja)?', goesIn: 'wordPage.besideTheWord', answer: 'setting' },
      { ask: 'Is there a file of word families?', staysOut: 'The list of files made by the build already says so.', answer: 'file', lists: ['families/families.ts#FAMILY_LANGUAGES'], data: 'families', places: ['families/families.ts#hanCharacters', 'families/families.ts#characterFacts', 'families/families.ts#HAN_CHARACTER', 'families/families.ts#koreanHanja', 'families/tree.ts#HAN', 'families/word-parts.ts#syllablesWithHanja'] },
      { ask: 'What do its prefixes and endings mean?', goesIn: 'wordPage.prefixesAndEndings', answer: 'words', own: { ko: ['dictionary/korean-parts.ts'], ja: ['text/analysers/japanese-suffixes.ts'] } },
      { ask: 'Is a word’s history shown through its characters?', goesIn: 'wordPage.historyThroughCharacters', answer: 'setting', places: ['dictionary/word-history.ts#drawnAsCharacters', 'app/components/vocab/WordHistory.tsx#HAN'] },
      { ask: 'Does it count things with measure words?', goesIn: 'wordPage.measureWords', answer: 'words' },
      { ask: 'How are its words compared (bigger, biggest)?', goesIn: 'wordPage.comparison', answer: 'code' },
      { ask: 'Does saying a word twice change what it means?', goesIn: 'wordPage.saidTwice', answer: 'code' },
      { ask: 'Are family words used for “I” and “you”?', goesIn: 'wordPage.familyWordsForYou', answer: 'words' },
      { ask: 'Does the word panel show the whole sentence?', goesIn: 'wordPage.wholeSentenceInPanel', answer: 'setting' },
      { ask: 'Can Practice ask for the right form of a word?', goesIn: 'practice.chooseForm', answer: 'setting' },
      { ask: 'Do its words never change form?', goesIn: 'practice.wordsNeverChange', answer: 'setting', places: ['practice/choose.ts#unchangingOptions'] },
      { ask: 'Can an infinitive also be a noun with its own table?', goesIn: 'practice.infinitiveAsNoun', answer: 'setting' },
      { ask: 'Do its nouns have no gender?', goesIn: 'practice.nounsHaveGender', answer: 'setting', noIs: 'yes' },
      { ask: 'Does the start of a word change the word before it (l’âne, an apple)?', goesIn: 'practice.startsThatChangeWordBefore', answer: 'words' },
    ],
  },
  {
    area: 'Translating and reading aloud',
    questions: [
      { ask: 'Can sentences be translated into English on the device?', staysOut: 'The list of files made by the build already says so.', answer: 'file', data: 'translation' },
      { ask: 'Does the text have to be changed before it is translated?', goesIn: 'writing.twoSetsOfCharacters', answer: 'code', yes: ['zh', 'ar'] },
      { ask: 'Does another program know it under another code?', staysOut: 'It is a fact about the other program, and stays beside the call to it.', answer: 'setting', places: ['translate/bergamot.ts#ENGINE_CODES', 'translate/translator.ts#CODES', 'app/starter-books.ts#GUTENBERG_CODES'] },
      { ask: 'Is there a voice to download?', staysOut: 'The list of files made by the build already says so.', answer: 'file', data: 'voices' },
    ],
  },
  {
    area: 'What HiLight offers and says',
    questions: [
      { ask: 'What is it called, and is it on the list?', goesIn: 'offered.name', answer: 'setting', places: ['app/languages.ts#LANGUAGE_ALIASES'] },
      { ask: 'Which book comes with it?', goesIn: 'offered.starterBook', answer: 'words' },
      { ask: 'Does Project Gutenberg have too few books in it?', goesIn: 'offered.fewBooksOnGutenberg', answer: 'setting' },
      { ask: 'Which sentence and words show how it looks in Settings?', goesIn: 'offered.sample', answer: 'words' },
      { ask: 'How many definitions fit, and how many mislead?', goesIn: 'offered.definitionScore', answer: 'measured' },
      { ask: 'How well are set phrases and grammar marked?', goesIn: 'offered.phraseScore', answer: 'measured' },
    ],
  },
];

/** Places that ask about the reader's own language or the language of a definition, which is English today. */
export const ABOUT_ENGLISH_DEFINITIONS = ['app/preposition-senses.ts#saysPreposition', 'dictionary/sense-fit.ts#senseFittingTranslation', 'dictionary/sense-fit.ts#senseReadOffTranslation', 'phrases/translate-phrase.ts#NEEDS_A_WORD_AFTER', 'practice/phrase-definition.ts#withoutExamples', 'app/components/practice/StepCard.tsx#askedWords', 'phrases/pattern-filling.ts#NOT_ENGLISH', 'phrases/pattern-filling.ts#englishOf', 'translate/models.ts#modelSteps', 'translate/translator.ts#targetLanguage', 'app/languages.ts#guessLearningLanguage', 'app/book-as-read.ts#labelName', 'reader/story-start.ts#firstFullSentence', 'reader/story-start.ts#isFullSentence', 'text/foreign-blocks.ts#isForeignBlock'];

/** Not about a language: "no" as the opposite of "yes", an element's id, "pl" for plural, "pt" for point. */
export const NOT_A_LANGUAGE = ['text/language-of-words.ts#WORDS', 'app/analysers.ts#storedAnswers', 'app/backed-up-settings.ts#SETTINGS', 'app/reading-settings.ts#showsHanja', 'app/components/Footline.tsx#Footline', 'app/components/vocab/use-list-choices.ts#useListChoices', 'app/components/vocab/use-saved-phrases.ts#useSavedPhrases', 'app/pronoun-person.ts#numberOf', 'epub/epub.ts#openEpub', 'epub/long-files.ts#cutLongParagraphs', 'epub/long-files.ts#cutIntoParts', 'forms/more-layouts.ts#RUSSIAN', 'forms/more-layouts.ts#UKRAINIAN', 'forms/more-layouts.ts#POLISH_PERSONS', 'forms/more-layouts.ts#FINNISH_PERSONS', 'import/kindle.ts#kindleBook', 'motion.ts#leaveAfterRemoval', 'practice/sessions.ts#keepSession', 'reader/gestures.ts#listenForWordGestures', 'reader/section-view.ts#relativeFontSizes', 'vocab/db.ts#saveBook'];

/** Files that belong to one language, or to a few close ones: what they ask is that language's own business. */
export const OWN_FILES = [
  [/arabic/u, ['ar']],
  [/chinese|hanzi|zhuyin|pinyin|cedict/u, ['zh']],
  [/japanese|ipadic|sudachi|furigana|aozora/u, ['ja']],
  [/korean|kiwi|hanja/u, ['ko']],
  [/thai/u, ['th']],
  [/turkish/u, ['tr']],
  [/finnish/u, ['fi']],
  [/hindi/u, ['hi']],
  [/indonesian/u, ['id']],
  [/vietnamese/u, ['vi']],
  [/ukrainian/u, ['uk']],
  [/english/u, ['en']],
  [/joined-pronouns/u, ['es', 'it']],
  [/romance/u, ['es', 'it', 'pt']],
];
