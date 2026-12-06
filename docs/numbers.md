# Every number HiLight shows about reading, and what it counts

Design round C, "read, known and how far" (stories RK1 to RK9, locked 6 Dec 2026). Each number below means one thing,
and two places that show the same thing say the same number. Keep this list up to date when a number is added or
changes meaning.

## The rules

1. **Read** means the end of a chapter came on screen while you were reading on (scrolling or paging) from earlier
   in it. A jump (Contents, search, a link, Next or Previous chapter, Back to my place, a word shown from Vocabulary)
   never adds or removes a tick. Code: `src/app/reading-tracker.ts`, record in `src/app/book-reading.ts`.
2. **How far** counts the story only, from where it starts to where it ends. Title page, contents, licence and
   credits are outside it. The edges are found once per book (`src/reader/story-start.ts`, `src/reader/story-end.ts`)
   and can be moved in "This book, as HiLight read it". Code: `src/app/story-range.ts`.
3. **Known** means the Known level only. Where a second number adds the middle levels, it says so in words: "With
   your Learning words" (`src/app/known-words.ts`). Never "Known or Learning".
4. **A percentage is a share of the text** (running words or characters). **A plain number counts words**, each word
   once.
5. Every percentage rounds down (`src/app/percent.ts`), so no place shows 100% before the end, and two places never
   differ by one.
6. Each number says what it belongs to: this chapter, this book, or this language.

## The list

| Where | What it says | What it counts |
|---|---|---|
| Bottom bar, left (default) | "4 pages left in this chapter", "Last page of this chapter" | Pages of about 1,500 characters from the screen to the end of the Contents entry you are in. Settings › Try on › Page, "Bottom bar shows", can show instead: "74% of the book" (story read so far, rule 2), "Chapter 3 of 12" (place among the story's chapters), or no number. On a narrow phone the chapter's name is left out in the default choice. |
| Bottom bar, left at the end | "Finished" | The story's last page came on screen while reading on (rule 1), and you are at its end. |
| Bottom bar, right | small bar and "64% known" | Running words of the whole book at Known, out of all its running words (rule 3). Nothing is shown until the book is scanned. Kept in every bottom bar choice. |
| Contents | "Read" under a chapter | Rule 1. Kept per book; a book read before 6 Dec keeps its old ticks once. |
| Contents | "You are here · 4 pages left" | The chapter you are in and the pages left in it. "You are here" wins over "Read" while you are in it. |
| Contents | thin line after each entry | The entry's length, not progress. |
| Contents | "Title page", "Before the story", "After the story" | Entries outside the story (rule 2). |
| Start page, Your books, book end covers | "15% read", "Finished" | Story read so far (rule 2), rounded down. "Finished" as in the bottom bar. |
| Vocabulary, top | "You know 64% of this book’s text · 51% when you began it" | Same as the bottom bar's "64% known". |
| Vocabulary, under it | "With your Learning words, 82%." | Known plus the middle levels; shown only when it differs. |
| Vocabulary, level buttons | "Words in this book, each counted once": "109 Known" | Different words in the list at that level (rule 4). |
| Start page, words tile | "212 Learning, 1,034 Known" | Saved words per level in that language, all books, each word once. |
| Chapter end, warm-up | "Known in El puente: 64%" and "With your Learning words: 82%" | Running words of the next chapter at Known; the second line adds Learning words answered right lately. |
| Chapter end | "14 words in this chapter are still unknown." | Different words with no level in the chapter. |
| Book end | "How much of this book’s text you knew: 51% at the start, 64% now" | Same measure as the bottom bar's "% known", at the first opening and now. |
| Book end | "8 words marked while you read it, and 793 with Mark the rest known" | Words of this book given a level since the first opening, one by one and all at once. |
| Practice, start | "Known in chapter III: 64%." | As the warm-up. |
| Practice end, summary | "12 words: 9 right, 3 missed." | Answers in this session. |
| Practice end (not a warm-up) | "Your words in Norwegian: 111 Known · 40 Learning" | Saved words per level in the language. No bar: it read as "almost done". |
| Sort end | "40 words sorted", "20 in this round" | Every word sorted since Sort opened; the round apart once there is more than one. "Undo this round" undoes the last round only. |
| Sort check | "2 known, 1 ignored. 2 to sort next." | Answers in this round. |
| Back to your place | "You were 40% into Capítulo II." | Place in that chapter, rounded down. |
| Word peek | "Sentence 3 of 12 · 40% in" | Where in the book that sentence is. |

## Bars that stay (RK8)

- Bottom bar's small bar: the whole book's text at Known.
- Vocabulary band: the same, with marks at 95% and 98%.
- Warm-up, practice start and chapter end bars: the next chapter's text known.
- Start page "% read" bar under a book: the story read.
- Download and marking progress bars, and the practice session's dots: work under way.
- The Data page's storage bar: a breakdown, not progress.

Removed: the bar at the end of practice (read as "almost done"), and the filling track under Contents entries (now a
thin line for length only).
