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
 * - `goesIn`: where the answer goes in a description of a language (docs/language-description/shape.ts), or
 *   `staysOut`: why it goes nowhere.
 * - `lists`: the places that each give the whole answer, as a list of languages. When there are two or more,
 *   build.mjs compares them and says where they differ. A list with "!" in front names the languages for which the
 *   answer is no.
 * - `places`: the other places that ask it. Their languages are the answer only where there are no lists and no data.
 * - `data`: a data file that knows the answer (build.mjs reads it).
 * - `yes`: the languages for which the answer is yes, read by hand, where the code names the letters and not the
 *   language, or names it for another reason too.
 * - `sought`: a word of each language to look for in each of `patterns`, places that hold the words of many languages
 *   in one pattern and name no language. The scan doesn't find those places.
 * - `own`: files of one language (OWN_FILES) that answer it for that language, beside or instead of the lists.
 * - `alsoIn`: other places the scan doesn't find.
 */

/** @typedef {{ ask: string, goesIn?: string, staysOut?: string, answer: 'setting' | 'words' | 'code' | 'file' | 'measured', lists?: string[], places?: string[], data?: string, yes?: string[], sought?: Record<string, string>, patterns?: string[], own?: Record<string, string[]>, alsoIn?: string[], note?: string }} Question */

