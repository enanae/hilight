# Every number HiLight shows about reading, and what it counts

Design round C, "read, known and how far" (stories RK1 to RK9, locked 6 Dec 2026). Each number below means one thing,
and two places that show the same thing say the same number. Keep this list up to date when a number is added or
changes meaning.

## The rules

1. **Read** means the last word of a chapter came on screen while you were reading on (scrolling or paging) from
   earlier in it. The buttons under the text need not be on screen. A chapter that fits on one screen is read once it
   was there long enough to be read (40 characters a second), not after a look at it. A jump (Contents, search, a link, Next or Previous chapter, Back to my place, a word shown from Vocabulary)
   never adds or removes a tick. Code: `src/app/reading-tracker.ts`, record in `src/app/book-reading.ts`.
2. **How far** counts the story only, from where it starts to where it ends. Title page, contents, licence and
   credits are outside it. The edges are found once per book (`src/reader/story-start.ts`, `src/reader/story-end.ts`)
   and can be moved in "This book, as HiLight read it". Code: `src/app/story-range.ts`.
3. **Known** means the Known level only. Where a second number adds the middle levels (the words at them got right
   when last practised), it sits at the bar's yellow end after one "Aa" sample per middle level, each in its own look,
   with no sentence (R21 B: readers read "with the Learning, Seen before, Familiar and Almost known words you got right"
   three times). The words are kept for screen readers (`src/app/components/practice/KnownShareBar.tsx`). Never
   "Known or Learning".
4. **A percentage is a share of the text** (running words or characters). **A plain number counts words**, each word
   once.
5. Every percentage rounds down (`src/percent.ts`), so no place shows 100% before the end, and two places never
   differ by one.
6. Each number says what it belongs to: this chapter, this book, or this language.
7. **The look-up rate** (story PG3) is "1 word in every N you read": running words read ÷ words looked up, over a
   span of diary sittings. Words read are the running words that came on screen while reading on, each place once
   per sitting; a screen reached by a jump does not count (rule 1). A word looked up is a word the reader opened
   themselves (a tap, a hold, a click), once per sitting. A word the panel went on to by itself (Next, Previous, or
   after a mark) is counted apart and is not a look-up: it is shown whether or not the reader needed it. A span where
   the panel went on to more words than the reader opened says nothing, since how much help the reader needed cannot
   be told. N is rounded to two significant figures (25, 90, 250, 1,200). A span under 1,000 words read says nothing;
   one with no look-ups says "You read 2,400 words without looking any up." Counted in the analyser's words, so it
   works the same in Korean, Japanese and Chinese. Sittings begun before 10 Dec 2026 are left out: until then a word
   reached by Next counted as a look-up and one reached after a mark did not, so a book marked word by word at first
   showed "1 in every 80" then and "1 in every 9" later, for a reader who was getting on well.
   Code: `src/diary/look-ups.ts`, counting in `src/app/reading-tracker.ts`.

8. **The reader's words** (R22): every place that counts the saved words of a language (Vocabulary's search field,
   its level buttons and level totals, the end of Practice, a backup's message, the restore preview, Set all my
   words) counts them one way, `savedWordCount` in `src/vocab/word-count.ts`: each word once, under the word whose
   level it shows (its dictionary form where one is known), at that word's level, or, where only its forms are saved
   at different levels, the one further along. Ignored words are left out, in Vocabulary's list too
   (`src/vocab/ignored-words.ts`). So the levels add up to the whole. The same count is used for the restore preview's
   "Words in it" and its Known before and after (`rowsWordCounts`), for removing a level ("Its 96 words go back",
   per language), and for the thresholds that offer Sort first (`OFFER_BELOW`, `CHAPTER_OFFER_BELOW`, `fewWordsIn`).
   A change to many words (Mark the rest known, a page turn, Forget) is said in the same words: its message, its
   list, its line in Recent changes, its Undo question and what Undo did all count `changedWords` (each word once
   under its dictionary form, a form cleared under it not counted again, ignored words left out); the stored rows stay
   internal. When a book's
   table of forms joins saved forms under their dictionary form, a notice says how many, with one example, and the
   forms are listed under Backups, Recent changes (no Undo: a form and its dictionary form are one word). A join never
   lowers a level: forms at different levels stay apart until the reader matches them at a chapter's end.
