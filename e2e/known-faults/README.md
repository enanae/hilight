# Known faults

Ten faults that were once in HiLight, were reported by its owner and were fixed. Each patch puts one of them back into
a copy of the app. They are for testing the simulated readers: a reader who uses a copy with a fault should come across
it and complain about it, and a reader who uses a clean copy should not complain about something that works.

These patches are never applied to a version that is published. A simulated reader must never see this folder, the name
of a fault, or a sign that something was put back.

Apply one with `git apply e2e/known-faults/<name>.patch`, build, and undo it with `git apply -R`.

| Patch | What the reader sees | Where they meet it | Fixed in | Same as the original? |
| --- | --- | --- | --- | --- |
| `mark-lost` | The mark on some words is gone after Next word or Close. | Marking a word whose panel follows a certain dictionary form. German: Meine, hat, dem, wird, ruft. Rare in Spanish. | PR 741 | Same effect. The old cause has no effect any more, so the mark is dropped in `save-level.ts`. |
| `forgotten-phrase-back` | A phrase that was just forgotten is back when its panel closes. | Forget this phrase, then Close. | PR 190 | Same effect, made anew. |
| `empty-card` | "Start another book" looks like a button, and nothing happens when it is pressed. | Start page, once a book has been opened. | PR 1143 | Same effect. The card is shown in every language. |
| `vocabulary-swipe` | Vocabulary closes when the reader pulls down to scroll up. | Vocabulary, on a phone. | PR 737 | Same effect. |
| `end-count` | The chapter's end counts words inside a saved phrase as still unknown. | A chapter's end, after saving a phrase in that chapter. | PR 424 | Same cause. |
| `two-right-answers` | A Practice card has two right answers, and one of them is marked wrong. | Practice, a card with three definitions, for a word whose definition has several parts. | PR 767 | Same effect, but on almost every such card. The old cause shows too rarely for a short test. |
| `raw-notes` | A definition ends in leftovers such as "[with (+ ) 'to do something']". | About a third of the definitions that start with "to". | PR 744 | Same text, on other words. The free books' first chapters have none of the words it was on. |
| `word-under-panel` | The word that was tapped is hidden under the panel. | Tapping a word low on the screen, near a chapter's end, on a phone. | PR 775 | Same effect. |
| `narrow-definition` | A long definition is squeezed into a narrow column beside the word and cut off. | A long word that is shown with its dictionary form (German: beschäftigt), on a phone. | PR 740 | Same effect. |
| `slow-definitions` | "Looking up…" for about two seconds at each new word. | Every new word that is opened. | PRs 770 and 807 | Same effect, with a fixed wait of 2.2 seconds. |

Each patch was checked on 25 December 2026 by doing the same steps in a clean copy and in the copy with the fault, on a
phone-sized screen with real definitions: the fault showed in the second and not in the first.

When a change to the app makes a patch stop applying, make the patch again so that the reader sees the same thing, and
do the steps in the table once in both copies.
