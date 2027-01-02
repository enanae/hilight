# One place for each rule

Ane, 25 December 2026: "we don't want important things like this to be spread out a million different places across the
code."

A rule that a reader can notice is decided in one file. Every other part of the app asks that file. When two parts of the
app each decide the same thing, they agree at first and differ after the next change. On 25 December this was found to
have caused, among others, a word card that jumped when a phrase was opened, keys that did something else than their
buttons, and Contents staying on top of the book on a phone held sideways.

## Before you write a rule

1. Look for it in the list below, and search the code for the words a reader would use for it.
2. If it has a file, ask that file. If the file cannot answer your case, change the file, and not the place that asks.
3. If it is decided in several files, move it to one before you add another case.
4. A fact about something the reader has (what a book is called, whether a word is ignored, whether a chapter has been
   read) is a rule too, not only what happens after a press. Add a test to `e2e/screens-agree-on-saved.e2e.mjs`: it makes
   the change as a reader does, and reads every screen that tells of it.
5. If it is new and more than one screen will need it, give it a file of its own and add it to the list.
6. If a second copy can be found by a search, add the rule to `tests/guards/one-place.test.ts`.

A difference between two screens can be meant. Then the one file says so, with the reason.

## Where the rules are

| Rule | Decided in | Held by |
|---|---|---|
| Which colour the iPhone gives its bars at the top and foot of the screen, on every page | `.bar-colour` in `src/styles/base.css`; the browser's bar elsewhere: `src/app/theme.ts` | `e2e/bar-colour.e2e.mjs`, `tests/theme.test.tsx` |
| Which words share a level beyond what the tables of forms say (best and good, niño and niña), and which have one each (भाई "brother", बहन "sister"), in every language; looking a word up changes none of it | `src/forms/word-pairs.ts`, with the words in `src/forms/pairs/` | `tests/word-pairs.test.ts` |
| How the page moves when the app scrolls the book or the text on a full word panel, and where it will come to rest | `src/glide.ts` | `tests/glide.test.ts`, `e2e/page-glides.e2e.mjs` |
| How a part, or a sheet, that gets higher or lower goes to its new place | `src/app/on-its-way.ts`; what stands under the part: `src/app/use-makes-room.ts`; a sheet with a higher next screen: `src/app/use-sheet-rises.ts`; the word panel: `src/app/components/word-panel/use-top-edge.ts`, and where the text of the reader's own panel ends meanwhile: `endAtTheLevels` in `src/app/components/word-panel/own/moves-on-screen.ts` | `e2e/every-picture.e2e.mjs`, `e2e/page-glides.e2e.mjs`, `e2e/own-word-panel.e2e.mjs` (`whatIsReadEndsAtTheLevelsAtNextAndPrevious`), `e2e/edit-word-panel.e2e.mjs` (`whatIsReadEndsAtTheLevelsAllTheWay`) |
| How a thing swiped sideways goes on or back when it is let go | `src/swipe-release.ts`; when a page turns: `src/swipe-to-turn.ts` | `e2e/swipes.e2e.mjs`, `e2e/vertical-swipe.e2e.mjs` |
| That a word is filed under one word, never under the several its dictionary names (vorm is not "vor dem"; Vietnamese người yêu is one word) | `oneWordForm` in `src/text/word-key.ts` | `tests/levels-from-phrases.test.ts` |
| Which words of a guessed name Next and Previous pass | `src/app/name-steps.ts` | `e2e/name-marking.e2e.mjs` |
| Which downloaded voice reads each language | `CHOICES` and `ON_IPHONE` in `scripts/fetch-voices.mjs`, which writes `src/voice/voices.json`; which of Supertonic's ten voices: `speakerOf` in `src/voice/supertonic.ts` | `tests/built-in-voices.test.ts` |
| Which words a downloaded voice makes ready before Listen is pressed, and which word it makes first | `sayAhead` in `src/voice/built-in-voice.ts`, `src/voice/speech-turns.ts` | `tests/voice-ahead.test.ts` |
| How a downloaded voice is played, and that Safari, and every browser on an iPhone or iPad, plays it as a sound file | `src/voice/play-sound.ts` | `tests/play-sound.test.ts` |
| When a word or a phrase is read aloud as it is opened: once, and a phrase only when the reader has finished picking it | `readOpenedAloud` in `src/app/listen.ts`, asked in `src/app/open-word.ts` | `e2e/read-aloud.e2e.mjs` |
| Which places a click on the page closes, and that the click does nothing else | `src/app/page-click-closes.ts` | `e2e/page-click-closes.e2e.mjs` |
| Which key does which action, in the keyboard layout of any country | `src/app/action-keys.ts`, and `src/app/popup-keys.ts` for a + on a digit key | `tests/action-keys.test.ts`, `tests/popup-keys.test.tsx`, `wordPanelKeysWorkInEveryCountry` in `e2e/keyboard.e2e.mjs` |
| What a phrase's card offers, for its buttons and its keys | `src/app/phrase-card.ts` | `e2e/card-rules.e2e.mjs` |
| Whether the top bar cuts a line, so that it is hidden and its words do not count as on screen | `isCutAtTop` in `src/reader/screen-words.ts` | `tests/pale-lines.test.ts`, `e2e/pale-line.e2e.mjs` |
| That a press beside the open card only closes it, and does not turn the page too | `src/app/press-closed-panel.ts` | `e2e/card-rules.e2e.mjs` |
| What every kind of word card and phrase card does | `e2e/lib/card-kinds.mjs` lists the kinds | `e2e/card-rules.e2e.mjs` |
| That a card on a computer leaves the whole sentence in view, for a word and a phrase | `sentenceRect` in `src/app/pressed-word.ts`, asked in `src/app/components/word-panel/place-panel.ts` | `e2e/card-rules.e2e.mjs` |
| What a word panel the reader has put together can hold, in which looks, and how much room each needs | `src/word-panel/parts.ts`, `room.ts` | `tests/word-panel-moves.test.ts` |
| Where a part on such a panel can go, and what happens when a row is full | `src/word-panel/moves.ts` | `tests/word-panel-moves.test.ts` |
| Which place a finger means while it drags something on such a panel, and whether there is room there | `src/word-panel/places.ts` | `tests/word-panel-places.test.ts` |
| What a change to the panel of a word does to the parts that only phrases have, and the other way round | `src/word-panel/both-kinds.ts` | `tests/word-panel-moves.test.ts` |
| What counts as a press on the top of such a panel, which opens More, and when it is for the button beside it | `src/app/components/word-panel/own/use-press-on-top.ts` | `e2e/own-word-panel.e2e.mjs` |
| Which panels a reader keeps: in use, own, earlier, and saved with a name | `src/word-panel/stored-panels.ts` | `tests/word-panel-stored.test.ts` |
| Which parts have something to say about a word, and what each says and does | `src/app/components/word-panel/own/word-subject.tsx` | `e2e/own-word-panel.e2e.mjs` |
| The same about a phrase | `src/app/components/word-panel/own/OwnPhrasePanel.tsx` | `e2e/own-phrase-panel.e2e.mjs` |
| The word panels a reader can start from | `src/word-panel/starting-panels.ts` | `tests/word-panel-stored.test.ts` |
| What every page of a word or a phrase in Vocabulary does: its keys, the way back, and the card it came from | `goBack` in `src/app/components/VocabPanel.tsx`, `src/app/components/vocab/step-back.ts` for where it leads and where its button stands, `src/app/word-in-vocabulary.ts` for the card | `e2e/vocabulary-page-rules.e2e.mjs` |
| That Home is right from the moment a closed book slides off it: the book, its place and lines, the language, today's words | `closeBook` in `src/app/open-book.ts` puts the place on the shelf before the slide, `bookLeaving` in `src/app/what-is-open.ts` says that it slides | `e2e/home-behind-the-book.e2e.mjs` |
| How a word's or a phrase's sentences are listed on its page, and which one is open at first | `src/app/components/vocab/SentenceList.tsx` | `e2e/vocabulary-page-rules.e2e.mjs` |
| Where the parts of a Practice card stand, and that the word stays where it is while the card is answered | `src/app/components/practice/use-still-card.ts`, sizes in `src/styles/practice-card.css` | `e2e/practice-still.e2e.mjs`, `e2e/practice-one-kind.e2e.mjs` |
| What every card in Practice has and does: Previous and one button that goes on under it, F, the reader's own note | `src/app/components/practice/StepCard.tsx` | `tests/practice-card-rules.test.tsx` |
| How a question before deleting ends: the red button, how long it waits, and “You cannot undo this.” | `src/app/components/DeleteButton.tsx` | `tests/guards/one-place.test.ts` |
| Whether a level goes on to the next word, for a word and a phrase | `marksMoveOn` in `src/app/word-mode.ts` | `e2e/card-rules.e2e.mjs` |
| What Escape closes: the last thing opened, and nothing under it | `src/app/escape.ts`, and `src/app/shortcuts.ts` once only a whole place or the word card is open | `tests/sheets-close-alike.test.ts`, `e2e/sheets-close-alike.e2e.mjs` |
| Whether a place stands beside the book or covers it | `src/app/components/frame/frame-place.ts` | `e2e/landscape.e2e.mjs` |
| How wide and tall a phone or a computer is | `src/screen-size.ts` | `tests/guards/one-place.test.ts` |
| Which earlier pages the Reading log offers to read again, and which page of a session is the hardest | `src/diary/earlier-page.ts`; whether the book can be read for it: `hasItsBook` in `src/app/earlier-page.ts` | `tests/earlier-page.test.ts` |
| How many words were looked up for every 100 read in a chapter | `chapterRates` in `src/diary/look-ups.ts` | `tests/progress.test.ts` |
| Whether the reader is offline | `src/dictionary/network.ts` | `tests/guards/one-place.test.ts` |
| Which dictionary answers first: the one the reader downloaded, then Wiktionary | `fetchWiktionary` in `src/dictionary/wiktionary-lookup.ts`; `lookupWord` then has the entry renewed from Wiktionary | `tests/offline-dictionary.test.ts`, `e2e/offline-dictionary.e2e.mjs` |
| Whether a Japanese particle belongs to the word before it | `src/app/joined-particles.ts`, with what each adds in `src/text/japanese-particles.ts` | `tests/joined-particles.test.ts` |
| What is downloaded, when, and what works without internet: [`downloads.md`](downloads.md) | `src/downloads/` fetches, checks, stores and removes. `src/app/download-state.ts` says how far a download is | `tests/guards/one-place.test.ts` |
| What is the definition and what is the explanation in brackets after it, on a short line and in a definition made of two words ("banana + leaf") | `src/dictionary/explanation.ts` | `tests/compound-entry.test.ts`, `tests/word-panel-senses.test.ts` |
| Which pieces of a Korean word may be its parts, and what each means there | `src/dictionary/korean-parts.ts` | `tests/korean-parts.test.ts` |
| Which page of the dictionary a word is read from, and when a word printed with a capital is a name before it is an ordinary word | `src/dictionary/ways-to-find.ts`, with the capital letters read in `src/dictionary/casing.ts` | `tests/book-names.test.ts`, `tests/casing.test.ts` |
| Which names of people, places and firms are read as names in every language, and what is said of them | `src/dictionary/well-known-names.txt` | `tests/well-known-names.test.ts` |
| Which definition of a word is shown | `src/app/shown-definition.ts`: `definitionWhileReading` for the word panel, `definitionOf` and `entryShowing` for every other screen | its unit tests |
| Where the definition this device keeps of a word is found when its print is not known, as in a list or its search (a German noun is kept under its capital) | `placesKept` in `src/dictionary/cached-lookup.ts` | `tests/definition-memory-own-senses.test.ts` |
| When something stored on the device is out of date | `src/stored-versions.ts` | `tests/guards/stored-versions.test.ts`, `tests/guards/stored-definitions.test.ts` |
| When two spellings are the same word | `src/text/word-key.ts` | its unit tests |
| Which words are ignored, on the page, in every count and list, in Sort and in Practice: a name as it is printed, any other word in all its forms | `src/vocab/ignored-words.ts`; whether the word pressed is a name, `toggleName` in `src/app/word-mode.ts`: by its own sentence, `src/app/name-guess.ts`; when it begins the sentence, by the whole book, `mostlyNames` in `src/text/book-names.ts` | `tests/ignored-words.test.ts`, `e2e/ignore-everywhere.e2e.mjs` |
| Which level a word has | `src/vocab/vocabulary.ts` | its unit tests |
| Which word a level pressed in the word panel goes to; the word shows the same level whether it is selected or not | `src/app/context-word.ts`, with `wordOfMeaning` in `src/app/components/word-panel/senses.ts` | `tests/level-agreement.test.ts`, `e2e/level-when-selected.e2e.mjs` |
| How words are matched to a grammar pattern | `src/phrases/grammar-patterns.ts` | its unit tests |
| Which pages of the open book count as read: for the sentence on a card in Practice, and for the words on the Family page | `src/app/pages-read.ts` | `tests/card-sentence-read.test.ts`, `tests/pages-read.test.ts` |
| Which words of a family the reader has read, which come later in the book, and which are not in it, and in what order they are shown | `src/families/family-places.ts` | `tests/family-places.test.ts` |
| Which language a book or a pasted text is read in | `src/app/choose-book-language.ts` | `tests/language.test.ts` |
| Which words “Practise 7 words” takes in Vocabulary and at a chapter’s end, and what the button says | `src/app/practice-offer.ts` | `tests/practice-offer.test.ts`, `e2e/practice-offer.e2e.mjs` |
| How much of a text is known | `src/app/known-share.ts` | its unit tests |
| How a book's words at each level are drawn and said, and that the shares add up to 100 | `src/app/components/LevelBar.tsx` | `tests/level-bar.test.tsx` |
| From what share how much is known is shown while reading | `SHOWN_FROM_KNOWN` in `src/app/top-strip.ts` | `e2e/top-strip.e2e.mjs` |
| Where the reader's place in the open book is, and how much of the story is read, for the cover, Home, Contents and the place saved: after a jump it is the place left, until a page is read on from there | `src/app/reader-place.ts`; the bottom bar counts the page on screen, `storyProgress` in `src/app/story-range.ts` | `tests/guards/one-place.test.ts`, `tests/toc-panel.test.tsx`, `tests/open-book.test.ts` |
| How a percentage is written, and "Under 1%" for a share of a book that is something but not yet 1% | `src/percent.ts` | its unit tests |
| What counts as the same day, today and yesterday | `src/days.ts` | `tests/guards/one-place.test.ts`, `tests/days.test.ts` |
| Which words a list gives in Practice (all of them, whatever the level), and that an answer never moves an Unknown or Known one | `src/app/components/practice/list-items.ts` | `tests/targeted-practice.test.tsx` |
| How a list shows its words | `src/app/components/ListWords.tsx` | `e2e/targeted-practice.e2e.mjs` |
| How much of a definition is an answer to pick in Practice: without a long explanation, and with the first few of many words for the same thing | `shortMeaning` in `src/practice/choices.ts` | `tests/practice-believable-choices.test.ts` |
| Which wrong answers Practice offers beside a definition: of what kind (a noun, a verb, a phrase, a grammar pattern), of what shape, of small words like it ("every month" beside "in front of"), and never one that names a word instead of a meaning | kinds: `src/practice/word-class.ts`; shapes: `threeChoices` in `src/practice/choices.ts`; phrases and grammar from HiLight's own lists: `src/practice/listed-phrases.ts`, the phrases those of `src/practice/everyday-phrases/` | `tests/practice-believable-choices.test.ts` |
| What Practice says of a wrong answer that was picked: which word it belongs to, and how much of the definition is quoted | `src/practice/wrong-answer.ts`; the sentence: `src/app/components/practice/WrongAnswerLine.tsx` | `tests/practice-wrong-answer.test.tsx`, `e2e/practice-wrong-answer.e2e.mjs` |
| Which definition Practice and Sort show for a word in its sentence, and which form of the word it is of (`printed`) | `entryForSentence` in `src/app/sentence-help.ts`, through `src/app/entry-for-card.ts`; for a word that shares the level of another (abuela, abuelo), `partnerEntry` there | `tests/practice-believable-choices.test.ts`, `tests/expressions.test.ts`, `e2e/practice-own-definition.e2e.mjs` |
| What a Sort card looks its word up as | `src/app/sort-lookup.ts` | `tests/sort-lookup.test.ts` |
| Which sentences a Sort card has and in what order, and how it says how often the word comes again | `cardSentences` and `timesAhead` in `src/pile/pile.ts` | `tests/pile.test.ts` |
| Whether the names of the levels fit on the level buttons, on every screen that has them | `src/app/components/word-panel/LevelNamesFit.tsx`; who sees names at all, `src/app/level-names.ts` | `e2e/levels.e2e.mjs`, `tests/level-names.test.ts` |
| Which words Sort offers first: those not sorted yet, then those a sort left Unknown, then the names of the book | `newWordsFirst` in `src/pile/pile.ts`; which words are names, `namesOfBook` in `src/text/book-names.ts` | `tests/pile.test.ts`, `e2e/sort.e2e.mjs` |
| Which definition Sort gives for a word on its card, under "Set levels", in the line above the next card and in the list at the end, and how the form it is of is named ("va: goes, is going") | `src/app/components/sort/card-definition.ts` | `tests/sort-short-definition.test.tsx` |
| Whether the download of the sentence translation is offered: once for each language, and not again after an answer anywhere; again by a card that translates unasked when an accepted download is not here in a later visit | `src/app/translation-invite.ts` | `tests/translation-invite.test.ts`, `tests/phrase-translation-question.test.tsx` |
| How many right answers are left until a word is Known | `src/practice/until-known.ts` | `tests/until-known.test.ts` |
| Whether the reader is done with Practice for today, and how much was practised, for its end, its start and Home | `src/app/practice-today.ts` | `tests/practice-today.test.ts`, `e2e/practice-today.e2e.mjs` |
| Which words come tomorrow, and which “Practise 5 more” gives | `afterToday` in `src/app/practice-today.ts` | `tests/practice-today.test.ts` |
| What the steps of Practice are called, on its cards, in Settings and in Help | `STEP_WORDS` in `src/practice/steps.ts`; the website's Help repeats them in `tools/site-pages/help.mjs` | `tests/practice.test.tsx` |
| Which words and phrases wait to be practised, for Home, for Practice’s own start and for “Done for today”, and how they are counted and named (“Practise 2 words and 1 phrase”) | `waitingItems`, `comesInPractice` and `practiseLabel` in `src/app/practice-round.ts` | `tests/practice-today.test.ts`, `e2e/practice-today.e2e.mjs` |
| What Continue reading opens from a place over the page | `src/app/continue-reading.ts` | `e2e/practice-today.e2e.mjs` |
| How many new words Practice brings, for Practise on Home and for “Words to practise today” | `src/practice/new-words.ts` | `tests/practice.test.tsx` |
| How the house is drawn, and which books stand in it, for the top of the page, the Home button, the menu and the pictures in Settings and Help | `src/app/components/HouseMark.tsx`; the books: `houseHues` in `RunningHead.tsx` | `tests/house-mark.test.tsx` |
| How an icon is drawn, and which icon a tab has | `src/app/components/Icon.tsx`; icons that only the word panel uses: `word-panel/WordPanelIcon.tsx`; the tabs: `TAB_ICONS` in `PlaceTabs.tsx`; "Back up now": `back-up-icon.ts` | |
| What the places in the app are called | `src/app/place-names.ts` | `tests/guards/one-place.test.ts`, `tests/place-names.test.ts` |
| How long a press may be the second of a double press, on a new control or a red button | `src/app/press-guard.ts` | `tests/press-guard.test.ts` |
| When the book takes no press, as its card slides | `src/app/press-guard.ts` | `tests/press-guard.test.ts`, `e2e/motion-on.e2e.mjs` |
| How a part of the screen asks for what it has to wait for (a definition, a sentence, a count): begun before the screen is drawn, the answer about another word never shown, a late answer left out | `useAnswer` in `src/app/use-answer.ts` | `tests/guards/asked-for-one-way.test.ts`, `tests/use-answer.test.tsx` |
| How the words of a wait (“Looking up…”) are shown | `src/app/components/WaitWords.tsx` | `tests/guards/one-place.test.ts`, `e2e/every-picture.e2e.mjs` |
| Where the page's edge is in the launch picture an icon was made with | the number in `start_url` in `public/manifest.webmanifest`, read by the boot script in `index.html`; the glide in `src/styles/loading.css` | `tests/start-path.test.ts`, `loading-page:phoneOlderIconGlidesFromItsLaunchPicture` |
| How long a wait goes on before it is shown | `src/app/use-arrives-after-wait.ts`, and `--wait-shown` for the CSS; the steps of opening a book: `STEPS_WAIT_MS` in `src/app/cover.ts`, and `--opening-steps-shown` for index.html's page | `tests/guards/one-place.test.ts`, `tests/opening-note.test.ts` |
| When a place comes in: once it knows what it shows, and at the latest when a wait would be shown | `src/app/use-ready-to-show.ts` (Vocabulary, Practice, a book opened from the start page); a place that must read something first: `ready` in `Modal.tsx` | `tests/use-ready-to-show.test.ts`, `e2e/nothing-jumps.e2e.mjs` |
| What a Ukrainian, Russian or Polish verb is said to be the finished form of, and where -ся says “yourself” | `tools/verb-partners.mjs` puts it in the family file; `src/families/verb-parts.ts` reads it. Where that line is not drawn, a Polish verb's partner beside the word is from its dictionary page (`use-head-facts.ts`) | `tests/verb-parts.test.ts`, `e2e/verb-parts.e2e.mjs` |
| What a book is called, on every screen: the name the reader gave it, or the title found inside it, or its own | `src/app/book-titles.ts`; a book on the shelf is renamed with it | `tests/guards/one-place.test.ts`, `e2e/screens-agree-on-saved.e2e.mjs` |
| Which phrases were saved in a reading session, for the Reading log and the chapter's end | `phrasesOf` in `src/app/diary.ts` | `e2e/screens-agree-on-saved.e2e.mjs` |
| What changed since the last backup (words, phrases and notes), for Home, Backups, Settings and the reminder | counted in `src/app/saved-changes.ts`, kept and said by `src/app/backup-tally.ts` | `tests/saved-changes.test.ts` |
| What Home says about the backups, and when it warns | `homeSentence` and `muchToLose` in `src/app/backup-risk.ts` | `tests/backup-risk.test.ts`, `tests/start-copies.test.tsx` |
| The text of the page where the reader stopped, which Home shows | kept with the place, `pageTextHere` in `src/app/reading-place.ts` | `tests/start-screen.test.tsx`, `tests/page-text.test.ts` |
| What a backup contains, for every name stored on the device | `src/app/left-out-of-backup.ts` and the backup | `tests/backup-every-key.test.ts` |
| Which settings a reader keeps or changes when they add from a backup | `isReadersSetting` and `withoutSettings` in `src/app/backed-up-settings.ts` | `tests/backup.test.ts` |
| What HiLight knows about a language ([what stays elsewhere](language-descriptions.md)) | the language's two files, in `src/languages/` and `src/languages/reading/` | `tests/language-descriptions.test.ts` |
| What the code asks about each language | [`language-questions.md`](language-questions.md) | `node tools/language-questions/build.mjs` |
| Whether a word is a comparative or a superlative, and what the word panel says about it (“more”, “most”) | `src/forms/comparison.ts`, with each language's endings under `wordPage.comparison` in `src/languages/reading/` | `tests/comparison.test.ts` |
| Whether a rule about a word's class is sure enough to come before the sentence's translation | `src/text/sure-class.ts`, asked in `src/dictionary/sense-fit.ts` | `tests/sense-fit.test.ts` |
| Which Thai words are cut or joined otherwise than the word list's counts say, by the word beside them | `src/text/thai-words-told-apart.ts` | `tests/thai-words-told-apart.test.ts` |
| What a Japanese word means after a number, as the end of a longer word, and before する (記録する “to record”) | `src/text/analysers/japanese-suffixes.ts` | `tests/japanese-suffixes.test.ts` |
| Which pronouns stand after a Portuguese verb, and the letter the verb loses before them (comê-lo) | `src/text/portuguese-pronouns.ts` | `tests/portuguese-pronouns.test.ts` |
| Finnish and Turkish verb endings the tables of forms lack: “without doing” (käyttämättä, beklemeden) | `src/text/finnish-pieces.ts`, `src/text/turkish-pieces.ts` | `tests/finnish-pieces.test.ts`, `tests/turkish-pieces.test.ts` |
| Whether a word that can say “did” or “done” is the participle in its sentence (har åpnet) | `src/forms/past-or-participle.ts` | `tests/past-or-participle.test.ts` |
| Which Hindi verb only adds to the verb before it (सो गया, “fell asleep”) | `src/text/hindi-second-verb.ts` | `tests/hindi-second-verb.test.ts` |
| Which Chinese verbs printed apart are one word (见了面) | `src/text/analysers/chinese-split-words.ts` | `tests/chinese-split-words.test.ts` |