/** @type {{ area: string, questions: Question[] }[]} */
export const AREAS = [
  {
    area: 'Writing',
    questions: [
      {
        ask: 'Is it written without spaces between words?',
        goesIn: 'writing.spacesBetweenWords',
        answer: 'setting',
        lists: ['text/script.ts#writtenWithoutSpaces', 'text/examples.ts#hasNoSpaces', 'text/book-text.ts#NO_SPACES', 'app/components/settings/MarksTab.tsx#sampleWords'],
        places: ['app/components/practice/card-parts.tsx#UNSPACED', 'import/join-lines.ts#NO_SPACES', 'import/join-lines.ts#HANGUL', 'import/pdf-layout.ts#NO_SPACES', 'import/pdf-layout.ts#wordCount', 'import/plain-text.ts#wordCount', 'practice/phrase-in-sentence.ts#UNSPACED', 'styles/book-words.css#styles'],
        alsoIn: ['phrases/outline.ts#padAlongFor'],
      },
      { ask: 'Is it written from right to left?', goesIn: 'writing.rightToLeft', answer: 'setting', lists: ['text/script.ts#RIGHT_TO_LEFT', 'app/sample-sentences.ts#fontSample', 'app/sample-sentences.ts#sampleWords'], places: ['app/components/BookText.tsx#LETTER'] },
      { ask: 'Is it written in another alphabet than the Latin one?', goesIn: 'writing.alphabet', answer: 'setting', lists: ['text/foreign-blocks.ts#NOT_LATIN', '!practice/phrase-definition.ts#LATIN_SCRIPT'], places: ['text/foreign-blocks.ts#LATIN_LETTER', 'text/foreign-blocks.ts#OTHER_LETTER', 'practice/phrase-definition.ts#OTHER_SCRIPT', 'text/word-key.ts#withoutAccents'] },
      { ask: 'Does its alphabet alone tell which language a book is in?', goesIn: 'writing.alphabet', answer: 'setting', places: ['text/script.ts#languageOfScript', 'text/script.ts#SCRIPTS', 'text/script.ts#KANA', 'import/text-encoding.ts#scriptOf'], data: 'alphabet' },
      { ask: 'Which little words show that a book is in it?', goesIn: 'writing.commonWords', answer: 'words', lists: ['text/language-of-words.ts#COMMON_WORDS'] },
      { ask: 'Which words tell it apart from a close neighbour?', goesIn: 'writing.wordsUnlikeNeighbour', answer: 'words', lists: ['text/language-of-words.ts#CLOSE'] },
      {
        ask: 'Does it write every noun with a capital?',
        goesIn: 'writing.nounsHaveCapitals',
        answer: 'setting',
        lists: ['text/word-key.ts#CAPITALISED_NOUNS', 'text/examples.ts#NOUNS_WITH_CAPITALS', 'text/book-names.ts#NOUNS_WITH_CAPITALS', 'text/name-guess.ts#CAPITALS_MEAN_NOTHING', 'forms/registry.ts#CAPITAL_NOUNS', 'phrases/dictionary.ts#NOUN_CAPITALS', 'app/components/word-panel/panel-senses.ts#looksLikeName', 'app/book-words.ts#ordinaryForNames'],
        places: ['dictionary/compounds.ts#asWritten', 'dictionary/fallback-forms.ts#capitalised', 'dictionary/lookup.ts#find'],
      },
      { ask: 'Does a capital inside a sentence need a look-up of its own?', goesIn: 'definitions.capitalInsideSentence', answer: 'setting', lists: ['dictionary/casing.ts#lookupCasing'] },
      { ask: 'Which marks are left out when two spellings are compared?', goesIn: 'writing.savedSpelling', answer: 'words', lists: ['app/join-words.ts#MARKS'], places: ['phrases/expressions.ts#match', 'phrases/expressions.ts#expressionAt'] },
      { ask: 'Which other rules does its spelling have when words are saved and compared?', goesIn: 'writing.savedSpelling', answer: 'setting', places: ['text/word-key.ts#RULES', 'text/word-key.ts#composed'] },
      { ask: 'Are some words often printed in another spelling than the dictionary’s?', goesIn: 'dictionaryForm.otherSpellings', answer: 'code', places: ['phrases/expressions.ts#writtenAs', 'dictionary/hindi-nukta.ts#files', 'dictionary/hindi-nukta.ts#nuktaSpelling'], own: { hi: ['dictionary/hindi-spelling.ts'], ar: ['forms/arabic-hamza.ts'], zh: ['text/analysers/chinese-variants.ts'], ja: ['phrases/japanese-spellings.ts'] } },
      { ask: 'Can it be written in two sets of characters?', goesIn: 'writing.twoSetsOfCharacters', answer: 'code', places: ['app/analysers.ts#conversionKey', 'app/analysers.ts#conversionMessage', 'app/analysers.ts#convertSavedWords', 'app/analysers.ts#planMoves', 'app/open-book.ts#openBookFile', 'reader/book-fonts.ts#bookFontReady', 'vocab/counting-words.ts#shownSpelling', 'vocab/both-scripts.ts#sharesScripts', 'app/variant-spellings.ts#moveVariantSpellings', 'app/chinese-from-book.ts#followFirstChineseBook'] },
      { ask: 'Are its characters shown with their reading?', goesIn: 'writing.readingAboveCharacters', answer: 'setting', places: ['app/components/HanReading.tsx#HanReading', 'app/components/HanReading.tsx#HAN_RUN', 'app/components/WordReading.tsx#WordReading', 'families/families.ts#shownReading', 'families/families.ts#wordReading', 'dictionary/wiktionary-history.ts#readingAfter'] },
      { ask: 'Does a sentence need its own rule for where it ends?', goesIn: 'words.divideSentences', answer: 'code', places: ['text/tokenizer.ts#sentenceBounds', 'text/tokenizer.ts#THAI_SENTENCE_GAP', 'import/plain-text.ts#CJK_SENTENCE_END', 'reader/story-start.ts#hasSentence', 'reader/story-start.ts#lowercaseWords', 'text/examples.ts#endsUnmarked'], yes: ['ja', 'zh', 'th'] },
      { ask: 'Which short forms end in a full stop inside a sentence (Mr., Sra.)?', goesIn: 'words.abbreviations', answer: 'words', patterns: ['text/tokenizer.ts#ENDS_WITH_INITIAL'], sought: { en: 'Mr', es: 'Srta', fr: 'Mme', de: 'Frl', it: 'Sig', pt: 'Sr', nl: 'Drs', nb: 'Hr', da: 'Hr' } },
      { ask: 'What does it call a chapter?', goesIn: 'writing.chapterWords', answer: 'words', patterns: ['reader/story-start.ts#CHAPTER_HEADING', 'import/plain-text.ts#CHAPTER_HEADING', 'app/editions.ts#chapterCore', 'app/components/TocPanel.tsx#NAME_NUMBERED'], sought: { en: 'chapter', es: 'cap[ií]tulo', fr: 'chapitre', de: 'kapitel', it: 'capitolo', pt: 'cap[ií]tulo', ko: '제', ja: '第', zh: '第', ar: 'الفصل', ru: 'глава', uk: 'розділ', hi: 'अध्याय', th: 'บทที่', vi: 'chương', tr: 'bölüm', id: 'bab', pl: 'rozdzia[łl]', nl: 'hoofdstuk', sv: 'kapitel', nb: 'kapittel', da: 'kapitel', fi: 'luku' } },
      { ask: 'Which quotation marks does it use?', goesIn: 'writing.quotationMarks', answer: 'setting', places: ['app/components/diary/DiaryBook.tsx#quoted'] },
      { ask: 'Do its free books come in a notation of their own?', staysOut: 'Reading a file format is the job of the code that opens books.', answer: 'code', own: { ja: ['import/aozora.ts'] } },
      { ask: 'Is a line broken at any character, so that a joined line needs no space?', goesIn: 'writing.linesBreakAnywhere', answer: 'setting', places: ['epub/cjk-line-breaks.ts#CJK', 'import/plain-text.ts#width'], yes: ['ja', 'zh'] },
      { ask: 'Does it need a book font or line height of its own?', goesIn: 'writing.bookFont', answer: 'setting', lists: ['reader/book-fonts.ts#FACES', 'reader/book-fonts.ts#FACE_SAMPLES', 'styles/book-lang-faces.css#styles', 'styles/book-theme.css#styles'], places: ['styles/reader-area.css#styles', 'styles/start-screen.css#styles', 'styles/vocab-word-page.css#styles', 'styles/word-parts.css#styles'] },
      { ask: 'On which side of a vertical line does a mark stand?', goesIn: 'writing.markSideInVerticalText', answer: 'setting', places: ['levels/sample.ts#markSide'] },
    ],
  },
  {
    area: 'Dividing text into words',
    questions: [
      {
        ask: 'Does it need a language pack to find its words?',
        goesIn: 'words.languagePacks',
        answer: 'setting',
        lists: ['app/marked-without-pack.ts#PACKED', 'vocab/level-forms.ts#ANALYSED', 'dictionary/wiktionary.ts#ANALYSED', 'app/components/WordListQuestion.tsx#WHY'],
        places: ['text/analysers/index.ts#ENTRIES', 'text/analysers/index.ts#JAPANESE_SMALL', 'text/analysers/index.ts#JAPANESE_SUDACHI', 'text/analysers/index.ts#KOREAN_KIWI', 'text/analysers/index.ts#allAnalysers', 'app/open-word.ts#GLOSS_SOURCES'],
      },
      { ask: 'Can the reader choose between two language packs?', goesIn: 'words.languagePacks', answer: 'setting', lists: ['text/analysers/index.ts#CHOICES', 'text/analysers/index.ts#picked'], places: ['app/analysers.ts#startAnalyser', 'app/analysers.ts#takeInJapaneseWords', 'app/components/settings/FixPage.tsx#JAPANESE_OPTIONS', 'app/components/settings/FixPage.tsx#JAPANESE_MEMORY_NOTE', 'app/marked-without-pack.ts#takeInPackWords', 'app/marked-without-pack.ts#KANA_ONLY'] },
      { ask: 'Which settings of its own does it have?', staysOut: 'The Settings page asks these questions, and the reader answers them.', answer: 'code', places: ['app/components/settings/FixPage.tsx#LanguageSentence', 'app/analysers.ts#(file)', 'app/sort-first.tsx#offerTitlePage'] },
      { ask: 'Does the text need a step of its own after it is divided into words?', goesIn: 'words.afterDividing', answer: 'code', places: ['text/tokenizer.ts#splitWords', 'app/open-book.ts#loadWordLists', 'text/book-text.ts#tokenizeBlock', 'text/book-text.ts#KANA', 'text/tokenizer.ts#KANA_ONLY', 'text/tokenizer.ts#HAS_HAN'], own: { th: ['text/thai-words.ts'], vi: ['text/vietnamese-words.ts'] } },
      { ask: 'Which short words are joined to the next word by an apostrophe (l’eau)?', goesIn: 'words.joinedByApostrophe', answer: 'words', lists: ['text/tokenizer.ts#ELIDED_PREFIXES'] },
      { ask: 'Which short words start with an apostrophe (’t)?', goesIn: 'words.startWithApostrophe', answer: 'words', lists: ['text/tokenizer.ts#PROCLITICS'] },
      { ask: 'Does a hyphen always join two parts of one word?', goesIn: 'words.hyphenJoins', answer: 'setting', lists: ['text/tokenizer.ts#HYPHEN_JOINS'] },
      { ask: 'Which words are written with a hyphen?', goesIn: 'words.hyphenatedWords', answer: 'words', places: ['text/hyphenated-words.ts#files'], data: 'src/text/hyphenated-words' },
      { ask: 'Which small words can stand inside a name (de la)?', goesIn: 'words.smallWordsInNames', answer: 'words', lists: ['text/name-guess.ts#LINKING_WORDS'] },
      { ask: 'Are the names in a book found first, so that its words are divided in the right places?', staysOut: 'The language pack or the step after dividing does it, and nothing else in the app asks.', answer: 'code', own: { ko: ['text/analysers/korean-names.ts'], zh: ['text/analysers/chinese-names.ts'], th: ['text/thai-names.ts'] } },
      { ask: 'Does HiLight suggest which words are names?', goesIn: 'words.suggestNames', answer: 'setting', lists: ['app/names.ts#suggestsNames'], places: ['text/names.ts#HAN'] },
      { ask: 'Can a word be divided into characters or shorter words with a definition each?', goesIn: 'words.smallerWords', answer: 'code', lists: ['text/character-parts.ts#characterParts'] },
    ],
  },
  {
    area: 'Finding the dictionary form',
    questions: [
      { ask: 'Is there a table of word forms?', staysOut: 'The list of files made by the build already says so.', answer: 'file', data: 'forms' },
      { ask: 'Which dictionary form is meant most often?', goesIn: 'dictionaryForm.usualForm', answer: 'words', places: ['forms/usual.ts#files'], data: 'src/forms/usual' },
      { ask: 'How did earlier versions of HiLight choose that form?', staysOut: 'It is about HiLight’s past, not the language: it stays with the code that updates saved words.', answer: 'code', places: ['forms/usual-lists.ts#EARLIER_LISTS', 'forms/usual-lists.ts#PARTICIPLES_UNDER_VERBS_SINCE'] },
      { ask: 'Which endings can be taken off when no table knows the word?', goesIn: 'dictionaryForm.withoutEndings', answer: 'code', lists: ['dictionary/fallback-forms.ts#FORMS'], places: ['dictionary/fallback-forms.ts#NORDIC', 'dictionary/fallback-forms.ts#feminineFirst', 'dictionary/fallback-forms.ts#endingInYaFirst', 'dictionary/fallback-forms.ts#ownFirstLetter', 'dictionary/fallback-forms.ts#arabicForms', 'dictionary/fallback-forms.ts#dutchForms', 'dictionary/fallback-forms.ts#finnishForms', 'dictionary/fallback-forms.ts#englishOwner', 'dictionary/fallback-forms.ts#englishForms', 'dictionary/fallback-forms.ts#indonesianForms', 'dictionary/fallback-forms.ts#fallbackLimit'] },
      { ask: 'Does the table need help with endings it does not list?', goesIn: 'dictionaryForm.missingFromTable', answer: 'code', lists: ['forms/registry.ts#lookUpForms'] },
      { ask: 'Does a noun take an -s that means “of”?', goesIn: 'dictionaryForm.genitiveS', answer: 'setting', lists: ['forms/registry.ts#GENITIVE_S', 'forms/compound-heads.ts#S_GENITIVE'] },
      { ask: 'How do participles change their ending?', goesIn: 'dictionaryForm.participleEndings', answer: 'words', places: ['forms/participles.ts#RULES', 'forms/participle-rows.ts#RULES'] },
      { ask: 'Which older spellings should be read as today’s?', goesIn: 'dictionaryForm.olderSpellings', answer: 'words', lists: ['forms/older-spellings.ts#OLDER'] },
      { ask: 'How do names change their ending?', goesIn: 'dictionaryForm.nameEndings', answer: 'words', lists: ['dictionary/name-cases.ts#RULES'] },
      { ask: 'Which pronouns are written onto the end of a verb (dámelo)?', goesIn: 'dictionaryForm.joinedPronouns', answer: 'words', lists: ['forms/enclitics.ts#ENCLITICS', 'dictionary/joined-pronouns.ts#JOINING', 'text/romance-pieces.ts#PRONOUNS', 'text/romance-pieces.ts#VERB_ENDING'] },
      { ask: 'Is a printed word shown with the pieces written onto it?', goesIn: 'wordPage.pieces', answer: 'code', lists: ['app/components/word-panel/joined-row.ts#joinedSplit'], own: { ko: ['text/analysers/korean-endings.ts'], ja: ['text/analysers/japanese-endings.ts'], zh: ['text/analysers/chinese-endings.ts'] } },
      { ask: 'Are long words made by joining two (Haustür)?', goesIn: 'dictionaryForm.joinedWords', answer: 'words', places: ['dictionary/compounds.ts#HAS_VERBAL_NOUN', 'dictionary/other-ways.ts#COMPOUNDS_IN_OWN_GLOSSES', 'dictionary/compounds.ts#LINKERS', 'dictionary/compounds.ts#ENDINGS_AFTER_DOUBLE', 'dictionary/compounds.ts#DROPPED_VOWELS', 'dictionary/compounds.ts#NAME_GENITIVES', 'dictionary/compounds.ts#PREFIXES', 'dictionary/compounds.ts#SUFFIXES', 'dictionary/compounds.ts#compoundSplits', 'dictionary/compounds.ts#S_TAKING_ENDINGS', 'dictionary/compounds.ts#TABLE_SPLITS_ONLY', 'dictionary/compounds.ts#tableSplit', 'dictionary/korean-parts.ts#withPartSenses', 'forms/compound-list.ts#LANGUAGES', 'forms/registry.ts#NOUN_ENDINGS'] },
      { ask: 'Which particle belongs to a verb that stands apart from it (fängt … an)?', goesIn: 'dictionaryForm.separateParticles', answer: 'words', places: ['text/particle-verbs.ts#CLAUSE_END', 'text/particle-verbs.ts#AFTER_VERB', 'text/particle-verbs.ts#STRANDING', 'text/particle-verbs.ts#NEVER_JOINED', 'text/particle-verbs.ts#ADVERB_NOT_VERB', 'text/particle-verbs.ts#BETWEEN', 'text/particle-verbs.ts#PREPOSITIONS'] },
      { ask: 'Can the last verb of a joined verb be looked up instead?', goesIn: 'dictionaryForm.lastVerb', answer: 'code', places: ['forms/last-verb.ts#VERB_LIKE', 'forms/last-verb.ts#withLastVerbs'] },
    ],
  },
  {
    area: 'Definitions',
    questions: [
      { ask: 'What does Wiktionary call it?', goesIn: 'definitions.nameOnWiktionary', answer: 'setting', lists: ['dictionary/wiktionary.ts#WIKTIONARY_LANGUAGE_NAMES'] },
      { ask: 'Are some of its words listed under a second language on Wiktionary?', goesIn: 'definitions.secondNameOnWiktionary', answer: 'setting', lists: ['dictionary/wiktionary.ts#SISTERS'] },
      { ask: 'Is the Wiktionary page asked for at the same time as the short answer?', goesIn: 'definitions.askForPageAtOnce', answer: 'measured', places: ['dictionary/wiktionary-lookup.ts#PAGE_ALONGSIDE', 'dictionary/wiktionary-lookup.ts#fetchPage', 'dictionary/wiktionary-lookup.ts#KANA_ONLY'] },
      { ask: 'Does searching Wiktionary find the right dictionary form?', goesIn: 'definitions.searchFindsForm', answer: 'measured', lists: ['dictionary/wiktionary-search.ts#SEARCH_LANGUAGES'] },
      { ask: 'How are Wiktionary’s notes and labels told apart from definitions?', staysOut: 'It is about how Wiktionary writes its pages: it stays with the code that reads them.', answer: 'code', places: ['dictionary/offline-dictionary.ts#dictionaryFormIn', 'dictionary/wiktionary.ts#isNote', 'dictionary/wiktionary.ts#entryFrom', 'dictionary/offline-dictionary.ts#definitionHtml', 'dictionary/offline-dictionary.ts#SENSE_GENDER_IN'] },
      { ask: 'Is there a dictionary to download?', staysOut: 'The list of files made by the build already says so.', answer: 'file', data: 'dictionaries', places: ['dictionary/offline-dictionary.ts#readSimplePart'] },
      { ask: 'Which definitions has HiLight written itself?', goesIn: 'definitions.ownDefinitions', answer: 'words', places: ['dictionary/reworded-definitions.ts#files', 'dictionary/word-glosses.ts#files', 'dictionary/word-glosses.ts#glossEntry'], data: 'src/dictionary/glosses' },
      { ask: 'Which definitions of grammar words come first?', goesIn: 'definitions.grammarWords', answer: 'words', places: ['dictionary/grammar-senses.ts#files', 'dictionary/grammar-senses.ts#grammarSensesOf', 'dictionary/grammar-senses.ts#inEntrysClasses'], data: 'src/dictionary/grammar-senses' },
      { ask: 'Which sense of a word is the usual one?', goesIn: 'definitions.usualSenses', answer: 'words', places: ['dictionary/usual-senses.ts#files', 'dictionary/usual-senses.ts#withUsualSenses'], data: 'src/dictionary/usual-senses', own: { ko: ['text/analysers/korean-usual-senses.ts', 'text/analysers/korean-collocations.ts', 'text/analysers/korean-bound-nouns.ts'] } },
      { ask: 'Which word class does a spelling have most often?', goesIn: 'definitions.usualWordClass', answer: 'words', places: ['dictionary/word-types.ts#files', 'text/english-word-class.ts#tables'], data: 'word classes' },
      { ask: 'What do the words around a word say about its word class?', goesIn: 'definitions.wordClassInSentence', answer: 'code', places: ['text/degree-words.ts#numberMayStand', 'text/degree-words.ts#isNorwegianTree', 'app/sentence-help.ts#NOUNS_FOR_ACTS', 'app/class-in-sentence.ts#classInSentence', 'text/degree-words.ts#classFromWordBefore', 'text/degree-words.ts#ADJECTIVE_BEFORE_NOUN', 'text/degree-words.ts#SOME_ADJECTIVES_BEFORE_NOUN', 'text/degree-words.ts#classBeforeNoun'], own: { en: ['text/english-word-class.ts'], zh: ['text/chinese-class-in-context.ts'], ja: ['text/analysers/japanese-word-class.ts'], ko: ['text/analysers/korean-lemma.ts'], ar: ['dictionary/arabic-word-class.ts'] } },
      { ask: 'Does the look-up need steps of its own?', goesIn: 'definitions.lookUpSteps', answer: 'code', places: ['dictionary/ways-to-find.ts#otherHindiSpelling', 'dictionary/other-ways.ts#ownGlosses', 'dictionary/usual-lemma.ts#WRITTEN_WITHOUT_VOWELS', 'dictionary/chinese-reading-order.ts#chineseInCommonReadingOrder', 'dictionary/simple-english.ts#isEnglish'] },
      { ask: 'Which pronoun means several persons (sie)?', goesIn: 'phrases.pronounForSeveral', answer: 'words', places: ['app/pronoun-person.ts#FACTS'] },
    ],
  },
  {
    area: 'Phrases and grammar',
    questions: [
      { ask: 'Which set phrases does it have?', goesIn: 'phrases.setPhrases', answer: 'words', places: ['phrases/expressions.ts#files'], data: 'src/phrases/expressions', note: 'Korean’s stand among its grammar patterns (patterns-ko-phrases.txt), and many Chinese ones in the language pack.' },
      { ask: 'Which grammar patterns are explained?', goesIn: 'phrases.patterns', answer: 'words', places: ['phrases/grammar-patterns.ts#files', 'phrases/grammar-patterns.ts#intoName', 'app/expression-here.ts#patternEndHere'], data: 'src/phrases/patterns' },
      { ask: 'How do its verbs work (endings, pronouns, helping verbs)?', goesIn: 'phrases.verbs', answer: 'words', lists: ['text/verbs.ts#FACTS'] },
      { ask: 'Can a set phrase be found when its first word changes form?', goesIn: 'phrases.verbs', answer: 'setting', places: ['phrases/expressions.ts#dictionaryForms', 'text/verbs.ts#FACTS', 'text/verbs.ts#MATCHING_ONLY'], yes: ['es', 'fr', 'de', 'it', 'pt', 'ru', 'tr', 'pl', 'nl', 'sv', 'nb', 'da', 'fi'] },
      { ask: 'When do words that look like a set phrase mean something else?', goesIn: 'phrases.notThisPhrase', answer: 'code', places: ['app/expression-meaning.ts#expressionUntranslated', 'phrases/expressions.ts#PASSIVE', 'phrases/expressions.ts#SUPPLETIVE', 'phrases/expressions.ts#participleBeforeParticle', 'phrases/expressions.ts#MOOD_AFTER', 'phrases/expressions.ts#POLITE_YOU', 'phrases/expressions.ts#particleAtEnd', 'phrases/expressions.ts#joinedVerbAtEnd', 'phrases/expressions.ts#OF', 'phrases/expressions.ts#inNounPlace'], yes: ['fr', 'de', 'pt', 'sv', 'nb', 'da'] },
      { ask: 'Which words are grammar words, by type?', goesIn: 'phrases.grammarWords', answer: 'words', places: ['text/grammar-lists.ts#files'], data: 'src/text/grammar' },
      { ask: 'Which grammar words does the older, shorter list have?', goesIn: 'phrases.grammarWords', answer: 'words', lists: ['phrases/grammar-words.ts#GRAMMAR'], places: ['phrases/grammar-words.ts#COMMON'] },
      { ask: 'Are many of its words only one or two characters long?', goesIn: 'phrases.manyShortWords', answer: 'setting', lists: ['phrases/grammar-words.ts#SHORT_WORDS'] },
    ],
  },
  {
    area: 'A word’s page and Practice',
    questions: [
      { ask: 'Is there a file with tables of its forms?', staysOut: 'The list of files made by the build already says so.', answer: 'file', lists: ['forms/paradigms.ts#PARADIGM_LANGUAGES'], data: 'paradigms' },
      { ask: 'How are those tables laid out?', goesIn: 'wordPage.formTables', answer: 'words', lists: ['forms/paradigm-layout.ts#LAYOUTS+forms/more-layouts.ts#MORE_LAYOUTS'], places: ['forms/paradigm-layout.ts#GRIDS', 'forms/more-layouts.ts#MORE_GRIDS', 'forms/form-meaning.ts#formMeaning', 'forms/form-meaning.ts#PAST_IS_NOW', 'app/components/word-panel/FormCard.tsx#cardHolding'] },
      { ask: 'Do its nouns have an article that shows their gender?', goesIn: 'wordPage.articles', answer: 'words', lists: ['dictionary/head-facts.ts#ARTICLE_LANGUAGES', 'dictionary/head-facts.ts#singularArticle'], places: ['dictionary/head-facts.ts#pluralArticle', 'dictionary/head-facts.ts#genderBehindArticle'] },
      { ask: 'What else is shown beside the word (plural, root, hanja)?', goesIn: 'wordPage.besideTheWord', answer: 'setting', places: ['app/components/word-panel/use-head-facts.ts#wanted', 'app/components/word-panel/use-head-facts.ts#afterFor', 'app/components/word-panel/use-head-facts.ts#useHeadFacts', 'app/components/word-panel/use-word-parts.ts#useFamilyHanja', 'app/components/word-panel/use-word-parts.ts#useHanjaToAsk', 'forms/noun-facts.ts#nounFactsFromTable'] },
      { ask: 'Is there a file of word families?', staysOut: 'The list of files made by the build already says so.', answer: 'file', lists: ['families/families.ts#FAMILY_LANGUAGES'], data: 'families', places: ['families/families.ts#hanCharacters', 'families/families.ts#characterFacts', 'families/families.ts#HAN_CHARACTER', 'families/families.ts#koreanHanja', 'families/tree.ts#HAN', 'families/word-parts.ts#syllablesWithHanja'] },
      { ask: 'What do its prefixes and endings mean?', goesIn: 'wordPage.prefixesAndEndings', answer: 'words', lists: ['families/word-parts.ts#AFFIXES'], own: { ko: ['dictionary/korean-parts.ts'], ja: ['text/analysers/japanese-suffixes.ts'] } },
      { ask: 'Is a word’s history shown through its characters?', goesIn: 'wordPage.historyThroughCharacters', answer: 'setting', lists: ['dictionary/word-history.ts#drawnAsCharacters', 'app/components/vocab/WordHistory.tsx#CHARACTER_LANGUAGES'], places: ['app/components/vocab/WordHistory.tsx#useWordHistory', 'app/components/vocab/WordHistory.tsx#HAN'] },
      { ask: 'Does it count things with measure words?', goesIn: 'wordPage.measureWords', answer: 'words', lists: ['vocab/counting-words.ts#LANGUAGES'] },
      { ask: 'Does saying a word twice change what it means?', goesIn: 'wordPage.saidTwice', answer: 'code', lists: ['app/components/vocab/WordTables.tsx#useDoubled'] },
      { ask: 'Are family words used for “I” and “you”?', goesIn: 'wordPage.familyWordsForYou', answer: 'words', lists: ['vocab/address-words.ts#isAddressWord'] },
      { ask: 'Does the word panel show the whole sentence?', goesIn: 'wordPage.wholeSentenceInPanel', answer: 'setting', lists: ['app/components/word-panel/sentence-window.ts#wholeSentence'] },
      { ask: 'Can Practice ask for the right form of a word?', goesIn: 'practice.chooseForm', answer: 'setting', lists: ['practice/choose.ts#FORM_TABLE_CHOOSE'] },
      { ask: 'Do its words never change form?', goesIn: 'practice.wordsNeverChange', answer: 'setting', lists: ['practice/choose.ts#UNCHANGING_CHOOSE'], places: ['practice/choose.ts#unchangingOptions'] },
      { ask: 'Can an infinitive also be a noun with its own table?', goesIn: 'practice.infinitiveAsNoun', answer: 'setting', lists: ['practice/choose.ts#INFINITIVE_NOUNS'] },
      { ask: 'Do its nouns have no gender?', goesIn: 'practice.nounsHaveGender', answer: 'setting', lists: ['practice/choose.ts#GENDERLESS'], note: 'Asked only of the languages where Practice asks for a form, so Turkish and others are missing here without harm.' },
    ],
  },
  {
    area: 'Translating and reading aloud',
    questions: [
      { ask: 'Can sentences be translated into English on the device?', staysOut: 'The list of files made by the build already says so.', answer: 'file', data: 'translation' },
      { ask: 'Does the text have to be changed before it is translated?', goesIn: 'definitions.beforeTranslating', answer: 'code', places: ['translate/model-text.ts#asEngineReadsIt'] },
      { ask: 'Does another program know it under another code?', staysOut: 'It is a fact about the other program, and stays beside the call to it.', answer: 'setting', places: ['translate/bergamot.ts#ENGINE_CODES', 'translate/translator.ts#CODES', 'app/starter-books.ts#GUTENBERG_CODES'] },
      { ask: 'Is there a voice to download?', staysOut: 'The list of files made by the build already says so.', answer: 'file', data: 'voices' },
    ],
  },
  {
    area: 'What HiLight offers and says',
    questions: [
      { ask: 'What is it called, and is it on the list?', goesIn: 'offered.name', answer: 'setting', lists: ['app/languages.ts#LANGUAGES'], places: ['app/languages.ts#LANGUAGE_ALIASES'] },
      { ask: 'Which book comes with it?', goesIn: 'offered.starterBook', answer: 'words', lists: ['app/starter-books.ts#STARTER_BOOKS'] },
      { ask: 'Does Project Gutenberg have too few books in it?', goesIn: 'offered.fewBooksOnGutenberg', answer: 'setting', lists: ['app/starter-books.ts#FEW_ON_GUTENBERG'] },
      { ask: 'Which sentence and words show how it looks in Settings?', goesIn: 'offered.sample', answer: 'words', lists: ['app/sample-sentences.ts#SAMPLE_SENTENCES', 'app/sample-sentences.ts#SAMPLE_WORDS'], places: ['app/sample-sentences.ts#SAMPLE_FORMS_IN_SENTENCE', 'levels/sample.ts#SAMPLES', 'app/components/settings/stored-downloads.ts#FORM_EXAMPLES'] },
      { ask: 'How many definitions fit, and how many mislead?', goesIn: 'offered.definitionScore', answer: 'measured', lists: ['app/language-scores.ts#LANGUAGE_SCORES'] },
      { ask: 'How well are set phrases and grammar marked?', goesIn: 'offered.phraseScore', answer: 'measured', lists: ['app/language-scores.ts#PHRASE_HELP_SCORES'] },
    ],
  },
];