9. **Due** (R22): a word is due when it was practised before and its time has come, or it was missed on an
   earlier day: one missed today waits for another day, on Home and in Practice alike. A word never
   practised is not due; it is new, and comes after the due ones. How many new ones come is the reader's choice, in
   Practice settings: "New words a day" (5 at first) and "Pause new words when more than this many are due" (40 at
   first), decided in `src/practice/new-words.ts` for Practise on the start page and for the words to practise today. The day's number
   counts every word and phrase practised for the first time that day, wherever it was practised. Code: `isDueAgain` and `dueParts` in `src/practice/schedule.ts`,
   read by the "All" of the words to practise today and "Practise 5 more" (due ones only). Since targeted Practice (TP7, 13 Dec) the
   start screen shows no count of the words due: the reader picks a session and a size, and the Start button says how
   many it gives. Each saved word is one item, under the word its level belongs to.
10. **A page** is one of the reader's screens at their text size, everywhere a reader sees "page" or "pages" (product
   owner, 10 Dec). While only short texts were shown, a page is counted from the size of the letters
   (`shortTextMeasure` in `src/reader/section-screens.ts`); before any was, it is about 1,500 characters (`CHARS_PER_PAGE`,
   defined once in `src/app/contents.ts`). A count of pages is rounded one way, up, by `roundPagesUp` in `src/app/contents.ts`
   (the last 2% of a page is the browser's rounding, not a page).
11. **One source each.** A chapter's pages and the pages left: `entryFacts` and `pagesLeftOnScreen`
   (`src/app/contents.ts`, `src/app/chapter-place.ts`); the story's pages: `chapterPages`; the chapters and their
   numbers: `bookChapters` (`src/app/book-chapters.ts`); how far through the story: `storyShare`
   (`src/app/story-share.ts`), said by `shareText` (`src/percent.ts`); finished: `bookFinished`
   (`src/app/shelf.ts`); the next pages: `nextPages` and `chapterPages` (`src/practice/ahead.ts`); how much of a
   book is known: `bookKnownShare` (`src/app/known-share.ts`). `tests/numbers-one-source.test.ts` names each.

## The list

| Where | What it says | What it counts |
|---|---|---|
| Bottom bar, left (default) | "4 pages left in this chapter", "Last page of this chapter" | The reader's whole screens at their text size below the one on screen, to the end of the Contents entry you are in (`pagesLeftOnScreen`). Text not drawn yet (a long chapter's far paragraphs) counts by its characters, at the length of a screen of paragraphs, measured once for the book, screen and text size and kept (`src/reader/guessed-text.ts`); a printed page of about 1,500 characters until it is measured. Where the screens cannot be measured, the pages after the one on screen from the characters left, rounded the same way (`pagesAfter`), so a chapter Contents calls "3 pages" says "2 pages left" on its first page either way. Settings › Try on › Page, "Bottom bar shows", can show instead: "74% of the book" (story read so far, rule 2, "Under 1% of the book" once begun and below 1%, as the start page says it), "Chapter 3 of 12" (place among the story's chapters, numbered as Contents numbers them), or no number. On a narrow phone the chapter's name is left out in the default choice. |
| Bottom bar, left at the end | "Finished" | The book is finished (`bookFinished`, the one rule: the story's last page came on screen while reading on, rule 1; a book of short stories also needs at least half of its stories read, `storiesFinished`), and you are at its end. Gone back to an earlier page of a finished book, the bar says the pages left there, as it says where you are; the start page and Recent books still say "Finished". |
| Vertical text on a phone, foot | "Page 12 of 240 in the book" and a thin line | The story's pages as the sum of the pages Contents shows for its chapters (`chapterPages`; chapters sharing a file count their file once), and the page on screen among them from the pages left in its chapter (`bookPage` in `src/app/vertical-foot.ts`). |
| Slip after a book first opens | "Skipped 9 pages before it." | The sections passed over before the story, in the same pages as Contents (rule 10), each at least one (`skippedPages` in `src/app/book-as-read.ts`). At a first opening the screen is rarely measured yet, so these are usually pages of about 1,500 characters. |
| Bottom bar, right | "64% known", under the bar of levels | Running words of the whole book at Known, out of all its running words (rule 3). Shown once the book is counted and 40% of it is known (`SHOWN_FROM_KNOWN`), unless hidden in Settings, Reading, Page and text. A press shows every level's share: each rounded down, Unknown what is left of 100. A level that has words is never "0%" but "Under 1%" (`shareText` in `src/percent.ts`, as every share of a book), and Unknown is "Over 99%", not "100%", once another level has words (`levelShares` in `src/app/components/LevelBar.tsx`). The bar itself also counts words inside saved phrases at the phrase's level. |
| End of a chapter, "Words in this book" | "64% Known", "8% Learning", "28% Unknown" | The same count, once the reader has marked a word of the language. |
| Shelf at the top of the page, under a cover | "64% known" | The same count for each book, from the word counts kept when it was opened (`shelf-known.ts`). A book that has not been counted says how much of it is read instead. |
| Contents | "Read" under a chapter | Rule 1. Kept per book; a book read before 6 Dec keeps its old ticks once. |
| Contents | "11 pages" | The entry's length in the same pages, rounded up: a chapter shown at this screen and text size in the screens it filled, so its first page says "10 pages left"; any other by its characters. |
| Contents | "1", "2", "3" before the names | The story's chapters as `bookChapters` finds them, the numbering the bottom bar's "Chapter 3 of 12" and Vocabulary's word page use: the parts of a chapter in its own file get none. None when most names carry their own number, and none until the book's text is measured. |
| Contents, a free book of stories | "Reading level 1 (easiest)", "Reading level 2" above the first story of each level | The level each story's own page names, from the site it comes from (`levels` in `src/app/starter-books.ts`, checked against each file by `tests/starter-books.test.ts`). |
| Contents | "You are here · 4 pages left" | The chapter you are in and the pages left in it, as the bottom bar counts them. "You are here" wins over "Read" while you are in it. After a jump, until a page is read on from there, "Your place · 4 pages left" counts the place left the same way (`pagesAfter`), and the entry on screen says "Viewing" (`src/app/reader-place.ts`). |
| Contents | thin line after each entry | The entry's length, not progress. |
| Contents | thin bar under the entry you are in | How far into the chapter you are, in characters, rounded down as every percentage (percent.ts), as "Back to my place" says it. |
| Contents | "Title page", "Before the story", "After the story" | Entries outside the story (rule 2). |
| Start page, Recent books (start page rows and the reading screen's tiles), book end covers | "15% read", "Finished", "Under 1% read"; on a tile "15%", "Under 1%" | Story read so far (rule 2), rounded down ("Under 1%" once begun and below 1%, so a first chapter read does not say 0%; `shareText`), counted from the place kept exactly as the bottom bar counts it (`src/app/story-share.ts`); the open book's tile from the reader's place now (`readShare` in `src/app/reader-place.ts`). After a jump the place, and so the percentage, stays what it was until a page is read on from there, also when the book is closed and opened again. A book whose text was never measured on this device shows what was kept of its story when it was last read, or no percentage: never its share of the whole file with the front matter, and never a guess from its number of files. "Finished" is `bookFinished`: read to the end once, and it stays when you go back; a book kept before the reading record says it at 100% rounded down, so 99.5% is not finished. |
| Start page, a free book of short stories; the end of its last story while the book is not finished | "29 short stories that start easy and get harder", "4 of 29 stories read" | The book's chapters as `bookChapters` finds them (`levels` or `stories` in `src/app/starter-books.ts`, checked against each file by `tests/starter-books.test.ts`), and how many of them are read (`chaptersRead`; at the last story's end `storiesLeft`). |
| Vocabulary, top | "64% of this book’s text you marked Known", and under the bar's notch "51% on 4 October" | Same as the bottom bar's "64% known" (`bookKnownShare`), worked out again when a level is left out of practice, as the bottom bar is. The notch: the same count at the book's first opening, dated with that day, each word at the level it had before the first mark made since (rebuilt from the diary, `levelsThen`), so a first round of Sort or a first mark does not count as known when you began (R21 B). A book kept before its first opening was dated says "when you began". |
| Vocabulary, under it | "In this book you look up about 1 word in every 90 you read. When you began it, 1 in every 25." | The look-up rate (rule 7): now over this book's last sittings up to 2,000 words read, then over its first counted sittings up to 2,000. "Earlier in this book" in place of "When you began it" when the book was begun before its look-ups were counted. Left out until both spans exist with no sitting in both, and when either span's rate cannot be told (rule 7). |
| Vocabulary, under it | "This counts the words you have marked Known…" with "Sort this book's unknown words" | What "% known" counts. Folds to "What this counts" once a round of Sort has been finished. The Sort button opens Sort with the words met in this book that are still unknown. |
| Reading log, This book, Over time | "How many words you looked up for every 100 you read, by chapter": a bar and a number per chapter; "In chapter I you looked up 7 words out of every 100. In chapter V you looked up 2." | Words the reader opened (rule 7) for every 100 running words read, over all sessions in the chapter, rounded; "Under 1" below 1. Chapters under 500 words read, or where the panel went on to more words than the reader opened, are left out. A session kept before 28 December 2026 counts only when it stayed in one chapter. Shown once two chapters have enough. Longer bar = more look-ups; grey. In a long book, the first chapter and the latest five, and a button for all. Not in All books. |
| Start page, under Practice | "Practise 20 words", "Practise 2 words and 1 phrase", and "Practise 2 more words and 1 more phrase" once some were practised that day | The words and phrases of the round the button starts, at most 20 (`waitingItems` in `src/app/practice-round.ts`, which Practice's own start asks too, so that the same ones wait in both; new words come the newest first here, and the most frequent first in Practice): those due (rule 9), then those marked and never practised; a word answered today waits for another day. The new ones are at most those left of the reader's "New words a day", and at most half of the round when the due words would fill it (rule 9). No button once nothing is due and the day's new words are practised: Practice's own row then says "Done for today" with a green ticked card (`src/app/practice-today.ts`). Never how many are waiting. |
| Start page, books not started | "Easier for you than El reloj", "About as hard as El reloj for you", "Harder for you than El reloj". Under Start another book the cover draws it: green up to this book's "% known", a dashed line at the book being read; held or pointed at, the two numbers sit on the fill and the line (R21 C). In Recent books, held: "You know 93% of the text in it, and 64% of El reloj." in the line's place. | Each book's "% known" (as the bottom bar, `bookKnownShare`), against the book opened last and not finished. Within 3 points, in the whole percents the cover shows (percent.ts), is "About as hard as", so the line and the numbers on the cover agree. The free book of the language and the rows of Your books with nothing read. Read while the browser is idle; no line until both are counted. |
| Book end | "You read it on 14 days, between 4 September and 2 December." | Days with a diary sitting of this book, and the first and last of them. Left out with no sitting. |
| Book end | The first page "Then, 4 September" and "Today" | The story's first 30 or so words, each in its level at the book's first opening (the `from` of its first change in a sitting since, a bulk mark counting as a change from Unknown) and now. Left out unless at least 5 words differ. |
| Vocabulary, level buttons | No number on screen; to screen readers "Known, 109 in this book" (with a book open) or "Known, 2,348" | The rows the list would show at that level with the search and filters as they are: with a book open, this book's words, said "in this book". |
| Vocabulary, over the list | "Practise 7 words", "Practise 2 phrases"; after a round left halfway "Practise the other 4 words" | The words of the round the button starts, at most 20, from the words the list shows at a practised level: those due (rule 9) first, then those never practised, the newest first, then those due on a later day (`src/app/practice-offer.ts`). Not the number of words in the list. Left out while searching. A mark made in the list neither adds nor removes the button: with none left it says "No words to practise", greyed out, until another list is shown. |
| Vocabulary, over the list once a level is chosen | "2,348 Known words", "In all your Spanish books"; with a book open and nothing typed, "In all your Spanish books, 109 of them in this book" | Saved words (or phrases) at that level in the language, all books, each word once (rule 8), as Practice end counts them (R21 B). The second number is the list under it: this book's words at that level. "Show all 2,348" beside it lists the words of every book, still at that level; then "Only this book" goes back. None on All, none in the level row, none for Unknown (the words never marked are the open book's only). |
| Vocabulary, Recent, a day's heading | "Yesterday 6 words, plus 74 marked all at once" | Words whose level was last set that day (each word once): first those marked one by one, then those marked all at once (Mark the rest known, a page turn, a backup; the app's marks kept 30 days and the diary's notes of Mark the rest known, which keep every word of a mark, in notes of up to 400 words each). A day with only one kind shows only that one ("6", or "74 marked all at once"). Said in words since 17 Dec (B-025: readers could not read the stack icon) (R21 B, graham-21). |
| Chapter end, under the words marked in this reading | "Practise 3 words" | As in Vocabulary, from the words marked in this reading that are not Known, without those practised today. From 3 words on (`MIN_WARM_UP`). At the book's end only "Practise them" is shown, which has these words too. The words above it are all those marked, the Known ones last, 6 at most, then "and 4 more", so they add up to the number of words above them. Phrases are not among them; they are listed once the button is pressed. |
| Chapter end, warm-up | "Next: El puente", a bar, and under it "Aa 64%" and, at the bar's yellow end, the middle levels' "Aa" samples and "82%" | Running words of the next chapter at Known (all of it, or its first 4 of the reader's pages when it is longer than 10: `chapterPages` in `src/practice/ahead.ts`); the second total adds the middle-level words answered right lately. |
| Chapter end | "3 words and 1 phrase marked this evening" under the title; at a later chapter end of the same reading, "This evening" with "24" (words and phrases together) and Open | The phrases are those first saved in the reading, as the list under the button and the Reading log show them (`phrasesOf` in `src/app/diary.ts`). The words are those given a level in the reading under way (the diary's sitting, one History entry), each word once, one by one or all at once (`sittingMarks` in `src/diary/sittings.ts`, as History and its Undo count them); a word only looked up is not counted. A bulk mark's words are kept in its notes, not among the sitting's 300 words, so a big Mark the rest known is counted whole and does not crowd out later marks. The reading is named as History names it, by the part of the day it began in ("this morning", "this evening", "tonight", "yesterday evening"), never "this reading session" (R21 B, kasia-14). |
| Chapter end | "14 words in this chapter are still unknown." | Different words with no level in the chapter. |
| Book end | "64%" on the bar, "51% on 4 October" at its notch | Same measure as the bottom bar's "% known" (`bookKnownShare`), now and at the first opening, taken as in Vocabulary (R21 B), and rounded by percent.ts, so 29 words of 100 say 29% here as there. |
| Book end, under "How the words were marked" | "8 words marked while you read it, and 793 with Mark the rest known" | Words of this book given a level since the first opening, one by one and all at once. |
| Practice, start (Warm up) | "El reloj · next 4 pages" | The pages the warm-up takes in the chapter being read, in the reader's pages (rule 10): the next pages (`nextPages` in `src/practice/ahead.ts`), at most 4, fewer at a chapter's end. Sort's "In the next pages" takes the very same span. |
| Practice, start (Warm up), under it | "puerta mirar ventana pan ciego" | The very words and phrases the warm-up's button takes at the size chosen, at most 12 and then "…" (`ChooseSession.tsx`). No figure: 6 of 12 simulated readers took "0%" there for their own score, or for how much they had done (27 Dec 2026). |
| Practice, start (Words to practise today) | "Start with 20 words" | Rule 9: the practised words and phrases due now, then the new ones left for today. "All" takes the due ones; 5, 12 and 20 take both, the new ones at most half when the due ones would fill the rest. "There are only 8 words to practise today." counts the same words. With none due, the row is named "Words not practised yet" (27 Dec 2026), holds every word never practised, whatever the day's number, since the reader asks for them. The row shows its first four words, unless the warm-up above it shows the same ones. No count of the words due is shown (TP7): a big number read as a debt. |
| Practice, start (a session or a list) | "Start with 12 words" | The session's words (TP5, TP6): at a level, those due and those never practised; on a list, every practised word on it not known today. "All" takes them all. No list shows how many of its words wait to be practised (TP3). |
| Vocabulary, search field | "Search 855 Spanish words"; with a level chosen "Search Learning Spanish words"; with a book open "Search the book’s words" or "Search the book’s Learning words", with no number | With nothing typed and no filter, rule 8 (`savedWordCount`), the number Forget and Practice say. A word typed in full also finds the word it is a form of ("skolen" finds skole). |
| History, a reading session | "leer, comer … and 12 more, and 793 marked all at once" | The session's words looked up or marked one by one (at most 300), then the words its bulk marks gave a level (`sittingMarks`). |
| History, Undo the marks from this session | "Set leer, comer, beber, 3 more and the 793 words marked all at once back to the levels they had before?", then "796 words set back to their earlier levels." | The same words, each once under the word whose level it shows; the words marked all at once go back to Unknown. Words changed since are skipped, so the result can be smaller. |
| Chapter end or page, after Mark them Known or K | "Marked 27 words Known.", "leer and 26 more: Known", Recent changes "Rest of a chapter marked Known · 27 words", "Undo 27 words?" | `changedWords` (rule 8) over the rows the mark changed: the card's count. |
| Chapter end, after Mark them Known | "You can still check these 793 words one by one." | Every word of the mark: the diary keeps all of them (`withBulk`), so Sort offers them all. |
| Settings, Data, Reset or delete | "Set 1,198 words in Spanish back to Unknown?", then "Set 1,198 words back to Unknown"; Recent changes "1,198 words set back to Unknown" | Rule 8 before and after. |
| Settings, Marks, Remove a level | "Its 130 words (96 Spanish and 34 Norwegian) go back to Learning.", then "Removed level “Familiar” and moved 130 words (…)" | Rule 8 per language, each language's Vocabulary total at that level. |
| Home, Backups, Settings, Data and the backup reminder | "Since then, 3 words, 2 phrases and 1 note have changed." | What the reader has saved, changed or removed since the last backup: words by rule 8; phrases by their level and what the reader wrote or chose for them, not by what HiLight looks up; notes only while backups include them (`savedChanges` in `src/app/backup-tally.ts`). |
| Restore preview | "Words in it 1,198", "Words on this iPhone 1,198", "Known 2,348 → 2,390" | Rule 8 over the backup's rows, this device's, and this device's with the plan applied. |
| Reading, after five words marked Known | "Check 20 words" | The round of the book's most common words it starts: 20, or fewer when the book has fewer unknown words (`roundTake` in `src/pile/pile.ts`, which Sort's start says too). |
| Book end | "12 words from this book are Learning." and "Practise them", or "Practise 5 of them" | The book's words at a middle level; the button practises exactly those words, as many as the size chosen takes. |
| Practice end | "Practise 5 more", with the first two of them | Rule 9: items of the same session's kind that are due and not answered today, at most 5. Never a word not practised yet. |
| Practice end, title | "20 words practised today", "3 words and 2 phrases practised today" | Every word and phrase of the language answered today, in all of the day's rounds, each once (`practiceToday` in `src/app/practice-today.ts`). With nothing left for today, a ticked calendar page and "Done for today" take its place, also at the top of Practice when it is opened again that day. Never how many are left. |
| Practice end, summary | "12 words: 9 right, 3 missed." | Answers in this session. |
| Practice end, the stairs | Six steps up to Known, five for phrases and in languages without Choose | One step for each right answer it takes when given on the day the word is due: one for each step of its path, and three in a row at Produce (`src/practice/until-known.ts`). |
| Practice end (not a warm-up) | "Your words in Norwegian: 111 Known · 40 Learning" | Saved words per level in the language. No bar: it read as "almost done". |
| Sort end | "40 words sorted", "20 in this round" | Every word sorted since Sort opened; the round apart once there is more than one. "Undo this round" undoes the last round only. |
| Sort check | "2 known, 1 ignored. 2 to sort next." | Answers in this round. |
| Back to my place | "You were 40% into Capítulo II.", "You were at the start of Capítulo II." | Place in that chapter, rounded down; "at the start of" below 1%, and "You were in" when the chapter's length is not known. |
| Word page, Family | "22 more" in the last circle; "Chapter 3" on the card of a pressed word | The words of the chosen group after those in the circles now; the chapter of the last sentence with the word on a page already read, numbered as Contents numbers it. |
| Word page, Sentences | "Chapter 3 · Capítulo III · 4 sentences", "9 sentences in 4 of the book’s 12 chapters", "▲ you are in chapter 3" | Chapters numbered as Contents and the bottom bar number them (`bookChapters`); a book not open by the chapters kept with its reading record. Chapters that share a file count among the book's chapters, though a sentence there gets no chapter. Before the story is known, the chapter's title alone, with no number. |

## The chapter strip (R21 B)

Every Known figure (the chapter end's warm-up, Vocabulary's top) sits on a strip of the open book's
story chapters (`bookChapters`), one small segment each, the chapters read (rule 1) filled. A lens widens from the part
the figure counts down to its bar: the lit chapter at the chapter end, the whole strip in Vocabulary. So 79% for the next chapter and 77% for the book look different before
they are read. Left out for a book of one chapter. Code: `src/app/chapter-strip.ts`, `components/ChapterStrip.tsx`.

The same strip, with no lens, sits under each book in Your books on the start page in place of the "% read" bar, so
reading chapter 1 of 29 fills a segment though the book is still under 1% read. The chapters are kept with the book's
reading record (`chapters` in `src/app/book-reading.ts`) whenever it is open and measured; a book not opened since
keeps the plain bar.

## Bars that stay (RK8)

- Bottom bar's small bar: the whole book's text at Known (only when turned on, PG1).
- Reading log's Over time bars: words looked up for every 100 read, by chapter (grey).
- Vocabulary band: the same, with marks at 95% and 98%.
- Warm-up and chapter end bars: the next chapter's text known.
- Start page "% read" bar under a book: the story read (the chapter strip once the book's chapters are kept).
- Download and marking progress bars, and the practice session's dots: work under way.
- The Data page's storage bar: a breakdown, not progress.

Removed: the bar at the end of practice (read as "almost done"), and the filling track under Contents entries (now a
thin line for length only).
