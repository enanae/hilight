# Gestures on a phone: requirements and options

Written 2026-12-01 for decision A9 of `launch-plan.md`. A brainstorm, not a decision. It starts from what the reader needs to do, then lists the gestures a phone gives us and which of them are already taken, and only then puts the two together.

## 1. What the reader needs to do with a finger on the page

The owner's four (2026-12-01):

| # | Need | Why it matters |
|---|---|---|
| R1 | **Scroll** by sliding | Reading is mostly scrolling; it must never be blocked or hijacked |
| R2 | **Set any level in one go**, without entering Word by word | Keeps the reader in the text; no four taps for a word they almost know. Today: the level ring |
| R3 | **See a word's meaning** quickly | The most common question while reading |
| R4 | **See a phrase's translation** quickly | Needs a selection of several words first |

Needs not named yet, for the owner to keep or drop:

| # | Need | Notes |
|---|---|---|
| R5 | **The cheapest action for the commonest change** | On a new book most changes are "unknown → known" or "unknown → learning". Today one tap moves a word one level along. Is that still wanted once the ring exists, or is the tap better spent on R3? |
| R6 | **Recover from a stray touch** within one more touch | Every gesture that changes data will sometimes fire by accident (a resting thumb, a scroll that starts on a word). The owner removed the notice after each tap, so the way back needs another home |
| R7 | **Stretch or shrink a selection** | The handles of B10 |
| R8 | **A whole sentence** translated | Today from the ⋯ menu; could be a gesture or stay a button |
| R9 | **Follow a link or footnote** in the book | A tap on a word inside a link is ambiguous today |
| R10 | **Turn a page / go to the next chapter** without scrolling | Taps at the screen's edges do this in vertical text; in horizontal text it is scrolling only |
| R11 | **Show and hide the bars** (focus) | Usually a tap on empty space in reading apps |
| R12 | **Nothing only by gesture** | Every gesture has a visible way too (a button, the popup), for screen readers, for people who find holds hard, and for discovery. Already a rule of the ring (story R.3) |
| R13 | **Works in every direction of text** | In vertical Japanese the line runs top to bottom and scrolling runs sideways, so "along the line" and "scroll" swap axes. In Arabic the line runs right to left |
| R14 | **The same meaning in Word by word** | A gesture on the page and the same gesture with the sheet open should not do two different things |
| R15 | **Learnable** | Each gesture is either one people already know from their phone, or taught once on the page (D2) |

## 2. What a phone gives us

| Gesture | Free to use? |
|---|---|
| Tap | Yes. Today: one level along |
| Double tap | Risky: Safari zooms on it (found in the phone script), and waiting to see if a second tap comes delays every single tap by about a third of a second |
| Hold, then lift | Yes. Today: the meaning. On a phone it means "select this" or "show options" in other apps |
| Hold, then slide | Yes. Today: the ring. On a phone it means "select text and stretch the selection" in every other app; 6 of 6 simulated readers tried it for a phrase |
| Slide up or down | Taken by scrolling (R1) |
| Slide along the line | Today: a phrase, if it starts before the hold time. It competes with scrolls that start a little sideways |
| Swipe from the left edge | Taken by the phone (Back in Safari) |
| Swipe from the bottom or top edge | Taken by the phone (home, notifications) |
| Pinch | Free. Readers expect it to change text size or zoom |
| Two-finger tap | Free but undiscoverable; nobody tries it by accident |

So there are really **four strong gestures** (tap, hold-lift, hold-slide, slide along the line) for at least six needs (R2 to R8 minus scrolling). Something has to give, or one gesture has to do two things depending on the direction it moves.

## 3. Three complete options

Each assigns every gesture once. The owner's ring (R2) is kept in all three.

### Option 1: today's, taught better
| Tap | Hold, lift | Hold, slide | Slide along line |
|---|---|---|---|
| One level along | Meaning | Ring | Phrase |

- Keeps what the owner already uses. Nothing to rebuild.
- Against the phone's habit: hold-slide selects text everywhere else. All six simulated readers tried it for a phrase. Teaching (D2) has to win against years of habit.
- The phrase slide competes with sideways-drifting scrolls.

### Option 2: the phone's habit, ring by direction
| Tap | Hold, lift | Hold, slide along the line | Hold, slide up | Slide along line |
|---|---|---|---|---|
| One level along | Meaning | Phrase (stretching as handles do) | Ring, as a half ring above the finger | Phrase (shortcut) |

- Matches what readers try first, and joins hold-slide, handles and "a word grows into a phrase" (B10) into one idea.
- The ring is drawn above the finger, so the finger no longer hides half of it.
- Weak spot: a finger that drifts upward while stretching a phrase opens the ring. Needs a clear angle and distance before either one commits. In vertical text "up" becomes "sideways".

### Option 3: the tap opens, the ring stays a hold
| Tap | Hold, then slide or lift | Slide along line |
|---|---|---|
| Meaning (the sheet, with the levels in it) | Ring; lifting without moving closes it | Phrase |

- The most discoverable: tapping a word is what every reader does first (6 of 6 in the test), and it would show the meaning, which is what a new reader wants.
- Changing a level costs two touches (tap, then a level in the sheet) or one hold with the ring.
- Loses the one-tap level change (R5). A reader who marks fast would use the ring for everything.
- Closest to LingQ, where tapping a word opens its card.

## 4. How to choose

1. The owner decides which of R5 to R15 are requirements.
2. Score the three options against the list (a table: meets, partly, no).
3. Build the best two behind a setting, as for B11, and run the simulated readers through the same five tasks: read a page and mark it, look up a meaning, translate a phrase, fix a stray mark, set a word to a far level. Measure touches, mistakes and what they tried first.
4. The owner tries both on the phone for a day of real reading, because feel decides gestures and the simulation cannot judge feel.