/** Places that ask about the reader's own language or the language of a definition, which is English today. */
export const ABOUT_ENGLISH_DEFINITIONS = ['app/preposition-senses.ts#saysPreposition', 'dictionary/sense-fit.ts#senseFittingTranslation', 'dictionary/sense-fit.ts#senseReadOffTranslation', 'phrases/translate-phrase.ts#NEEDS_A_WORD_AFTER', 'practice/phrase-definition.ts#withoutExamples', 'app/components/practice/StepCard.tsx#askedWords', 'phrases/pattern-filling.ts#NOT_ENGLISH', 'phrases/pattern-filling.ts#englishOf', 'translate/models.ts#modelSteps', 'translate/translator.ts#targetLanguage', 'app/languages.ts#guessLearningLanguage', 'app/book-as-read.ts#labelName', 'reader/story-start.ts#firstFullSentence', 'reader/story-start.ts#isFullSentence', 'text/foreign-blocks.ts#isForeignBlock'];

/** Not about a language: "no" as the opposite of "yes", an element's id, "pl" for plural, "pt" for point. */
export const NOT_A_LANGUAGE = ['app/analysers.ts#storedAnswers', 'app/backed-up-settings.ts#SETTINGS', 'app/reading-settings.ts#showsHanja', 'app/components/Footline.tsx#Footline', 'app/components/vocab/use-list-choices.ts#useListChoices', 'app/components/vocab/use-saved-phrases.ts#useSavedPhrases', 'app/pronoun-person.ts#numberOf', 'epub/epub.ts#openEpub', 'epub/long-files.ts#cutLongParagraphs', 'epub/long-files.ts#cutIntoParts', 'forms/more-layouts.ts#RUSSIAN', 'forms/more-layouts.ts#UKRAINIAN', 'forms/more-layouts.ts#POLISH_PERSONS', 'forms/more-layouts.ts#FINNISH_PERSONS', 'import/kindle.ts#kindleBook', 'motion.ts#leaveAfterRemoval', 'practice/sessions.ts#keepSession', 'reader/gestures.ts#listenForWordGestures', 'reader/section-view.ts#relativeFontSizes', 'vocab/db.ts#saveBook'];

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
  [/vietnamese|address-words/u, ['vi']],
  [/ukrainian/u, ['uk']],
  [/english/u, ['en']],
  [/joined-pronouns/u, ['es', 'it']],
  [/romance/u, ['es', 'it', 'pt']],
];
