# Phone test script

About 15 minutes on a real iPhone in Safari (launch plan item G1, story U3.3 in the test report). It covers what the simulators and the simulated readers cannot: how touch feels, Safari's own behaviour, the on-screen keyboard, the Home Screen app and offline use.

**Before you start.** Have one epub in the Files app (a Spanish one is easiest). Make a backup of your words first (More → Back up), in case anything goes wrong.

**How to fill it in.** For each step, write what happened in the last column: "ok", or a few words on what was different. A screenshot helps for anything odd. Write the phone model and iOS version here: ______

## 1. Install and open (3 minutes)

| # | Do | What should happen | What happened |
|---|---|---|---|
| 1.1 | Open `https://enanae.github.io/hilight/` in Safari | The start screen, with no layout jumps while it loads | |
| 1.2 | Share → Add to Home Screen → Add | The HiLight icon on the Home Screen, with its name spelled "HiLight" | |
| 1.3 | Open HiLight from the Home Screen | It opens full screen, without Safari's address bar; the top bar colour matches the app | |
| 1.4 | Tap "Open an epub" and choose the book | One tap on the book opens it (no "tick, then Open"); the book shows within a second or two | |

## 2. Gestures on the page (4 minutes)

| # | Do | What should happen | What happened |
|---|---|---|---|
| 2.1 | Tap an underlined word | It moves one level along; no notice pops up | |
| 2.2 | Hold a word for about half a second, then lift | The definition sheet opens when your finger lifts; no text selection or iOS callout | |
| 2.3 | Hold a word, then slide your finger away from it | A ring of your levels appears around your finger; lifting on one sets it | |
| 2.4 | Slide your finger along a line across three words | The words are outlined and the phrase sheet opens | |
| 2.5 | Slide along a line and on down onto the next line | The phrase continues across the line break; the page does not scroll | |
| 2.6 | Swipe up to scroll, starting on a word and drifting a little sideways | The page scrolls; nothing is selected or marked | |
| 2.7 | With the definition sheet open, drag its handle up, then down | It grows, then shrinks or closes; nothing behind it is tapped by accident | |

## 3. Word by word with one thumb (3 minutes)

| # | Do | What should happen | What happened |
|---|---|---|---|
| 3.1 | Hold a word and lift to open its definition, then tap Next ten times | Each tap moves to the next word; the word stays visible above the sheet; the buttons never move under your thumb | |
| 3.2 | Mark five words in a row with the level buttons | With "Go to the next word after marking" on, each mark moves on by itself | |
| 3.3 | Open a phrase (2.4), then tap Next | It moves along the text as in a word's sheet | |

## 4. The keyboard over the sheet (2 minutes)

| # | Do | What should happen | What happened |
|---|---|---|---|
| 4.1 | Open a word's definition, scroll down to "Add a note", type a sentence | The note field and its buttons stay visible above the keyboard; typing does not trigger shortcuts | |
| 4.2 | Save the note, close the sheet | The note shows next time you open the word | |
| 4.3 | ⋯ → Fix this word, type in the dictionary-form field | The field is not hidden by the keyboard | |

## 5. Turning, leaving and coming back (3 minutes)

| # | Do | What should happen | What happened |
|---|---|---|---|
| 5.1 | Turn the phone sideways with a definition open, then back | The sheet stays usable in both; the reading place is kept | |
| 5.2 | Note the chapter and percentage, close the app fully (swipe it away), open it again from the Home Screen | The same book at the same place, within about a line | |
| 5.3 | Switch on Airplane Mode, open the app, read, mark a word, open Practice | Everything works except new lookups, which say so plainly | |
| 5.4 | Look up a word you have not looked up before, still offline | A clear "Could not connect" with a way to try again | |
| 5.5 | Switch Airplane Mode off and try the lookup again | It works | |

## Later, once

| # | Do | What should happen | What happened |
|---|---|---|---|
| 6.1 | Leave the Home Screen app unopened for at least eight days, then open it | Your words and book are still there (Safari may delete data of sites not opened for seven days; a Home Screen app should be spared). This is launch plan item E1 | |

## After the run

Send the filled-in table, or just the rows that were not "ok", in the project thread. Each row that failed becomes a finding in the test report with the screenshot.