## Simpler, in numbers

Ane, 25 December 2026: "are we simplifying the code?" For each rule that gets one place: how many files decided it before
and after, and the lines of app code (`src/`, without tests) that came and went.

| What | Files before | Files after | Lines out | Lines in |
|---|---|---|---|---|
| What a phrase's card offers, for its buttons and its keys | 3 | 1 | 46 | 78 |
| Whether a place covers the book | 4 | 1 | 16 | 20 |
| Whether the reader is offline | 14 | 1 | 27 | 39 |
| When something stored is out of date | 6 | 1 | 73 | 113 |
| How a question before deleting ends | 5 | 1 | 67 | 76 |
| Whether a level goes on to the next word | 2 | 1 | 22 | 50 |
| What Next and Listen do on a guessed name | 2 | 1 | 6 | 45 |
| How a download is fetched, checked, stored and removed | 10 | 1 folder | 1,039 | 1,149 |
| What counts as today and yesterday | 7 | 1 | 55 | 65 |
| What Escape closes, for “Add to your lists” | 2 | 1 | 8 | 6 |
| What the places in the app are called | 17 | 1 | 46 | 79 |
| How long a press may be the second of a double press | 2 | 1 | 8 | 6 |
| Functions that nothing used, held by `tests/guards/unused-exports.test.ts` | | | 255 | 5 |
| **Together** | | | **1,668** | **1,731** |

## Rules that still need one place

None of those found on 25 December 2026 are left. They are on the page
[Where HiLight decides things](https://claude.ai/artifact/78XurUmqzuRhRGrrEhat3n). Add a rule here when you find one that
is decided in several files and cannot move it yet.

Most waiting times in the code stay where they are used, because each has a reason of its own. The second press on
"Back up now" is counted from when the backup was handed over, and the one on a message from when it came up by itself, so
those two are longer (half a second).
