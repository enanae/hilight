# Phone test script

About 25 minutes on a real iPhone. It covers what the simulators and the simulated readers cannot: how touch feels, Safari's own behaviour, the Home Screen app, memory and use without internet. Checked against the app on 27 December 2026, with a tap set to give the definition, as it is from the start.

**Before you start.** Have one book in the Files app, and one long Korean book. Make a backup of your words first (⋯, then Backups), in case anything goes wrong. Help shows which version of HiLight you have. It should be 2.5.0 or later.

**How to fill it in.** For each step, write "ok", or a few words on what was different. A screenshot helps for anything odd. Write the phone model and iOS version here: ______

If you have time for only one thing, do section 1.

## 1. A long Korean book (10 minutes)

| # | Do | What should happen | What happened |
|---|---|---|---|
| 1.1 | Open the long Korean book | A loading page that stays still, then the text with its highlights, all at once | |
| 1.2 | Tap a word, then press Next word about fifty times, with and without Listen | It keeps moving on; the page never goes white or starts again | |
| 1.3 | Read on for a few minutes, go to a later chapter from Contents, and go on with Next word there | The same | |
| 1.4 | Use another app for a minute, then come back | The book is shown as you left it, without loading again | |

## 2. The Home Screen app (3 minutes)

| # | Do | What should happen | What happened |
|---|---|---|---|
| 2.1 | Open `https://enanae.github.io/hilight/` in Safari | The start page, with nothing that jumps while it loads | |
| 2.2 | Share, then Add to Home Screen, then Add (skip this if it is there already) | The HiLight icon on the Home Screen, with the name "HiLight" | |
| 2.3 | Open HiLight from the Home Screen | It fills the screen, without Safari's address bar | |
| 2.4 | Press Open a book and choose the book in Files | The book opens, with no flash and nothing that appears piece by piece | |
| 2.5 | Switch the phone to dark mode, close HiLight fully and open it again | No white flash if HiLight is set to follow the phone | |

## 3. Touch (4 minutes)

| # | Do | What should happen | What happened |
|---|---|---|---|
| 3.1 | Tap an underlined word | Its definition is shown at the bottom, with the level buttons under it | |
| 3.2 | Press Next word ten times, quickly | One word further each time; the button stays under your thumb; the page does not zoom | |
| 3.3 | Give five words a level with the level buttons | Each gets its highlight at once | |
| 3.4 | Close the definition. Hold a word, then slide up | You can choose a level above the word | |
| 3.5 | Hold a word, then slide along the line | The words are selected as a phrase; the phone's own text selection does not show | |
| 3.6 | Swipe to scroll, starting on a word | The page scrolls; nothing is selected or given a level | |

## 4. Typing and turning the phone (3 minutes)

| # | Do | What should happen | What happened |
|---|---|---|---|
| 4.1 | Tap a word and write a note | The field stays above the keyboard; the page does not zoom | |
| 4.2 | Turn the phone on its side with a definition open, then back | Everything fits both ways, and you are at the same place in the text | |

## 5. Without internet (4 minutes)

| # | Do | What should happen | What happened |
|---|---|---|---|
| 5.1 | Close HiLight fully, turn on Airplane Mode (and turn off Wi-Fi), and open HiLight from the Home Screen | The same book at the same place | |
| 5.2 | Read, give a word a level, and open Practice | Everything works | |
| 5.3 | Tap a word you have not looked up before | HiLight says that you are offline | |
| 5.4 | Turn Airplane Mode off and tap the word again | The definition is shown | |

## Later, once

| # | Do | What should happen | What happened |
|---|---|---|---|
| 6.1 | Leave the Home Screen app closed for at least eight days, then open it | Your words and book are still there. Safari may delete what a website has stored after seven days without a visit; a Home Screen app should not be affected | |
