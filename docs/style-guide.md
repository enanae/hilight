# HiLight style guide

This guide says how HiLight looks and behaves, and why. It is written so that a future decision can see the reason behind a rule before changing it.

Each rule has three parts:
- **Rule:** what to do.
- **Why:** the reason, usually something readers ran into or a choice Ane made.
- **From:** the round, walkthrough or decision it comes from, with its date.

A rule can change when new evidence beats its "why". If you overrule one, write the new reason here, in the same place.

Status marks:
- No mark: settled and built.
- **(proposed)**: recommended, not yet confirmed by Ane.
- **(gap)**: the rule is settled, but some screens do not follow it yet. Part 14 lists these.

Related files:
- [`design-sessions.md`](design-sessions.md): how to run a design session: finding ideas, testing them with readers, and showing them to Ane.
- [`design-guidelines.md`](design-guidelines.md): the principles behind these rules (external cognition, Norman, information design, direct manipulation, embodied interaction and more), each with a check question. Read it before any design round or audit.
- [`design.md`](design.md): the technical detail of word marks, reader-defined levels, book type per script and the level menu. Its sections on colour values, the toolbar and the buttons are older than this guide. Where the two disagree, this guide wins.
- [`interface-text.md`](interface-text.md): how to write, find and check the text a reader sees.
- [`numbers.md`](numbers.md): what each count means.
- [`gestures.md`](gestures.md): taps, holds and keys.
- `src/styles/theme-tokens.css`: the values. When a value here and a token differ, the token is what ships and this guide needs updating.
- The design synthesis (project folder `design-synthesis/`, 7 Dec 2026): the full evidence behind these rules. It also lists placements that failed and looks that were turned down.

---

## 1. The idea

**Rule:** The book leads. The reading page is the one place with a strong character: Literata on warm paper, a yellow highlight on Learning words, a lilac underline on Unknown words. Everything else is a calm, modern, standard app layer that stays in the background: soft filled buttons, grouped rounded sections, solid bars and plain lists.

**Why:**
- In the brand round (7 Dec), all 8 readers named the same brand: a yellow highlighter on Literata, on warm paper.
- All 8 also said the book should lead, with the controls in the background.
- The reading page scored 4.25 out of 5 for "belongs". The screens that tried to be a book (a Settings "book" with a contents page, hard ruled frames) or a desk (drawn tiles) scored lowest, and no reader noticed the desk at all.
- Ane turned down the hard book frame ("like a game built in Unity ported to a phone") and dotted contents leaders in menus.
- Ane kept the soft iPhone-like controls and the 6 Dec Vocabulary look.

**From:** brand round, wide round and mixes (7 Dec); Ane's notes of 7 Dec, 11:13 and 11:23 UTC.

**The two reference screens.** When in doubt, make a screen look like one of these two:
- **The reading page** (as built after PR 265) for anything you read.
- **The Vocabulary tab** (as built 6 Dec) for anything you use.

**Retired metaphors:**
- **The Settings "book":** its contents page, coloured tab lines, book-face headings and dotted leaders. Readers called it "another app" in R19 and in the brand round.
- **The desk:** drawn desk objects. The wording already says "menu", and readers saw the tiles as phone widgets. Tools and the start page keep their tiles, with one line-icon family (open points P4: 6 of 7 readers first; locked by Ane 7 Dec).

---

## 2. Principles

The first ten came back in round after round, and most bad layouts in the record broke one of them. The eleventh is Ane's rule for how to make parts consistent.

### 2.1 Nothing moves under the finger
**Rule:**
- A button just pressed, if it is still on screen, stays exactly under the finger or pointer, so it can be pressed again without moving.
- Content above a button that gets pressed again and again has a fixed height.
- Results appear where the button was pressed.
- No height changes on scroll.
- A Remove that asks first turns red where it is, and Keep comes after it, so the row keeps its height and a second press in the same place removes. The row is gone at that press; the deleting goes on behind it (Ane, 25 Dec 2026: "very laggy or nonresponsive").

**Why:** Readers hit this in every round from 30 Nov to 7 Dec:
- level buttons jumped after a mark
- a Settings level card moved the pressed button 277 px
- the laptop card grew when its tabs were switched
- Vocabulary's folding header jumped (Ane: "jumpy transitions not acceptable")
- Sort buttons moved when a sentence wrapped
- auto-advance to the next word tripped readers in R18, R19 and R20

**From:** Ane's rule (2 Dec); PR 74, PR 130, PR 261; Vocabulary round (6 Dec).

**Check:** at phone and laptop sizes. The laptop card bug got through because only the phone was checked.

### 2.2 Often-used controls sit where the thumb is
**Rule:**
- On a phone, tabs, level buttons, Previous / Next and answers go in the bottom band.
- On a laptop, keep pointer travel short: things open next to what was clicked.
- Not in the bottom corners either: the corner on the holding-hand side makes the thumb bend into the palm with the wrist bent (the slowest, least precise spot on a phone), and the other corner is at the thumb's full stretch. A button pressed again and again goes in the middle of its row, wide and named, where a right or a left thumb sweeps without bending: the word panel's Next word, Practice's answers. On a phone the word panel's row is ‹, Next word, Ignore (mirrored for the left hand), with Close under it; the level row holds the levels only. Measure with `node e2e/screens.mjs --reach` and `node tools/reach-report.mjs` (thumb model in `tools/thumb-model.mjs`). Compare whole designs, with all their presses and slides, with `node tools/thumb-simulation.mjs` ([`thumb-simulation.md`](thumb-simulation.md)).
- Rare or risky actions may sit away from the thumb, on purpose. Sort's Undo is at the top for that reason; the word just answered also stands above the card with its level, where the eyes are.

**Why:** Controls placed at the top failed every time:
- Previous / Next chapter as small grey text at the top
- the title page's only "Next chapter" in the top right corner
- word page tabs at the top (2 of 8 readers reached them one-handed; 8 of 8 once they sat above the level row)
- messages arriving from the top (ranked last)

**From:** Ane (2 Dec); reading screen round 2; iPhone round (6 Dec); R16, R17; ergonomics round (9 Dec, 85 simulated readers: › in the bottom corner strained 14 of 20 interviewed; Next word in the middle won, study M2).

### 2.3 If it can be pressed, it looks like a button
**Rule:**
- Every action is a button with a fill: no underlined text actions, no grey text that is secretly a button.
- Things that cannot be pressed carry no button look: no fill, no chevron, no border.

**Why:**
- Plain-text controls were missed: grey "Close", 12 px chapter links, underlined footer links, Undo as underlined text.
- Inert things that looked pressable confused readers: step cards, Forms chips, a tile that looked chosen.

**From:** Ane's rule (practice round 2, 2 Dec); R16, R17.

### 2.4 One job, one look
**Rule:** One look each for:
- Undo
- Close
- the panel frame
- a heading
- a list row
- the icon set

A new screen uses the shared part. It does not draw its own.

**Why:**
- Undo had 4 to 5 looks in every round since R18. Close had 5 looks in 3 places.
- Text sizes reached 16, and Settings showed 3 to 4 layouts.
- Each extra look made readers feel they were "in another app".

**From:** R18 Q6, R19, brand round inspector; Ane's ONE DESIGN LANGUAGE rule (6 Dec).

### 2.5 A colour means one thing
**Rule:**
- **Yellow** means Learning. It is never used for a chosen state, a button or decoration. The one exception is the "Hi" mark, and the house drawn like it (its floor is the same yellow stroke). In Practice, "Did not know" has a yellow outline when Previous goes back to it, since a word got wrong is still being learned (Ane, 10 Dec).
- **Green** means Known. In Practice it also marks the right answer.
- **Lilac** means Unknown.
- **Ink** (the text colour) is for the main action and the chosen option.
- **Red** text means delete.
- Any other colour on a control is a mistake. See part 5.

**Why:**
- Yellow as decoration was "overdone" (Ane, 7 Dec). Readers in the wide round said yellow on buttons stops meaning Learning.
- Blue, green, teal and violet on controls were counted as off-palette by every brand reader.
- Blue selection broke the level colours (selection round).

**From:** brand round; selection round (6-7 Dec); button round B (6 Dec).

### 2.6 Numbers are honest, agree with each other, and do not nag
**Rule:**
- Every number says what it counts.
- Two numbers on one screen never mean different things in the same form.
- Progress shows at natural breaks (chapter end, book end), not on the page.
- There are no waiting counts, no streaks and no stats in Settings.
- Put the number before the noun ("109 known"). Never as a superscript.

**Why:**
- "Start with 6 words" gave fewer cards (about 12 readers).
- "II · 62%" next to "74% known" confused readers.
- "111 words known" read as almost done.
- Waiting counts were "a list of my mistakes" (9 of 9 disliked them).
- One reader: "If one number is wrong, I don't believe the others".
- Superscripts read as footnotes.

**From:** read/known/progress round (6 Dec); motivation research (7 Dec); sorting pile (4 Dec); Ane's rules.

### 2.7 Messages appear where they are about, and never cover the next press
**Rule:**
- A message appears in the place it is about and lasts until the next step. There are no timers.
- A message on the page's line also gives way when the reader reads on by half a screen (a scroll is reading, not a step, so small scrolls keep it). On a short screen, such as a phone held sideways, it then no longer covers the lines being read (motion round 9).
- One line, one message: a word's own message (with its Undo) comes first; an offer such as "Reload to update" waits behind it and gets the line as soon as the word's message has gone, by the next step or by reading on. Errors always come first.
- After Undo the line stays until the next step and says what was taken back, "casa: back to Unknown", with × and no button, so a second press cannot undo something else (motion round 9, 2B).
- Every message can be dismissed.
- A press on a message's own button leaves the open word open: Download in the offer of a voice closed the card with the Listen that had asked for it (27 Dec 2026).
- A download the reader started is shown from its first moment, and its end is said too: "Downloading the Supertonic Spanish voice (0%)", "Starting …", "The Supertonic Spanish voice is ready." Without the last one, Ane could not tell that a voice had arrived (27 Dec 2026).
- Asks (storage, backup, Home Screen) wait for a chapter end or 30 minutes of reading. The 30 minutes add up across visits, but an ask never comes before the reader has read for a minute in this visit (a reader who opens the app for a minute a day still hears it within a few days).
- **Coming back after updates: one card, then one message at a time** (Ane, 21 Dec: "a lot of overlapping notices"). Everything HiLight changed in the reader's words by itself as an update's one-time work ran (forms listed under their dictionary form, forms at different levels joined, levels given back, phrases folded into their grammar pattern, spellings joined) is one row each on the What's new card, each with its own Undo or button. The card comes once that work is done, so its rows come together, or after 8 seconds if the work waits on a slow download (rows that come later join the card, which stays up), and stays until the reader closes it. Each kind of change in each language has its own row, so no change hides another; after any number of updates there are at most a handful of rows, as each piece of one-time work runs once. While the work runs and while the card is up, the line holds no offer ("Reload to update", "HiLight closed unexpectedly"); the line never lies over the card, but sits above it, as above any band. A change met while reading (a form looked up) is still said in the line, where it happened.
- A message never covers the button the reader is about to press.
- **Anything that comes up on its own waits for the reader's hands to rest** (the What's new card, an offer or ask in the line). It comes up only after a second with no press, key or wheel, and with no finger or button held down; once up, it stays while it is wanted. A press that lands on it in its first half second is not taken: the hand was already on its way to something else. Something that answers the reader's own press (a word's message with its Undo, a tip) comes at once, as before. In code: `src/app/unasked.ts` (`useUnasked`).
- Tips show only when the reader used a longer way.

**Why:**
- On a laptop, closing a word with Escape and going for Menu brought the What's new card up at once, over the bottom bar, under the pointer: the click meant for Menu closed the card unread, and the menu did not open. On a phone the same tap did the same (random walks, 21 Dec).
- Coming back after several updates, a reader saw six messages: three replaced each other in the first second, one lay over the What's new card and hid it, and the rest came one after another as each was closed (21 Dec, e2e/return-after-updates).
- Toasts covered "Go on to …", the Sort buttons and the chapter-end buttons.
- Outlined "try this word" tips read as a stray selection in three rounds.
- Readers want to know before something changes.

**From:** messages round A, locked 6 Dec; Ane (4 Dec): every toast can be dismissed.

### 2.8 No lag
**Rule:**
- After a mark, move on at once.
- No pauses to "show feedback".
- No smooth-scroll before opening a panel.
- Every press shows at once that it was taken, also when what it starts takes a while (a save, a file, a download, a book opening). Show the result at once and let the saving go on behind it (a book taken off Recent books). Where the result has to wait, the button keeps its pressed look until it is there: `whileWorking` in `src/app/while-working.ts`, which `tests/guards/answers-at-once.test.ts` asks for. Work that keeps the whole page busy (a word split, a long chapter put up) begins one frame after the press, so that the pressed button is drawn first: `pressedFirst` in the same file. Work that may take longer than a moment also says what is being done, where its result will be said ("Making the backup file…", `src/app/working-notice.ts`). A book or a place that opens shows its own page from the press on. `e2e/answers-at-once.e2e.mjs` presses such buttons with everything slow held back.
- A second press must do no harm. Readers press twice, by habit or because nothing seemed to happen. `whileWorking` only keeps the pressed look: a second press starts the work again. That is fine where doing it twice comes to the same (a book opening, a page shown). Where it does not (a file made, a level added), let the button be `disabled` while the work goes on, or let the work itself take only one press at a time, as `src/app/make-backup.ts` does, when several buttons start it. `pressedFirst` takes no second press while it works. A new button that comes where the finger just was is guarded by `src/app/press-guard.ts`.

**Why:** Ane: "ensure all button keypress or click actions are immediately responsive" (25 Dec 2026). Ane felt the 350 ms pause after a mark and the scroll-then-reopen on Next as lag. "Any lag" is out.

**From:** word card feel (3 Dec); reading screen Study B (2 Dec).

### 2.9 Plain, familiar words
**Rule:**
- Use the word a new reader would guess, the one e-readers, language apps or plain speech use. Check what LingQ, Kindle, Anki or iOS call it.
- Never coin a label.
- Never write "quiet", "meaning" (say "definition"), "Say it" or "Produce" for a step of Practice (say what to do: "Remember the word"), or "line" for a highlight.
- On a laptop say "click", never "tap".

**Why:**
- Ane called invented terms "a repeated failing" (6 Dec).
- Phone words have shown up on laptop in every round since R18.

**From:** familiar words audit, PR 208 (6 Dec); writing voice notes. See `interface-text.md`.

### 2.10 Finished edges
**Rule:**
- No stray strips above a band.
- No sheet handle on a full page.
- No square band under rounded corners.
- No clipped label.
- No tabs running into each other.

Every mockup and build is checked for these on every screen, in all three themes.

**Why:** Rough edges make the app look unfinished. Ane found several on 6 Dec, and "word… : Learni…" was cut off in four rounds in a row.

**From:** Ane (6 Dec); rough edges, PR 261; R18-R20.

### 2.11 Cohesion never costs craft
**Rule:**
- Making parts consistent means one frame: the same spacing, surfaces, buttons and places. It never means stripping the designed details that show care. A plain, generic control is not "more consistent"; it is just less designed. Keep those details, and add them where a screen has none.
- A control shows what it does rather than naming it:
  - line spacing is drawn as lines, not "Tight / Normal / Loose"
  - text size is a scale from a small A to a big A, not "A− A+"
  - a theme is a tiny page in that theme
  - a level is an "Aa" sample or a word wearing its mark, not its name alone
  - a sound has a play button beside it
- Words and numbers stay as the label beside the picture, not in place of it.
- Keeping the detail does not mean keeping its old drawing. Redraw a creative solution so it belongs to the family: our ink, paper, corners, sizes and line icons, in HiLight's own voice. The aim is details that feel made for HiLight, never stock, factory-bundled controls, and never one-off styling that looks like another app.

- A picture of the app is made with the app's own parts, so that it changes when the app does. The pictures in Settings and the drawn reading screen in Help use the reading screen's own bars, marks, icons and buttons (`page-picture.tsx`, `bottom-bar-parts.tsx`, `FocusFill.tsx`, `ShowDefinition.tsx`), and their CSS (`page-picture.css`, `settings-*.css`) gives them only their size, room and corners, never a colour of their own. `tests/settings-pictures.test.ts` and `e2e/settings-pictures.e2e.mjs` fail when a picture and the app differ. A new picture is added to them.

**Why:** Drawing the shared parts as one family (7 Dec), the first combined design swapped today's drawn line-spacing pictures and size scale for words and A− / A+. Ane: "it looks nicer and like we put more care into the design with the visual details". A check then found nine more places where unifying had flattened a picture (Help's level key, the Vocabulary level filter, the level samples in Settings, the word page's mark and play button, the practice step circle, the setup samples, the Data drawing, reading progress on the shelf).

**From:** Ane, 7 Dec 12:47 and 12:54 UTC ("align creative solutions so they feel more cohesive while still nice and fitting to our brand rather than factory-bundled defaults"); shared components craft check (project folder `shared-parts/mix/craft-audit.md`).

### 2.12 Show it; don't explain it in small grey text
**Rule:**
- Small grey text is one short line only: about eight words, a second line under a name ("You can undo each page", "Under the definition, from any book").
- Anything longer is shown, not explained: a bar with a key in words, a drawing, a sample of the effect, a ladder. Where words are still needed, they are ink at body size.
- Text the reader opens on purpose (Help, fold-outs such as "More about each") is ink at body size.
- An empty page is a drawing, one ink line and one button.
- Numbers that change are given as both totals in words ("57% with the Learning words you got right"), never as a difference ("+3%"), which readers take for a gain.
- Settings keep a few words beside every picture: icons alone in Settings were misread by every reader.

**Why:** Readers do not read chunks of small grey text (Ane, 7 Dec, on the Warm up card). An audit found about 130 such places, most of them from a few shared styles. Eight readers then picked pictures over paragraphs for every screen tried.

**From:** Ane, 7 Dec 13:45 UTC; grey-text round, picks 1A 2B 3A 4A 5B 6A 7B (project folder `grey-text/`).

### 2.13 Motion says where a thing lives
**Rule:** one motion rule for the whole app, in `src/styles/motion.css`, with its times and curves as tokens in `theme-tokens.css` (`--dur-fast`, `--dur-panel`, `--dur-leave`, `--dur-turn`, `--dur-notice` for a sign in the book meant to be noticed, `--ease-arrive`, `--ease-leave`, `--turn-shift`). Motion started from code reads the same tokens through `src/motion.ts`.
- **A place comes in from where it lives, and goes back out the same way.** On a phone, places (Contents, Vocabulary, Practice, Sort, Settings, Help, the Diary) and the Text sheet rise from the bottom, where the button that opened them is. On a laptop a place comes in from the edge it stands at while the book moves aside with it, at the same speed. Coming in takes 0.25 s and settles softly; going takes 0.2 s and speeds away.
- **Cards move, the table does not** (Ane, 27 Dec: "it should move as if the cards are moving around on a table (the background)"). The desk tone behind the cards is one table for the whole app and never moves. What slides is the card that lies on it. When a place covers the whole screen of a phone, its card rises over the card that was there; the row with its title belongs to the table, so it stays still and only the words in it change. The desk tone is never carried over a card. Closing takes the card back down, and the card under it is seen lying where it was. `src/page-card.ts`; `e2e/motion-on.e2e.mjs` follows every frame.
- **A small card opened from a button** (the menu, Text on a laptop) rises a little from that button and fades in.
- **A page turns from the side it comes from in reading order:** the next vertical page and the next Settings page come from the end of the line (the right in a left-to-right book; the left in a right-to-left book or vertical text), the one before from the start. 0.2 s, from 24 px away. A new chapter does not slide: its title arrives (below).
- **The book is a card over the start page.** Opening a book slides its card up over the start page, and Home slides it back down, so the start page is seen lying still on the table underneath. The book's own bars change where they are. The book on screen when HiLight starts is there at once. `src/book-card.ts`.
- **What the reader asked for by touching the text appears at once, where it is** (the word card), and so does the next practice card: their buttons must not move under the finger that pressed them (2.1). A drag follows the finger and, on letting go, carries on at the finger's speed (`src/drag-motion.ts`).
- **The page is moved as a hand would move it** (Ane, 29 Dec: "does it jump or does it move upwards like as if moving a physical page?"). When the app itself scrolls the book, on a phone and on a computer (a step to a word out of sight, room for the word panel, a sentence opened from Vocabulary), the page starts from where it is and at the speed it has, and settles softly, within a quarter of a second when the way is short. Pressed again on the way, it goes on from there without a stop. From farther than two and a half screens only the last of the way is shown. Nothing waits for it: the word, its definition and its buttons are there at once. The reader's finger or wheel takes over at any moment. Going to a chapter, and back to a kept place, stays at once. `src/glide.ts`; `e2e/page-glides.e2e.mjs`.
- **The word panel's top edge goes with the page.** When what the low panel says gets longer or shorter, its top edge goes to the new height as quickly as any sheet, and all that is read above the buttons goes with it, the word first. The new word is there at once and the buttons do not move. It takes no longer than a quarter of a second, since the last lines of a longer definition are behind the buttons until then. `use-top-edge.ts`.
- **What a finger holds goes with it, and goes on from where it is let go** (Ane, 29 Dec). A low sheet pulled up by its handle or title grows with the finger until it is a page, and comes down the same way (`pull-up.ts`). A Sort or Practice card and a message go on off the side at the finger's speed, or back to their place (`src/swipe-release.ts`); the next card is there at once under the one that leaves. A page of vertical text and a page of Settings go with the finger that turns them (`src/swipe-to-turn.ts`).
- **A mark lands with a knock and leaves an afterimage** (motion round 1 done wide, 9 Dec: Ane found the first round too timid, so it started from a board of 15 directions borrowed from pens, ink, stamps, printing, games and reading rulers, which 36 simulated readers narrowed to 8 studies, and 66 more ranked them). As the word panel moves on after a mark, the word just marked takes its level at once and is struck down 5 px and springs back over `--dur-knock`, 0.2 s (`.hl-word-knock`, like a typebar striking the paper; Ane found the first 2 px knock too small to see and liked this one on the second board), and the fill of the word in focus, which jumps to the next word at once, leaves a copy of itself on the marked word that fades over `--dur-trail` (`.hl-word-trail`). Study B was first or second for 30 readers, with the best average place (2.9 of 8); the highlighter stroke with an afterimage came second (3.4), and the old settling wash seventh. Nothing waits for either: the focus, the panel's word and its buttons are there at once (Ane, 3 Dec, 2.8). The strike and the stroke of the new mark (`.hl-word-drawn`) start in the same frame and run together, and the mark is drawn before it is stored, not after the save (thread "Smooth the word-marking animation", 10 Dec: the stroke used to take the strike's place, which then started late and was cut off, and a slow save in Safari left the word struck with no colour; `e2e/mark-motion.e2e.mjs`). Work that follows a mark (the diary's note, the chapter end's count) waits until the mark's first frame is drawn and then takes one slice a frame. The margin tally (a tick per mark beside its line) split readers, 16 firsts and 10 lasts, mostly e-ink and no-motion readers for it, and is not built. Page: project folder `motion-feel/wide-round1/`.
- **A message fades in where it appears.** It does not travel.
- **A press shows at once and fades when the finger lifts** (`native-touch.css`, 9 Dec). Every control, found by its role (button, link, tab, menu item, a choice's label), takes the soft ink tint `--surface-hover-strong` the moment a finger lands, with no fade in, and lets it fade over `--dur-fast` when the finger lifts, as an iPhone's buttons do. A quick tap is still seen. A chosen option takes no press tint, as it takes no hover. Controls drawn as text alone dim instead. `tools/press-audit.mjs` holds every control on the key screens of a phone and lists those that show no press.
- **Sheets move one stop at a time and are firm at the top** (motion round 2, 9 Dec, 102 simulated readers: 44 firsts for one stop at a time). A flick moves a sheet one stop from where it began; a pull the finger carried most of the way to a further stop still ends there. A pull shorter than 40 px goes back where it began, even as a flick. There is no give past the highest stop. The book behind a panel keeps its colours (no dimming). The phone's word panel, closed by Close or any other way but a drag, sinks away down the screen over `--dur-leave`, as the Menu's places do; the book is readable under it at once, and the laptop's card still goes at once. When a page of Vocabulary comes in over the panel, the panel stands still until the page lies over it. Page: project folder `motion-feel/round2/`.
- **The low word panel is as tall as what it holds** (word panel focus group, 9 Dec, 102 simulated readers; 21 of 24 found the built mix better than the 8 Dec panel). Its top line holds the word, its reading and dictionary form, Listen as a round button beside the word, the definition beside them when it fits there or under them at full width (up to three lines), and Open in Vocabulary at the end. The row under it holds Translate the sentence and Fix, still visible, and ends with the chosen level's name, with what the level is for in a short form under it ("New to you"), right above the level row. No line is held empty for a longer definition: on a 375 px phone a one-line definition gives a 223 px panel (278 px before), and a longer one raises the top edge by what it needs, about 10 px for two lines beside the word. Stepping with ‹ and ›, the panel stays as tall as each word's own content: it keeps no empty band from a longer definition before it (Ane, 10 Dec, an empty band above the level buttons after "fuera"). The panel stands on the screen's bottom edge, so its buttons never move while stepping; only its top edge follows the definition's length. The word and definition follow the reader's text size at the larger sizes. Page: project folder `word-panel-focus/`.
- **A new chapter's title arrives; a place come back to is simply shown** (motion round 3 done wide, 9 Dec: Ane found the first round's 24 px chapter slide and dim margin bar too quick and too faint to notice, so it was redone from a board of 20 directions, slowed until each could be told apart, and ranked from frame-by-frame pictures). Going to the next or previous chapter, the text is there at once and stays still; the chapter's heading comes in a fifth larger and faded and settles over `--dur-notice`, 0.8 s, like a film's title card (`reader.ts`, turnChapter; 25 first places, least wanted by none; the sideways slide projector was least wanted by 47). A jump from Contents shows the chapter at once. Reopening a book, or going back to a kept place, shows the place at once, with no mark beside the line. A short red ribbon marked it until Ane had it removed on 27 Dec: it looked out of place and added little, since the book opens at the right passage and the marked and unmarked words show how far the reader has come. Do not bring back a mark for the reader's place. With reduced motion the title is simply there. Page: project folder `motion-feel/wide-round3/`.
- **A phrase that reaches its limit shows where it stopped** (motion round 4, 9 Dec, 66 simulated readers: best average rank). Dragged past 12 words or the paragraph's end, the phrase stops growing and a firm line in the text's colour stands just beyond the word it stopped at, on the side away from where the drag began (left in right-to-left text, below in vertical text), while the finger stays past it. The phrase panel still says why after the lift. How a selection starts is unchanged: the ink shape appears after a short slide (best average rank against a tint on touch, which read as a tap). Page: project folder `motion-feel/round4/`.
- **Back on a list, the row you came from stays marked** (motion round 5, 9 Dec, 66 simulated readers: 47 firsts). Back from a word's page to the Vocabulary list, that word's row keeps a soft fill (`--selected`) until the reader scrolls, presses in the list or uses a key, as the bar beside a line does in the book. Word pages, from the list or from a family, still open at once (39 firsts against 23 for turning like a page): readers look words up many times a session, and sideways movement made some feel sick. Page: project folder `motion-feel/round5/`.
- **Practice: the right answer stands out by the others stepping back** (motion round 6, 9 Dec, 66 simulated readers: best average rank). After a pick, the definitions that were neither right nor picked fade to 0.72 at once, so the right one (green) stands out, and the wrong pick keeps full strength, with its cross (part 8). Nothing moves, and nothing flashes in dark mode. The next card is still there at once (44 firsts). Page: project folder `motion-feel/round6/`.
- **Sort: one press gives a word its level, and the word stands above the next card with its definition** (Ane, 28 Dec, picked from 20 designs that 17 simulated readers tried; before, "Not sure" led to a review and a second round, and was lost when Sort was closed early). The row of levels is there from the first card, and stays in its place when the definition is shown, and from word to word. The definition comes beside the word. On a phone "Show the definition" stands above the levels, and says "Hide the definition" once it is pressed. In the column beside the book (laptop, iPad) the button stands beside the word and the definition takes its place, and the levels stand right under the card (Ane, 28 Dec: "weird blank space here"; with the levels at the column's foot, 380 px and more stood empty above them). The word above the card ends with its level's name, since five levels are only colours on their buttons. Before there is a last word its line is empty, so that the first card stands where the next ones will. A card answered by a button or a key is gone at once, and the next one is there at once however it was answered (motion round 7, 9 Dec, 36 of 66 firsts: key users press again before any motion ends). A word brought back by Undo fades in where it was over `--dur-fast` and can be answered at once (3C, best average rank). Page: project folder `motion-feel/round7/`.
- **A Sort card says in words how often its word comes again** (Ane, 28 Dec, picked from 23 designs that 16 simulated readers tried): "13 more times in this book", or "Not used again in this book". Before, a line with black marks showed the places, and none of 13 readers knew what the marks were; the words changed the answer of 8 readers in 11, and no picture changed any. "Another sentence" at the card's foot shows the word's next sentence, those already read first. It is there only when the word has more than one. Every card has the same height, and a long definition scrolls inside it and fades out where it goes on, so that this button and the levels stay under the finger. Files: project folder `sort-black-marks/`.
- **Nothing jumps, turns back or flashes, from the press until everything rests** (Ane, 29 Dec: "make sure everything works smoothly doesn't jump"). `e2e/every-picture.e2e.mjs` does the most used actions on a phone and looks at every picture that is drawn. Add an action there when you build a screen.
- **Waiting: nothing for a moment, then plain and still** (motion round 8, 9 Dec, 66 simulated readers). A wait is not shown for its first `--wait-shown` (0.4 s), so a quick answer flashes nothing; then grey bars stand still where the content will go (2B, best average rank; the old pulse was ranked last by every group, it glared in dark rooms), and words say what is waited for ("Looking up…", `WaitWords`). A chapter, or a book over the one on screen, opening no longer dims the page: after 0.2 s the footline says "Opening the chapter…" with a small turning circle, in the thumb's reach (1C, 33 firsts). What a seen wait was for fades in, in place, over `--dur-fast` (`.hl-arrived`, `useArrivesAfterWait`); what comes before any wait shows is simply there (3C, best average rank). Page: project folder `motion-feel/round8/`.
- **Undo: the old highlight is simply back, and the line says so** (motion round 9, 9 Dec, 66 simulated readers). The undone word's old highlight comes back at once (1A, 29 firsts: fast and keyboard readers will not wait on an effect; the wash and the ring split the rest). The message line stays and says "casa: back to Unknown" until the next step (2B, 42 firsts); a Redo in Undo's place was feared as a second mistake by one-thumb and tired readers. See 2.7 for when messages give way. Page: project folder `motion-feel/round9/`.
- **An opening book waits 1 s before the page says its steps.** Longer than other waits, when none is on the screen yet: most openings are over by then, and the steps only flickered past. When the book is ready the loading page is gone at once, with no fade, which laid its words across the text (films of 29 Dec 2026).
- **When the top of the reading page moves, every icon already on a phone keeps the old launch picture.** iOS fetches the picture once, as the icon is made, and never again, not even under a new file name (filmed on iOS 27.2, 30 Dec 2026). After a move the page would jump at every opening, for good. So whoever moves the page's edge, or changes the colours of the frame: draws the pictures again (`tools/home-screen-images.mjs`), raises the number in `start_url` in the manifest (iOS keeps that with the icon too), and lets the pages of icons with a lower number glide once from their own picture's edge (`.older-picture-edge` in `loading.css`). Icons without a number have the picture of 2.5.0 or earlier, 34 px lower. Number 2 is for the pictures of 2.6.0 if it is made from dev of 29 Dec (the page's edge as now, a black strip behind the clock), number 3 for those with the desk's tone there (PR 1749). The glide is first seen at the second opening after the update, since iOS shows the stored version once more. Never ask readers to remove the icon and make it again: a new icon starts without their books and words. A second such move needs a distance for each number, so think twice before moving it at all.
- **At an ending, only the ornament is set** (motion round 10 done wide, 9 Dec: a board of 12 ways of ending a chapter, ranked from frame pictures by two groups of 17 readers). The chapter end, its words, the Known bar and the way on are part of the page and simply there; the way on never moves under a thumb about to press it. Only the ❦ at a chapter's, part's or book's end is set onto the page as it comes into view: larger, turned a little and faded, settling over `--dur-notice` (`EndOrnament` in `chapter-end.tsx`), the same motion as a new chapter's title. It was the one card no reader put last; the wax seal and ruling off split readers, and a book cover closing, the end rising into place and a lamp were least wanted. A growing Known bar shows almost nothing for the 1 to 4 percent a chapter usually adds, so the bar's gain stays at once: the new share shows at once, with the gained part in its colour; a gain that grows read as game-like and moved while readers read the number. Readers who want a real stop at night chose a page of space, but most called it an extra scroll every chapter. Pages: project folder `motion-feel/round10/` and `motion-feel/wide-round10/`.
- **The reader can see where their words are kept** (motion round 12, 9 Dec, 66 simulated readers). Words live only in this browser on this device, and in discovery 17 of 36 readers did not know it. Vocabulary has no row about it: a row at its top (1C) was a box on every visit, and Ane had it taken out (10 Dec). Once ever, after ten words changed with no backup, the next chapter end says where the words are kept, with Back up now (1B, 29 firsts, for one-thumb readers who never open Vocabulary; `kept-here.ts`). Under "What you marked" at a chapter end, a tick and "Kept on this iPhone" (2B, 30 firsts; a count of words not backed up read as a debt to beginners, and stays in Backups and the weekly reminder). The device is named as the reader names it (`deviceHere`). Nothing is said after each mark. Page: project folder `motion-feel/round12/`.
- **Scrolling inside places: your place is kept, the title row takes you to the top, and tab words stay** (motion round 11, 9 Dec, 66 simulated readers). Vocabulary, opened again on the same book, is where the reader left its list (1C, 37 firsts; 2 put "always at the top" first); a word pointed at in the book still takes it to that word, and Words and Phrases still each start at the top. A tap on any place's title row, but not on its buttons, glides its content back to the top, as a tap on an iPhone's status bar does, and is at once with reduced motion (2B, 37 firsts, best average rank; `title-to-top.ts`). Tab words never fold to their icons (3B, 53 firsts; folding was ranked last by every group: it moved the row and caused mis-taps). The wheel in a laptop's place column never scrolls the book behind it, and on a sideways phone every place's last control can be reached (`e2e/place-scrolling.e2e.mjs`). Page: project folder `motion-feel/round11/`.
- **With reduced motion everything is at once.**
- Only transform, translate and opacity move, so the book is never laid out again during motion (drag-lag rules). A new piece of motion uses the tokens, not its own numbers.

**Why:** before this rule, Contents and Vocabulary slid in while Settings, Help, Practice, Sort and the Diary popped in and vanished; the book moved aside at 0.3 s while the panel beside it took 0.25 s; three page turns used three speeds and distances; one style asked for a token that did not exist. Ane (8 Dec) asked for consistent and smooth transitions between screens.

**From:** Ane, 8 Dec 15:47 UTC; thread "Make screen transitions smooth and consistent" (alternatives page in project folder `transitions/`). The press: thread "Make the app's motion feel designed" (9 Dec), where a press check found 10 of 75 controls showing no press (the cells of joined rows were pressed in the row's own colour) and secondary buttons fading their press in over 0.15 s. Design guidelines, principle 16.

---

## 3. Where things go

The placement register in the design synthesis has the full list, including what was tried and failed. These are the rules that come out of it.

### Phone reading screen
- **The text does not move when a panel opens.** Panels lie over the page. Only if the touched word would be hidden does the text move, once, by the minimum. Ane reported glitchy jumps (2 Dec).
- **The bottom bar shows "pages left in this chapter",** and beside it, once 40% of the book is known, how much of the book is known. A percentage of the book read and a percentage known side by side confused readers (6-7 Dec), so the pages left are the default.
- **Previous / Next chapter are real buttons at the end of the chapter,** pinned in place when pressed. As grey text at the top, readers missed them (R16, R17).
- **Any text at the very top sits below the 24 px band** that iOS blurs on a Home Screen app (PR 184). The blur fades out about 30 px down, so a thin line or bar needs to sit lower still (Ane, 15 Dec: the book's progress strip, then above the book's name, came out soft in the Home Screen app, though sharp in a Safari tab). The house in the reading screen's head is a drawing and stands at the very top (Ane, 28 Dec); a fixed strip with one background colour, `.bar-colour` in `base.css`, keeps iOS from blurring it. The iPhone also takes the colour of its own bars from that strip and from one at the foot, so a page whose top or foot is not the desk needs strips in its own colour.
- **The house with your books** stands at the top of the page, with an arrow beside it (Ane, 27 Dec: "the idea of the header is to allow to draw back the book card to look back at the desktop kinda. and that means you get to see your home and your other books"). It is drawn like the logo: the roof is one thick stroke, the floor is the logo's yellow highlighter stroke, and the reader's own books stand in it in the colours of their covers, one to six of them. It widens from the fourth book on. It is 22 px high and stands 8 px over the page's edge (Ane, 30 Dec: "the space between bottom of this icon and the edge is too small it bothers me"); the head keeps its height of 32 px, which the iPhone's start picture and the loading page share. One book alone stands wider, closed, with two lines for its title (Ane: option C). A press shows Home and the books, and its name for a screen reader is "Home and your books". Before 27 Dec the book's name stood here, and all of the seven Christmas readers missed that Home was behind it. Home itself, in that row and in the ⋯ menu, is the same house with "Hi" in it. Code: `HouseMark.tsx`.
- **The book's name is in the bottom bar,** over the pages left (Ane, 27 Dec). A press on the name, or on the line under it, opens Contents: the whole corner, out to the edges of the screen, is one button (Ane, 29 Dec: "it should be this whole little corner as the hitbox for the contents, not just the title text"). 14 of 14 simulated readers pressed the name to see the stories in the book. A press anywhere else on the bar opens the menu, as ⋯ at its end does (Ane, 29 Dec: "the menu bar should open anywhere you press on the bottom bar, not the contents"), except on how much of the book is known, which shows the levels.
- **How much of the book is known** is a bar with a piece for each level: Known in ink, each middle level in a strong form of its colour (halfway between its highlight and its text colour, the same in every theme), Unknown last in a light violet. Small gaps part the pieces, and a level with any text is at least a dot wide. It is in three places (Ane, 27 Dec: "While reading and in the other two"):
  - **While reading,** in a button beside ⋯, over "62% known". A press, or a pointer that rests on it, shows every level by its name with its share. A mark makes the bar move and no message says so. It is shown from 40% known: readers who saw a low figure were discouraged by it. It is left out on the smallest phones (320 px), in vertical books on a phone, and with text so large that "in this chapter" would be cut. Settings can hide it.
  - **At the end of a chapter,** in the first card, with each level's share in words.
  - **Under the books in the shelf,** over "62% known".

  The shares that stand together add up to 100. Code: `LevelBar.tsx`, `BookLevels.tsx`, `top-strip.ts`. Drawings and readers' answers: the project folder `level-bar/`.
- **The shelf of books opens under the page's card:** the card slides down and the books show above its top edge as it goes; closing, it slides back up over them (Ane, 15 Dec).

### Word panel (phone)
- **The word panel is the low panel, and only the low panel** (Ane, 10 Dec: "we now only use the low panel and the full vocabulary page"). It opens low for each new word: one line with the word and definition, the row of buttons, the level row, then ‹ Close ›. It cannot be pulled up and has no handle, as an iPhone sheet that does not change size has none; pulled down or flicked down, it closes. Everything the old pulled-up panel held lives on the word's page in Vocabulary (its definitions, forms, family, history, every sentence and the note), opened by the round Open in Vocabulary button; a tap on the word's line opens nothing (on a panel of the reader's own it opens More). Fix is the one step the panel takes: the Fix button opens the Fix list in the panel's place, as tall as it needs under the word's line, with "‹ Back" to the low panel and Close. Close keeps the place it has for the word, and "‹ Back" stands where ‹ and Next word are (on a laptop, the ‹ beside Close), so that once Back has gone back, Close is never under the finger (Ane's rule, 18 Dec); pulled down, it goes back to the low panel. On a laptop the word's card shows the same low panel beside the word (Ane, 10 Dec: "same panel everywhere"). On a laptop the Fix step grows the card upwards, so its bottom row stays under the pointer; where there is no room above (a word near the top of the page), it grows downwards by what did not fit, as long as the card stays clear of the word. Showing the list whole comes before keeping the row still (design check, 17 Dec: the list was cut to a strip 70 px tall). A phrase's panel is the same low panel. The tall panel was "cluttered" (Study A, 4 Dec).
- **The level row shows names to new readers and colour-only "Aa" samples to the others** (first-impression interviews, 24 Dec 2026: new readers did not know what three "Aa" buttons were for). A reader with fewer than 50 saved words has "Unknown", "Learning" and "Known" on the buttons, and keeps them however many words they save later: the row never changes under a reader who is using it. A reader with more words keeps "Aa". Names come back after 60 days away. Settings, Reading, Marking words, Level buttons has "With names" and "Without names". Three short names are as large as the row allows. More levels, or longer names, are in the smallest letters, each colour as wide as its button, with a name of two words on two lines (Ane, 28 Dec, picked from 23 designs that 13 simulated readers tried: with five colours they were sure of 7 to 9 buttons in 10, with names of all). The names are laid out unseen first, and where one of them would be cut or take a third line the row shows "Aa" (`LevelNamesFit.tsx`).
- **Without names, the level row is colour-only "Aa" samples,** with no line under it naming the chosen level: the chosen cell shows it (Ane, 10 Dec, the low panel and a word's or phrase's page in Vocabulary alike; only Review, choosing for several words, keeps the name). Holding a sample shows its name. Ane chose this on purpose (6 Dec). Do not add a name under each sample.
- **A reader can arrange the word panel by dragging what is on it** (Ane, 28-29 Dec 2026: "the holding on the panel works well on phone. let's use it"; on for every reader since 1 Jan 2027). While the panel is edited it lies on a darker bar with Undo, Add, "Panel and text size" and Done.
  - While reading, a finger holds for half a second and then drags. While the panel is edited, a third of a second is enough, a button comes along with a finger at once, and a finger that moves up or down over text only scrolls. A mouse drags at once. There is no other way to move things: no arrows, no Move button and no list of checkboxes.
  - While something is dragged, a line shows where it will stand, or a box says "No room". Nothing trades places, and what is shown is what happens. What has to be seen stands above the thumb, which covers what is under it.
  - What a reader puts beside the word, under it or at the right edge of its line stays there, whatever the definition is (Ane, 30 Dec: "the dictionary form should go where the user places it"). Only the definition gives way: it goes below the word when it does not fit beside it. Beside a long word, what has no room goes to the next line on its own side.
  - Text is as large wherever it is put, and More opens after everything that is always shown.
  - The panel goes to a new height in one movement. Only its edge and the thing that was let go move; everything else is in its place at once, so no text lies over another. What falls into place hides what it passes over.
  - What is read fades out where it goes on, above and below. Another word begins at its top, and so does the panel after Done. More is closed again by Done if it was opened only to arrange what is under it.
  - A press on the top of the panel, beside its buttons, opens "More about this word" and closes it again, also when the reader has taken its button away (Ane, 29 Dec: "just by pressing the top bar area"). A finger that pulls, swipes, holds or drags there opens nothing. Beside a button (14 px) a press counts for that button, since a thumb often misses a button of 36 px: of 100 simulated presses for Listen or Close, 63 to 71 landed on it, and 93 to 97 with this. The panel grows upwards, so the word's line goes up with its edge and the levels stay under the finger.
  - The list in Add shows about three rows on a phone, ends at the middle of a row when it goes on, and covers nothing of the panel: a long panel gets lower and scrolls while the list is open.
  - A press on a part opens its settings: its looks as buttons, its text, and whether it is on the panel or only under "More about this word". Every part has the same settings in the same order. Another part opens its own in their place, and a press beside all parts closes them. Remove has a minus sign, as Add has a plus sign.
  - "Panel and text size" shows one panel at a time with an arrow on each side and a dot for each panel. A panel of the reader's own can be saved with a name.
  - On a laptop, Add is open from the start beside the panel, and the panel stays where it was.
- **‹ Close › stays in this order.** Arrows mirror for left-handed readers (a setting).
- **Fix is a button that opens a step. Ignore is one button.** Name is offered in the line only when a word looks like a name. Hidden inside the Forms tab, readers could not find them. Beside the level row, Name sat where the thumb lands and Ane said no (4-6 Dec).
- **A finished verb says what it is made of, as grammar** (Ane, 28 Dec 2026: "they are the same verb stem with different aspects"). In Ukrainian, Russian and Polish, one line under the word, with the look of a Korean verb's endings: "ви- finished (perfective) + пити", or "взяти finished (perfective) form of брати" where the ongoing verb cannot be seen in it. Say forms of one verb, never two verbs or a pair. The ongoing verb wears its level and opens its page. An ongoing verb has no line, and a prefix or -ся whose sense is not known is not explained. The word panel and the word's page in Vocabulary show the same line.
- **A word inside something bigger shows it as one card** (word panel family round, 17 Dec 2026, 17 simulated readers: one card for both 1.71 average, none last; a line and a separate "Show the whole phrase" button last for 8). A fixed expression ("de repente") and a grammar pattern ("acabar de + infinitive") take the same card under the word's line: its words as printed with the tapped word in bold and underlined, its definition, and a › at the end. The card is the button that opens it (W on a keyboard). The line above holds the word and Listen only.
- **Next word shows the word with the text around it** (Ane, 27 Dec 2026: "why is the page not scrolling when i press next word so i can see the word in its context on laptop?"). On a laptop, when a step goes to a word that is off the screen or cut by its edge, the page moves so that the word's line is in the middle, with text before and after it. A word that is wholly in view moves nothing when the step is made with a key. A click on the card's own buttons keeps the card still and brings each word to the line of the last one. `laptopNextWordScrollsToALineTheFootlineCuts` checks it.
- **A phrase the reader has marked opens whole** (Ane, 25-26 Dec 2026; the reader is not offered a phrase again once it is marked). A tap on any of its words opens the phrase's panel, and Next word stops at it once. From the top: the phrase in its level's highlight and in bold, followed by the next word where a dictionary or a grammar pattern gave the phrase (me gusta *leer*); and its definition, first sense only for a pattern. Then the buttons, first "Translate the sentence" where the device already translates: the whole sentence in English opens under the definition, with the small label "Translation". It is hidden until then, also after the reader has picked a level (Ane, 28 Dec 2026), unless the reader has chosen a word panel that always shows it. Words of that sentence are in bold only where the dictionary's definition says the same (`words-in-english.ts`). After that button come "More examples" (two other sentences of the book, one where less than three lines of the book would be left), "Word by word" (each word a button in the place of the phrase's line) and Open in Vocabulary. They open in place and the pressed button stays under the finger. Without a translation on the device, "Translate" stands in place of "Translate the sentence" and "More examples".
- **A marked phrase with no definition shows its words, each with a short definition under it,** in one unbroken highlight, and never a line that says there is none (Ane, 26 Dec 2026, "Definitions under the words"; first of four for 8 simulated readers).
- **In the panel of a word inside a marked phrase, the phrase is one card with its level at the end and a ‹ at the start:** it leads back, where the card of a phrase not yet marked has a › and leads on.
- **The row under the line says what the word's form adds**, in plain words first and the grammar book's name last: Japanese 〜ている "is doing", Korean -었 "past", and for a verb in a language with form tables, "vivía: was doing, used to do (imperfect)" (same round, 2C: first for 12 of 17). The present says nothing a reader must work out and has no row (`src/forms/form-meaning.ts`). A Japanese particle belongs to the word before it, as in Korean: a press on を opens 本, both are marked, and the row says what を adds (Ane, 1 Jan 2027).
- **Dictionary forms go on a row under the low line** ("Looked up as"). At the end of the line they cut the definition to "hi…" (7 Dec).
- **The low panel's buttons row:** Translate the sentence first, then Fix and Open in Vocabulary together at the end, 8 px apart (Ane, 10 Dec: the two small round buttons belong together). Its spacing follows part 4, "Spacing". The row is always the last thing above the levels: an offer, such as to download a language pack or to show hanja, stands above it, and a line that arrives after the panel has opened never moves the level buttons, on a laptop either. On a laptop, a card whose definition or grammar line is still on its way stands up to 40 px lower, so that the line fits above the buttons and the page does not move. When the card needs more room than that, as for the translation of a sentence, the page scrolls up smoothly, as on a phone. The line with a word's parts or endings goes on to a second line when it is too long, and is never cut off.

### Places (Vocabulary, Practice, Sort, Diary, Settings, Help, Contents)
- **On a phone, a place is a full page.**
  - Square corners, no handle.
  - Desk-tone bars top and bottom, a paper body.
  - A Close row at the bottom. Inside a place, the bottom row reads "‹ Vocabulary | Close" (Close and frame Study 2, 6 Dec).
- **The bottom band is one tight block** (shared components, 7 Dec): the tabs or the one main button, then the Close row, 16 px apart, whatever the button above is (Ane, 25 Dec; it was 8 px, or 16 under a button pressed again and again, and in the app anything from 4 to 30). Nothing else sits inside the band, and it never changes height. An empty slot left between the tabs and Close looked "a bit ugly" (Ane, 7 Dec), so the message line sits above the band, not in it (part 9).
- **A place opens at its top,** on its main list. Vocabulary opening mid-list was hit in R18 and R19.
- **One main button per screen.** Undo is small and kept apart from Close. Two equal black buttons side by side caused near misses every time (practice, Sort, chapter end).
- **Close from Settings goes back to where you came from,** in one step (3 Dec).
- **Contents is a plain grouped list:** chapter name left, pages left in grey on the right, the current row filled softly, as a rounded shape set in from the row's edges (`src/styles/row-mark.css`: every row of a list or grouped card is marked that one way, hovered, here or chosen, Ane 15 Dec). Rows keep their chapter number; a read chapter shows a tick in its place. The exact drawing is owned by the shared-components design ("Design shared components as one piece"). No dotted leaders, no dashes, no length bar on other rows. Dotted leaders came last for all 7 readers (open points P3, locked 7 Dec).
- **Small actions in Settings are small soft-fill buttons** (32 px), not underlined text and not full-width rows with chevrons, which readers took for "opens a page" (open points P2, locked 7 Dec). Examples: "Back up your words", "Bring back a backup".
- **Settings › Data is a list of jobs, not of what is stored** (25 Dec, 49 simulated readers in four groups; first for all 9 in the last): Backup, Storage and privacy, Undo or delete. Each row has a picture, a plain name and a line that says what is so now ("Your last backup was on …", "HiLight uses 112 MB"), and opens a page of its own. Downloads are listed once, on the Storage page. What a reader cannot judge (older copies of words, files of earlier versions) is not offered: HiLight deletes it by itself.
- **A reset or a deletion asks on a page of its own:** how many words, what stays, how to undo it, the way out first, the red button last. A red button takes no press in its first 0.4 seconds, and is greyed out until then, so a double press deletes nothing (`useDeliberatePress`). When something is left out of backups, no sentence promises it.
- **Setting words back to Unknown lives in one place:** Settings › Data › Reset or delete. Not in Vocabulary's ⋯ menu, where three readers feared hitting it next to Export (shared components combined check, 7 Dec; the Vocabulary round already sent Forget to Settings on 6 Dec).
- **Back after time away, Practice starts small** (back-after-a-break round, 9 Dec, 102 simulated readers, study 1A: best average rank 1.99, 38 firsts, no reader put it last). When the longest-waiting due word fell due two weeks ago or more, the words to practise today start on 5 ("Start with 5 words"), not the stored size: "Start with 350 words" made a reader close Practice ("Right. Not today.", R22 graham-4). Nothing else is added to the screen; the due line already says "Some have waited since 6 May." A size the reader picks after the words fell due is theirs again (`sizeAfterTimeAway`). Spreading the waiting words over the next days (1D) split readers: weekly readers did not want a plan, and its Undo sat over Start. Page: project folder `back-and-letters/`.
- **In A to Z, the search goes to the word** (same round, letter jump, study 2D: best average rank 1.93, 43 firsts). Typing in the search moves the whole A to Z list to the first word that starts with what was typed, a few rows below the top, as in a dictionary; the word wears the soft fill of a row come back to, and the order row stays in sight so the list reads as whole. The rows before it wait behind "Show earlier words" at the top, so a jump to "z" never draws 19,000 rows. Recent and Most frequent still filter. A letter strip on the screen edge (2A) and a grid of letters (2B) ranked close behind but clashed with Android's Back swipe, needed a layout per script, and could not be used with keys; the search works for every script and every keyboard as it is.
- **The Vocabulary word page opens on Define, its first tab** (Ane, 10 Dec, option A of the round "Show all definitions on the word page"; 12 simulated readers). Define lists every definition of the word, as the word panel's Define tab draws them (one pick-one column, the shown one outlined, no lines between rows), grouped by word type under a small heading ("Adjective", "Preposition"). Where the word is also a form of another dictionary word, that word's definitions are a group of their own, headed by the word in the book's typeface and its type, with one plain line saying what form this is ("bajo is the yo form of bajar, in the present (indicative)"). The word type real text uses most comes first (counted in Universal Dependencies treebanks, `src/dictionary/word-types/`, Spanish so far: bajo opens on "under", a preposition, not "short"), and the same type gives the word's short definition in the Vocabulary list until the reader picks one; other groups keep the dictionary's order. The order depends on the word alone, so choosing a definition never moves a row. A group longer than six shows its first five, and the chosen one, with "Show 17 more" under them (pasar has 22 as a verb). A choice that changes the definition fades a soft fill (`--fill-strong`, over `--dur-notice`) over the line under the word and the tabs that follow it, Forms, Family and History, so the reader sees what it reached; never on opening, and not with reduced motion. The definition chosen there is the word's pick everywhere, as in the word panel (Ane's choice, 10 Dec), and sets the rest of the page: the line under the word ("to come · verb · venir"), which word Forms opens on and which of its tables it shows (a noun definition only the noun's forms, decir "saying": el decir, los decires; a verb definition only the verb's; a preposition or adverb says "As a preposition, bajo doesn't change form."), which word Family starts on, and which history History tells. The note sits at the top of Define ("Add a note", or the note itself), so the page keeps five tabs at 320 px. A link from History or Family opens the linked word's page on the definition the link was drawn with (bajo "under" from debajo), without saving it as the pick. Pages: project folder `all-definitions/`.
- **The word page's Family tab starts from the book** (Ane, 29 Dec 2026, number 17 of the round "word patterns", 15 simulated readers; Ane keeps the circles, and turned the lists down). The words stand in circles around the reader's word, and a pick-one row at the bottom, in thumb reach, says which: "You have read" (on a page already read, or given a level in any book), "Later in this book", "Not in this book". A group with no words is greyed out, and the page opens on the first that has some. In each group the words that name a kind of the shared part come first (市区 before 区别). A pressed word is shown on a card over the parts at the top, with its definition, the last sentence read, its other part and "Open page": nothing below moves, and the answer is never below the screen, as it was. More than six words: five, and "22 more" in the last circle, which stays under the finger. "to" is left out of a verb's definition in a circle, and a long word is divided between two parts. In a window under 780 px high the same circles stand in a flatter ring, so that the lowest are in sight. No key and no panel that explains what the family shares. Page: project folder `word-patterns/`.
- **On a phone held sideways, a place's bottom band becomes a column at the end of the line** (design check, 17 Dec). Practice's and Sort's answers, Close and Back, and a word page's tabs and level row stand in a column about 40% wide on the right, their controls at its foot in thumb reach, so the card or page has the screen's whole height. Under the card they took more than half of 375 px. Sort there is a whole page, not a low sheet. Vocabulary's list already works this way (sizes.css).
- **The level row on the Vocabulary word page stays in the bottom bar.** Readers liked it under the headword (5 to 2, it reads in order), but there it sits in the top third of the screen, out of thumb reach (y 102 against 705 pt). Ane kept the bottom (7 Dec).

### Book pages: title page, chapter end, book end
**Rule** (shared components, 7 Dec):
- **A reader's own book opens on a real title page:** the title centred in Literata, the publisher under it, the ornament drawn as a picture (never the ❦ character, which falls back to a random font), and "Start reading" as the main button at the bottom. The free book opens at its first line: it was opened with "Start with a free book", and a second start button was one press too many (24 Dec 2026).
- **No question comes before the text** (first-impression interviews, 24 Dec 2026: 17 readers on drawings, then 16 who used a draft). Each is asked where the answer is needed, once the reader has seen what it is about: "Do you already know other common words?" with "Check 20 words" once five words are marked Known, whether to show hanja in the word panel at the first three words that have them, and what a tap does in Settings only. The one question left is the download of a Korean, Japanese or Chinese language pack.
- **The chapter end has two steps.**
  - Step 1 is calm: the ornament, "End of ¡Me gusta leer!", one line "3 new words this sitting". A pinned band holds "See what you marked" (one full-width soft button) above the main button "Go on to Contando animales". "Previous chapter" sits apart from them, never as a soft pair with another button.
  - Under the count in step 1 stand the words marked in this reading (6 at most, then "and 4 more"), and under them the small button "Practise 3 words" (27 Dec 2026, design rounds "Make Practice easy to find": of three drawings, five of nine simulated readers put this one first).
  - Step 2 opens in place: this sitting's words as Vocabulary rows (word and definition) with "Undo 3 words", then the offer ("20 words in this chapter are still unknown") with "Mark them Known" and "Check them one by one" stacked, with a clear gap before Go on. The button now reads "Hide what you marked" and has not moved.
  - The first time, step 2 shows without a press; after that it waits behind the button (part 9: the summary is shown in full once).
  - Once step 2 is open there is no Hide: the button that opened it goes, and Go on stays where it was (Ane, 17 Dec: "i dunno if we need the hide option here and its instruction is a bit vague"). The button says what it opens, from what is there: "See your 3 words and mark or check the 14 unknown words", "Show what you marked", "Mark or check the 9 unknown words" or "Show more" (24 Dec 2026: "what's next" hid Mark them Known; 27 Dec 2026: "mark the rest" left nearly every reader asking "as what?").
  - "Marked 20 Known" takes the place of the pressed button, with its own Undo. Only one Undo shows at a time.
  - On laptop the two offers are stacked too, never side by side.
  - Step 2 (guidelines round, GC1): the heading "What you marked" with "Open in History" beside it; the words at other levels as rows (12 at most, then "and 8 more"); the words now Known as one line of plain words, as the page shows them, cut at two lines; "Undo all of these" alone under the list. A request (backup, storage) is one sentence.
- **The book end** (guidelines round, GE1, Ane's A and B, 8 Dec): "The End", the ornament and "End of" the title on the page; under them an end on the desk tone that runs on into the band and the footline. On it, two light cards: the Vocabulary bar ("41% of this book's text you marked Known", Known in ink, a mark at "12% when you began", a key of "Aa" samples) and the book's first lines "When you began" and "Today", three lines each. "See what you marked" and "Choose your next book" sit in a band pinned at the foot of the screen; the end scrolls above it. The days read and "Read its first page again" wait behind See what you marked. No number tiles, no lines.
- **The start page** (guidelines round, GS1, GS2): a new reader's four steps are one small drawn page with numbered markers, drawn at a fixed size (only the captions grow with the text size). The page's one main button ("Start with a free book") sits alone in a band pinned at the foot of the screen; "Continue reading" shares that band with today's words. "Continue reading" opens the book the reader had open last, read in or not, unless they have picked another language under "I am learning" since (`src/app/last-book.ts`). When that book is finished, the button is "Open a book" instead, and the tile of that name is left out from beside the covers (25 Dec 2026). "I am learning" follows the book read last once the reader has read in it. The Backups row says when the last backup was, or that there is none, with "Back up now" beside it while there is none; where the words are and the rest of the explanation are on the Backups page (26 Dec 2026: two paragraphs stood above the button). A warning is given only where the browser really deletes the words, after seven days without a visit (Safari, and every browser on an iPhone or iPad), and it begins with what the reader can do: "Make a backup before you go more than a week without opening HiLight, so that you don't lose your words." It is in red, and comes when 100 words or more are in no backup. Everywhere else the row never says that the browser "may delete" the words: that is very rare, the reader can do nothing about it, and it frightened six of six new readers on their first evening (26 Dec 2026). Once every word is in a backup, the Backups page says to keep a copy of the file somewhere else too. While the shelf is empty the header has "Restore from backup", for a reader whose words are gone. A free book of short stories says how many are read ("4 of 29 stories read"), not a percentage.

**Why:** Readers ranked the two-step chapter end first (1.63, against 5.00 for today's boxed cards). The book end's two sentences put two numbers in a sentence with no picture; the bar gives them one (design guidelines, principles 1 and 3). Today's chapter end mixes an uppercase label, two beige boxes and buttons in three sizes (brand inspector). Two buttons side by side were near misses in every round. Big percentage tiles at the book end were called "a dashboard".

**From:** shared components round, part 5 (7 Dec); brand round INSPECT-3, -4, -28.

### Laptop
- **One column for every place, but for the cards of Practice, which stand in the middle (part 8)** (Frame A, 6 Dec), over the button that opens it: at the right, over ⋯, and for Contents at the left, over the corner with the book's name (Ane, 29 Dec: "contents should open from the side on which that title corner is"), so that a second press on the corner closes it. Contents goes while another place is open and comes back after it. The page slides away from the column once when it needs room. Where no slide can clear the column, as on a tablet, the text rewraps in the room beside it, for every place alike (design check, 17 Dec: on a tablet Vocabulary, Practice, Settings and Contents cut the text mid-word while Sort rewrapped beside it; `page-room.ts`, clearsBySliding). A centred sheet over a dimmed book ranked last. A book page for Settings ranked second.
- **Cards laid over each other, like a deck** (laptop layers, 8 Dec; Ane: overlapping, not side by side). With a book open, the book's name, the footline and the edges round the cards are the desk tone. The page is a paper card rounded at all four corners. A place opens as a card laid over the book's card, 12 px in from the screen's edge and from the book's top and foot, rounded at all four corners, its title row on the desk tone over its paper, with the one shadow. The page still slides aside once, so the card covers the margin, not the text. In Vocabulary a word's card lies over the list card's edge the same way. Each card keeps the place's own width (340 or 480 px). Nothing else lies over the page except the word card, the menu and Text. With no book open, a place lies over the start page as the same card, with the same gap and corners (27 Dec). `src/styles/laptop-layers.css`.
- **How panels move** (the motion rule, 2.13): a place comes in from the edge it stands at while the page slides away from it at the same speed, and goes back out the same way; the menu and Text rise a little from the Menu button; the word card appears at once at the word, so nothing travels under the pointer. With reduced motion nothing slides.

  **Why:** Ane (8 Dec) asked for the phone's card-over-card edges on the laptop too, with some panels from the bottom and some from the sides. Ten simulated laptop readers first ranked side by side first (1.3, 7 of 10 first places), splitting tools from the bottom and places from the side second (2.0), today third, and everything rising from the bottom last (3.7: it covers the page). Review page in the project folder `laptop-layers/`. Ane then asked for the cards to overlap, so the app reads as one deck of cards on phone and laptop alike.
- **The word card opens at the word, above it** (below only near the top of the page). It keeps its height while the word is open. It also keeps its side of the line for as long as the same place in the text is open: when W or a press goes to the whole phrase, on the way back to the word, and when a definition or a translation arrives. The page does not move for W either (Ane, 25 Dec). Readers' eyes should not leave the word (Ane, 3 Dec).
- **A click on a word shows its definition, as a tap does on a phone; a right-click changes its level.** Ane chose this for new readers on 25 Dec: in the first-visit interviews all three laptop readers expected a definition, and two marked words Known without wanting to. Until then a click changed the level, for fast marking (2 Dec). A device that used HiLight before keeps that, and Settings, under Reading, "When you click a word", swaps the two (`src/app/level-ring.ts`).
- **Keys are shown next to the buttons and menu rows they belong to** (shared components, 7 Dec): V Vocabulary, L Practice, S Sort words, A Text (its icon is Aa), E Word panel, T Contents, G Reading log, B Backups, comma Settings, ? Help, H Home, Esc one step back. Every row of the menu has a key (Ane, 25 Dec 2026), and `tests/navigation.test.tsx` checks that the key opens what its row opens.

---

## 4. Surfaces and frames

**Rule:**
- **Two surfaces, and one kind of card** (Ane, 29 Dec, number 18):
  - **Desk tone** for what stays put: a page's title and its foot.
  - **Paper** for what scrolls: one sheet with a round top, between the two.
  - **A soft card** (`--layer-card`) for a short group of rows on the paper. Cards lie straight on the desk tone only on Home and in the menu.
- **The word panel has the same two surfaces:** in light, the word lies on the desk tone and the level buttons on paper; in sepia and dark the other way round (Ane, 29 Dec, number 20; `--panel-head`, `--panel-foot`).
- **In light, what is pressed on the desk tone is paper white** (`on-desk.css`), because a soft fill hardly shows there. In sepia and dark it keeps the soft fill.
- **Lines:**
  - **One thin soft line, 1 px, where one layer lies on another** (`--edge`; Ane, 29 Dec: a darker one was too harsh). Under a title it follows the paper's round top, corner and line drawn as one shape. It tells the title from what scrolls, together with the two tones, so neither is taken away alone (Ane, 29 Dec: "the cognitive division of the page into header and content").
  - Separators only between list rows, inset to the text.
  - No outlines round controls.
- **A long list (Contents)** runs the page's full width, with no card.
- **Shadows:** short and close to the edge, never a long soft fade (Ane, 15 Dec: "more compact and short"). Only where one card lies on another, as real cards would cast it: the word panel or a sheet lying on the page (`--shadow-up`), a laptop card beside the book (`--shadow-panel-*`), and what floats, menus and toasts (`--shadow`). Each begins with the thin soft line. A bar at the foot of a page has that line alone (`--line-up`).
- **Bars are solid,** never see-through glass.
- **Edges are hard: nothing fades and nothing is blurred** (Ane, 15 Dec: "i prefer if the main visual aesthetic was kept crisp"). What scrolls is cut cleanly by the edge of its card, or goes under a solid bar; where a bar needs to show that the page goes on under it, it has a hairline, never a fade. The soft edges of 10 Dec (a 24 px fade wherever text scrolled past a card's edge) and the fade above the bands at the foot were removed for this. On a laptop, Practice hides the book beside it with plain paper while a card asks for the word, not a blur. **One exception: text that scrolls inside a Sort card or inside the word panel the reader has arranged fades out where it goes on** (Ane, 30 Dec, chose the fade from pictures of both; the other was a thin line with only whole rows of text). There a hard edge cut letters in half in the middle of a small card. Everywhere else the rule stands. Pictures: project folder `fade-or-line/`.
  - **One exception: the book's top line** (Ane, 29 Dec: a half-cut line of text looked careless). While the reader scrolls, the line that comes close to the top bar gets paler, and it is gone before its letters are cut. When the page stops, no line is left half pale: it is dark if none of it is cut, and otherwise gone. A word in a line that is gone does not count as on screen, so Next never starts there. Vertical text has whole columns and does not need it. Drawn by `src/reader/pale-lines.ts`.
- **The bottom bar is a darker card lying on the page,** rounded at its top, with the thin soft line; the page goes on under it. Phone and laptop alike (Ane, 15 Dec).
- **Every bar at the foot of a page is that same card.** Vocabulary's search and level row, Settings' and Help's tabs, Close rows, Practice's and Sort's buttons, Home's two buttons and the book end's buttons: a darker card with rounded top corners and the thin soft line, lying on what scrolls, never the page's own colour (Ane, 15 Dec). Drawn in panel-frame.css (a place's foot) and pinned-band.css (a band pinned in a scrolling page). On Home on a laptop, whose page has the same colour as the bar, the line is straight and goes from one side of the window to the other, as the line under the header does (30 Dec 2026).
- **Four browns at night,** and no others: `#221e19`, `#332c25`, `#3d352c` and `#4a4036` (component check, Ane 22 Dec: there were 9, some of them too near each other to tell apart).
- **At night, cards stand clearly apart.** Each layer in dark is a clear step lighter than the one under it (page, desk, panel, paper card, raised card), and the thin soft line round a card is light there, since a dark shadow hardly shows on a dark page. Readers must see what can be pressed and where one place ends (Ane, 15 Dec).
- **Three corners** (component check, Ane 22 Dec: 4 of them for cards alone): 8 px for a field or a button drawn with a mouse (`--radius`), 12 px for a card, a menu and a message (`--radius-lg`), 20 px for a sheet and the page's own card (`--layer-radius`). The track of a joined row is 10 px (`--radius-track`), and a phone's buttons are capsules.
- **One dimming** (26 Dec). A place under a sheet that opens inside it is dimmed by `--dim`, and the whole app under a dialog by `--overlay`; Sort alone is lighter, because the book stays in sight. `tests/sheet-looks.test.ts` fails when a sheet has other corners or a dimming of its own.
- **Corners nest:** an inner corner is the outer corner less the gap.
- **The panel frame:** handle, title, thin soft line, body, last row. It comes in two heights, a sheet or a page.
- **A sheet is low or a page, never in between** (Ane, 15 Dec: "how come it's not either a low card or a full page?"). On a phone a sheet opened while reading (Contents, Sort, Text, the book's title sheet) is as tall as what it holds, up to three quarters of the screen (`--low-sheet-max`); a longer list scrolls inside it, the chapter you are in in its middle. Sort is the exception while its cards are up: its sheet has one height for the cards and for the list at the end, so that nothing moves from card to card (Ane, 29 Dec: "glitchy"), about three quarters of the screen, and more of a small one (600 of 667 px), because a card needs room for its definition. Pulled up from its handle or title, it becomes a page that covers the screen, with square corners, no shadow and no handle; a swipe down from its title brings it back low. Every place that opens as a whole page on a phone (Settings, Help, Reading log, Backups, Practice, Vocabulary) has no handle either; its title row keeps the handle's room, and a swipe down from it still closes the place. A long Contents used to grow to just under the book's name, with a sliver of the page above its handle. Guard: `low-sheets:aLongContentsIsALowSheetOrAPageNeverInBetween`.

**Why:**
- Ane (6 Dec): the mess came from unclear divisions and depth, and fading shadows made it worse.
- The surfaces study with solid raised bars ranked first (1.83 against 3.83).
- Thin edges round every control, and square shading inside curved edges, were "not native, not modern" (iPhone round).

**From:** Vocabulary surfaces (6 Dec); iPhone round, Study 2 mix; close and frame.

**Do not use:**
- Hard black ruled boxes or frames.
- Dotted leaders in menus.
- Boxes that appear where nothing was.
- Empty boxes.

### Spacing

**Rule:** four steps between things, each with one job and named after it. The tokens are in `theme-tokens.css`.

| Step | Token | Used for |
|---|---|---|
| 4 px | `--gap-parts` | parts of one thing: an icon and its label, a line and its second line |
| 8 px | `--gap-rows`, `--gap-buttons` | rows of one group, and buttons side by side or stacked |
| 16 px | `--gap-groups` | between groups, a panel's or a page's edges (left, right, top), and in a list row between the icon or picture that starts it and its words |
| 24 px | `--gap-sections` | between the sections of a long page |

- **Everything begins 16 px inside whatever it lies on** (Ane, 29 Dec, number 9). So titles, headings, cards and wide buttons begin 16 px from the screen's edge, text in a card at 32 px, and text after an icon 40 px further in than the icon.
  A level highlight reaches 2 px past its word on each side (`--mark-room`), so the letters stand at the 16 px and not the edge of the colour.
- **What is drawn in a button stands in its middle** (Ane, 30 Dec): its icon, its name, or the two together. An icon is centred by its lines, not by its square, and a sign typed as a letter ("⋮⋮") sits low in its line, so such a sign is drawn. Only the arrow beside the house at the top of the reading page hangs outside: the house itself stands in the middle.
- **To choose a step, ask what the two things are to each other:** parts of one thing, rows of one group, two groups, or two sections. The answer is the token. If none fits, the layout is unclear, not the table too short.
- **Space between things uses only these steps.** Between groups is twice the space inside a group (design guideline 12), so the eye sees the groups without lines.
- **Close is always a group of its own: 16 px under the thing above it,** whatever that is and wherever Close stands. The step back beside it ("‹ Vocabulary") is 16 px away too. No place sets its own space above Close.
- **A surface edge counts as half the step** (`--gap-to-edge`, 8 px). Where a bar or card starts, 8 px before its edge and 8 px after it make the 16 between groups. So a bar at the foot of a page has 8 px at its top and 8 px at its bottom, and Close alone in its bar stands 8 px under the bar's edge.
- **The numbered steps** (`--space-1` to `--space-8`: 2, 4, 6, 8, 12, 16, 20 and 24 px) are for the inside of one thing, its padding, and never for the space between two things.
- **The bottom of a sheet** is its last row, at the same height on every sheet (part 7, Close), with the home bar's room under it.
- **The low word panel follows it exactly:** 16 px from the top edge to the word, 8 px between the word's line, its buttons, the levels and the ‹ Next word row, 16 px above Close, 16 px at the sides, and 8 px between buttons. Translate the sentence starts the button row, and the two small round buttons, Fix and Open in Vocabulary, stand together at its end.

**Why:** Ane (10 Dec): "there's like 6 different spacings going on on the low panel right now", and "shouldn't there be a set of standards?". The low panel had 4, 6, 8, 10, 12 and 16 px between its parts, and its 44 px word line looked like more air above and below the word than the buttons had.

**And again** (Ane, 25 Dec): "ensure we are consistent and don't have a million different cases and standards", with the space above Close as her example. It was 4, 6, 8, 12, 16, 18, 20 or 30 px, because each place added its own padding to the Close row's. The steps were also named after their size, so a stylesheet could not say which job a space had, and the check let the in-between steps through everywhere.

**Checks:** `tests/spacing-scale.test.ts` fails when a stylesheet gains a margin or a gap that is not one of the four steps, or a padding off the numbered ones (each file keeps the few it has on purpose, and the count may only fall). `e2e/spacing.e2e.mjs` measures the space above every Close and step back. `node e2e/screens.mjs --spacing` lists it for every screen. `e2e/centring.e2e.mjs` measures how far from the middle the icons and names in buttons stand, and `node e2e/screens.mjs --centring` lists those off the middle on every screen; `--edges` lists where everything on a screen begins. `word-panel-check:theLowPanelKeepsOneSpacingRule` measures the low panel on a 390 px and a 320 px phone.

**What is left off the rules, on purpose:** about 40 values, counted per file in the test. They are the insides of small drawings (the start page's picture of a page, the pictures of a screen in Settings, the "Hi" mark), a mark's overlap with its letters, and room kept for a button that lies over a field.

---

## 5. Colour

The values are in `theme-tokens.css`. These are the meanings.

| Meaning | Token | Light / sepia / dark | Used for | Never for |
|---|---|---|---|---|
| Page | `--bg`, `--paper` | warm white (`#fffcf4` cards) / cream / warm near-black (`#2a2520` cards) | the book, scrolling bodies | |
| Desk tone | `--desk` | a step darker than paper: light cream `#f0e7d4`, sepia `#e7dcc1`, dark `#221e19` | bars that stay put, behind grouped cards | the book page |
| Line where one layer lies on another | `--edge` | the text colour mixed into the desk: 18 % / 20 % / 19 % | the round top of a page's paper, the top of a bar at the foot, round a card that floats | separators between rows, outlines round controls |
| Ink | `--text` | near-black / brown-black / warm light grey | text, the main button by day, the chosen cell | |
| Second ink | `--ink2` | strong warm ink (light `#3f382f`, sepia `#463a2d`, dark `#cfc9be`) | second-level text: row values, ›, subtitles, definitions in lists, unchosen tabs, book progress lines | |
| Grey | `--muted` | warm grey-brown (light `#685b45`) | hints only: the search placeholder, help notes, the line under a chosen level | everyday text (it made the app look bland, Ane 7 Dec) |
| Main button | `--primary-fill` | ink by day; muted paper (about `#CFC8B8`) at night | the one main action per screen | more than one button per screen |
| Soft fill | `--fill` | a faint tint of ink | ordinary buttons, the track of a pick-one row | |
| Unknown | `--unknown`, `--unknown-line` | lilac | the line under a word, its count (the number in `--unknown`) | controls |
| Learning | `--learning-bg`, `--learning` | yellow / amber | the tint on a word, its count, the "Hi" mark; in Practice, a missed answer (the outline on "Did not know" when Previous goes back to it) | chosen states, buttons, decoration |
| Known | `--known` | green | its count; in Practice, the right answer (its fill, the right dot) | buttons, storage |
| Danger | `--danger` | red | text of a delete action, after a question; the warning that words can be lost for good (Ane, 15 Dec) | fills, errors |
| Accent | `--accent` | ink blue | the keyboard focus ring only (open points P5, locked 7 Dec) | links, progress, pins, icons |

**Why:**
- Colour carries meaning, so a colour used for two things loses both.
- Blue as links and progress, green as "correct", and teal or violet in storage were all counted as off-palette in the brand round.
- Yellow beyond Learning was "overdone".

**Warm, not grey (Ane, 7 Dec 13:15-13:31 UTC):** there was "too much grey (the faded ink) tone", which made the app "bland and uninviting". The fix has three parts, and the readers ranked the three together first (1.4 against 4.8 for the grey look; 5 of 8 first):
- **Warm neutrals.** Desk, cards, soft fills and hairlines carry a warm tint instead of grey. Fills, separators and shadows use the desk's own hue (light: `rgba(110,85,30,…)`; dark: `rgba(255,226,186,…)`).
- **Ink first.** Second-level text is the strong `--ink2`, not grey. Section headings are 15 px 600 ink. Grey is kept for hints.
- **Colour where it means something.** Counts of words wear their level's colour on the number only ("**3** new words", "**20** words … still unknown", "Marked **20** Known"). The "Hi" mark is a drawn highlighter stroke with the round ends of a highlight in a book (Ane, 29 Dec, number 5), in the brand yellow `--hi`, the only brand-yellow accent, with the floor of the house, which is that stroke. Controls never take a level colour.
- **Light stays light, and apart from sepia.** Light is a light cream (desk `#f0e7d4`, lightness about 89 %); sepia is darker and tanner (desk `#e7dcc1`, about 83 %). A warmer light that drifted to sepia's beige was turned down, and so was a lighter light that went grey. Ane picked cream over apricot and rose linen.
- **Keep it calm.** Per-level coloured counts appear only on Today and the chapter end; elsewhere one count in ink. Counts are 600 on the number only, never whole lines.

**Night main button (locked 7 Dec, open points P7):** muted paper, about `#CFC8B8`, with ink text (10.1:1). It replaces light paper, which glared, and a warm grey, which read as greyed out.

Before that, light paper at night had been locked in round B (6 Dec). Readers said it glared in four rounds.

Text on any background keeps 4.5:1; `tests/tokens.test.ts` checks every pair. Level colours must stay readable on a chosen (ink) cell.

---

## 6. Type

**Rule:**
- **Two faces:**
  - **Literata** for the language being learned (the book, headwords, sentences from the book) and for page titles.
  - **The device's own face** for everything you press or that the app says.
- **Phone sizes, five only:**

  | Size | Use |
  |---|---|
  | 28 | title, headword |
  | 20 | list words, a sentence |
  | 17 | body, buttons |
  | 15 | tabs, segmented rows, section headings |
  | 13 | grey second lines: one short line only (2.12) |

- **Laptop sizes, five only:** 12, 14, 16, 18, 24.
- **No other sizes.**
- **Weights:** 400 and 600. Filled buttons are 600.
- **Book face per script:** see `design.md`. The book's face follows the text, wherever it is: a title, chapter name or word in the book's language on any screen (a cover, Vocabulary, Sort, a message) is drawn in its script's book face, never in a face of the device's. `--font-book` does this by itself: an element with `lang` sets it to its script's list (`book-lang-faces.css`), and without one it tries Literata, then each script's book face (font check, 10 Dec).
- **Book words inside a line of English:** a word of the book's language inside the app's own text (a compound's parts, "voks wax + barn child"; the part or expression a definition belongs to, "krig: war"; the word a form is of, "the yo form of bajar"; "Now looked up as casa") is drawn in the book's face, and the English around it in the interface's face, so the reader can tell the two languages apart. One rule does it: anything marked `.book-lang` takes the book's face (`reader-area.css`), and `BookPieces` (`src/app/components/BookPieces.tsx`, logic in `src/app/book-pieces.ts`) marks the book's words in such a line. Use it for any new line that names a book word (Ane, 11 Dec, on "Voksbarna").

**Why:**
- 16 sizes were in use (brand round inspector), and readers felt the clash on the word page (iPhone round).
- Literata on everything made controls look like text. The system face on controls is what readers expect of a phone app.

**From:** iPhone round, IN2 and IN3 (6 Dec); consistency build CS15.

- **The word being looked at** is 20 px in a panel and 28 px on a page or a card, and 36 px on a Practice card, where the word is the question (Ane, 29 Dec) (component check, Ane 22 Dec: it had four sizes).
- **32 px** is only for the "Hi" mark on the start page.
- **Book faces for other scripts (9 Dec):** Korean, Japanese, Chinese, Arabic, Hindi and Thai each have a book face that comes with the app, so every device shows the book look (see `design.md`). Readers chose them blind from 4 or 5 per script.

---

## 7. Controls

### Buttons
| Kind | Look | Use |
|---|---|---|
| Main | Ink fill (muted paper at night), 600 weight, capsule on phone | the one action that moves the reader on; one per screen |
| Ordinary | Soft fill, no outline, capsule on phone | any other action |
| Small side action | Soft fill, 36 px high on touch, 32 px with a mouse | Undo, and actions inside a row or beside a heading |
| Answer | Ordinary, 50 px high | the answers of Practice, pressed again and again (Sort is answered on the row of levels, 44 px) |
| Round | Soft circle with a line icon, 44 px in a bottom bar, small-action height in a panel or on a card | Listen, Previous, ⋯ |
| Going back | Ordinary, a drawn arrow and the name of the place: "‹ Settings", "‹ Vocabulary" | one step back |
| Close a message (×) | A soft circle, 28 px drawn, 44 px to press | messages; inside a row or a field the × has no circle |
| Delete | Ordinary, with red text; asks first | removing something for good |

- **Size:**
  - Height 44 px on touch, 40 px with a mouse (`--control-h`); small `--control-h-small`; answers `--answer-h`. No other height.
  - Text 17 px on touch, 16 px with a mouse, 600 weight; a small one 15 px and 14 px. Corners are `--button-corners`: a capsule on a phone, 8 px with a mouse.
  - A choice drawn as a pill stands only inside a sentence ("I am learning Spanish"). Elsewhere a button that opens a list is an ordinary button.
  - At least 8 px between separate buttons.
  - Targets of 44 px or more.
- **Row ends:** a row that opens something ends in a plain chevron.
- **Text fields:** on a touch screen the letters in every field are at least 16 px. Safari on an iPhone enlarges the whole page when a field with smaller letters is tapped, and leaves it enlarged. One rule sets the size everywhere (`text-fields.css`); a field that needs another size sets `--field-text`.
  - Every field has one look, set in the same file: a soft fill with no line round it, 8 px corners, 12 px beside the text, and as high as the buttons (44 px for a finger, 40 px with a mouse). While it is typed in, it has the app's one focus ring. A place sets only how wide its field is.
  - Every field says what is typed in it (`typing-help.ts`): a word of the language being learned, the reader's own words, or a web address. The phone's keyboard never corrects a word being learned.
  - There is one search field (`SearchField.tsx`), with a × that clears it.

**Why:**
- Five button heights and several button families made screens look like different apps.
- Ane turned down a blue main button and three main buttons in one bar.

**From:** button round B (6 Dec); iPhone round IN5; PR 271. The heights and corners were made one set after the component check (Ane, 22 Dec): there were 6 looks of the main button and 15 of the ordinary one.

### Pick one: the joined row
**Rule:**
- A joined row of cells with no gaps means "pick one option". The choice is applied in the background and never takes you out of the menu.
- Use it for every pick-one choice: levels, colours, line spacing, 6 / 12 / 20, filters. Use it for nothing else, and **not for tabs** that switch between parts of a place (they have their own look, below).
- A choice that changes in place sits on its card as a joined row of fixed height, so nothing below it moves. A choice of several things at once (practice steps) is a list of rows with a tick, never iPhone switches (the raised thumb was "too iPhone gimmicky").
- Cells show their choice where a picture can (part 2.11): theme swatches, line pictures, "Aa" level samples.
- A cell holds one thing: a picture or one short word. Never a name, a dot and a number squeezed into one small cell. Ane found the Vocabulary level filter built that way cramped and "not in line with the rest of the app" (7 Dec). The filter is "All" plus the same "Aa" samples as the level row, and the count lives in the search field ("Search 1,335 words"). Holding a sample shows its name, as in the level row.
- **Every cell sits inside the track, and its corners nest.** The track has `--radius-track` and an inset of `--track-inset`; each cell sits that inset inside it with the track's corner less the inset, so the chosen outline and any fill follow the rounded corners. A component may change a cell's padding, height or layout, never its inset or its corners: Practice's list of sources took both away, and its chosen row showed a square frame clipped by the round card, which Ane called unfinished and a recurring issue (10 Dec). Guard: `e2e/joined-corners.e2e.mjs`.
- **A chosen option is shown as an outline, with no tick and no raised white cell.** The chosen cell has no fill: a 2 px outline in ink drawn inside it (`--chosen-cell`, `--chosen-cell-shadow`), and its label in ink and bold. No ✓ wherever another sign of the choice already shows (an outline, a fill): Ane found the tick beside the outline "a bit redundant" (10 Dec). A ✓ that says something else stays (a right answer, a step passed). Why the outline: in the word panel focus group (9 Dec, 102 simulated readers) the ink fill of 6 Dec ("Ink 3") came last (4.43): it looked like the button to press, was the loudest thing in the word panel, and hid the Unknown sample inside it. A raised white cell is "too iPhone gimmicky" (Ane, 6 Dec). Chosen menu options and pressed toggle buttons, which have no track, keep the ink fill (`--chosen-fill`).
- **The keyboard's focus never looks chosen** (R23 daniel-2). The focus ring is 3 px of `--accent` standing 2 px off the control, with the page showing between (`--focus-width`, `--focus-gap`); the chosen line is 2 px of ink on the cell's own edge. On a cell of a pick-one row the ring stands outside the cell, over the track. Where the ring cannot stand outside (a row as wide as its list, the footline at the screen's foot) it stands the same distance inside the edge (`--focus-inset`). In dark, where blue and ink are both light, an inside ring of the same weight read as a second chosen cell. The arrow keys move along a pick-one row and pick, as in a group of radio buttons (`pick-one-keys.ts`).

**Why:**
- A shape that always means the same thing can be read at a glance.
- The chosen look was tried five ways before this one:
  - pressed shadow: "too severe"
  - tint: too faint
  - outline + tick
  - raised thumb: "too iPhone gimmicky"
  - ink fill (Ane's pick, 6 Dec 19:38 Oslo)

**From:** Ane (3 Dec); iPhone round, Ink 3.

### Greyed out
**Rule:** A greyed-out button keeps its shape and place and drops its fill. A faint solid outline (the control border colour, dimmed with the label) shows where it is, so its label never looks out of line with the buttons beside it (Ane, 10 Dec). Its label is dimmed, but to about 3:1, not further. No dashed edge, and never the live fill at low opacity.

**Why:** Dashed edges read as broken or as a text field (round B, VT14). In the open points test (7 Dec), today's label at 1.8 to 2.4:1 nearly vanished for low-vision readers, and a live fill at 40% was taken for a live button by 5 of 8 readers.

**From:** iPhone round IN7, built in `iphone-controls.css`.

Built in PR 296: `--greyed-opacity` per scheme (dark 0.42, light 0.5, sepia 0.56) in `theme-tokens.css`; `greyed-out.css` is gone. `tests/tokens.test.ts` keeps the label between 2.9 and 3.6:1.

### Close, Back, Undo
- **Close:**
  - One Close row at the bottom of each panel.
  - Inside a place: "‹ Vocabulary" before Close in the same row, as wide as its text, 16 px between them; Close fills the rest (Ane, 29 Dec, number 22). It was a row of its own above Close, which took 60 px from the page. Once Back has gone back, Close lies where Back was, so a second press there within 0.4 s closes nothing (`press-guard.ts`, `e2e/back-close.e2e.mjs`).
  - On a place's own page, one button that was already on the screen stands before Close on a phone: Words | Phrases in Vocabulary, "Choose words" in Practice, "Find a word" in the Reading log, "Back up now" in Backups, Ignore in Sort (Ane, 29 Dec, number 22). It goes there through `FrameSlot`; in the column on a computer, which has no last row, it stands on the page: Ignore ends the row of levels there, 16 px from them, and stands under them on a tablet, for a reader who wants the names of four levels or more, and where Not a word stands beside it.
  - Settings and Help keep "‹ Settings" in a row of its own above Close.
  - Where Back would go to the same place as Close (a word's page opened from the book), Close is there alone.
  - "‹ Practice" stays when a round is over, where it was on the cards. The small ‹ to the card before is not there beside a main button such as "Continue reading" (Ane, 30 Dec: two arrows were confusing, and four ways out too many).
  - × only on things that float.
  - Swiping down closes to the book. Phone back and Esc go one step at a time.
- **Undo:**
  - One look: a 32 px small side action, named with what it undoes: "Undo hermana", "Undo 164 words", "Undo 3 words".
  - It is called "Undo", never "Back".
  - It sits at the thumb end of the message line (part 9), which sits above the bar it belongs to, so Undo never takes the place of another control. With the left-handed setting the line mirrors, and so do ‹ ›.
  - When there is nothing to undo it is gone, not greyed out. Readers pressed a greyed Undo and read it as broken (4 of 8).
  - Never beside Next or Close, and only one Undo on screen at a time.
  - **No Undo after one word's or one phrase's level** (Ane, 9 Dec: "we're putting too much emphasis on the undo button for marking the level of words. like you can just go back to the last word"). Nor any message at all (Ane, 9 Dec: "why do i still get notifs of the mark i put on a word… please take them away"): a level set on one word or one phrase, anywhere (a tap or click in the book, the ring, the word panel's buttons or keys, the phrase panel, a word in a Vocabulary row, the try-it card in Settings), shows nothing on the message line. The word's mark drawing itself, and the level button shown chosen, are the sign; screen readers still hear "casa: Learning" from the page's live region. ‹ goes back to the word, and pressing another level changes it. Undo stays for what one press cannot put right: many words at once (a chapter marked Known, a sitting's words), a word or phrase forgotten or merged, a note removed, a fix to how words are split, a Practice or Sort answer.
  - Pressing it again takes back the step before.

**Why:** Close had 5 looks in 3 places, and Undo had 5 looks. Readers looked top right for Close and found nothing.

**From:** Close and frame Study 2 (6 Dec); messages round; PR 271.

**(gap)** Undo still has several looks in the app (brand round, 7 Dec). The shared components build replaces them.

### Tabs: parts of a place
**Rule** (shared components, 7 Dec):
- Tabs switch between parts of a place (Settings, Help, the word page and the word panel). They are plain words in the bottom band, at the top level only: never tabs inside tabs.
- **Icon above word** (Ane picked 7 Dec 13:27 UTC): each tab is a 24 px line icon from the app's family (24 grid, stroke as in `Icon.tsx`) above a 15 px word. Each tab has an equal share of a 54 px row, as tall as the two, with the bar's 8 px above and below it (part 4, "Spacing").
- **Chosen:** a 56 × 32 soft-fill pill (`--fill-strong`) behind the icon, ink icon, ink word at 600. **Others:** icon and word in second ink (`--ink2`).
- No bar or underline, so a tab cannot read as a link or as the lilac Unknown underline. No ink fill, so a tab never looks like the main button or a chosen joined cell.
- Short tab words so four fit at 15 px on a 375 px phone: In context / Test / Forms / Fix.
- An inner page hides the tabs and shows "‹ Settings" just above Close (Ane, 18 Dec). On laptop, Esc goes back one step.
- Vocabulary's Words / Phrases switch takes the same parts, laid out sideways in its title row: a 22 px icon beside the word, and the soft pill wraps both (36 px drawn, 44 px target). On a phone held upright the search field and ⋯ sit in the bottom band instead, above the level row, and Words | Phrases is a joined row before Close (Ane, 29 Dec, number 22), where the hand holding the phone reaches them; the order row stays at the top of the list and scrolls away with it (ergonomics round 3, 9 Dec: 17 readers ranked this first, avg 2.0, never last; at the top the three were a stretch for one thumb).
- **Vocabulary is for the words, the Reading log for how the reading goes** (Ane, 30 Dec): how often the reader looks words up stands in the Reading log, under Over time. In Vocabulary it pushed the first word two thirds of the way down a phone's screen; now it stands about half-way.
- **Practice starts where the words are** (27 Dec 2026: four of five returning simulated readers had to look for Practice, and looked in Vocabulary first). Over the list in Vocabulary a white button says "Practise 7 words" and shows up to four of them. It starts the first card at once, and Close leads back to Vocabulary. Practice itself keeps its one place in the menu. The number is what the button starts, never how many words wait (one main button per screen, no counts of what is left to do).
- Word panel tabs: Context (Test on a Learning word) / Define / Forms / Fix, above the level row. Vocabulary word page tabs: Define / Context / Forms / Family / History, above the level row.
- Settings tabs: Reading / Practice / Language / Data. Reading opens on four rows that each open a page about one thing (Page and text, Opening a word, Marking words, Levels and how they look), each with a line that says what is there, and then the hand, the sound and the vibration. Whatever happens while reading is under Reading; the Practice tab holds only the choices for practising (25 Dec, simulated readers: with a Study tab 16 of 39 searches first went to a wrong place, with this order none of 32). A setting is also reached from the place where readers look for it: the levels from Vocabulary's ⋯, the backup options from Backups. Help tabs: Reading / Your words / Keys. "Language" (the book's language, Names in this book, Word corrections) replaced a second "Fix" tab (Ane, 7 Dec), so Fix means only fixing a word; it was called "Edits" until R21, when readers looked for their language and could not guess it was under Edits (R21 C, Ane's pick 9 Dec). Its icon is the globe.
- **One name per place:** a place's title is the name of the menu row that opens it (Reading log opens Reading log, Sort words opens Sort words), with the same icon. A button that opens a place for some words says what it does ("Sort these words"). R21 C: "History" opened a sheet titled "Reading log", and readers asked whether it was the same place; since 14 Dec both are "Reading log", the settled common name (the Vocabulary word page keeps its History tab, the word's history).

**Why:** Today's tabs are joined rows, so one Settings screen had three joined rows meaning two different things (INSPECT-8), and 4 of 8 readers mixed Words / Phrases up with the level filter below it. Text tabs ranked first (1.88). Today's filled tabs were turned down by 8 of 8. In the tab riffs (7 Dec) icon + word with a soft pill ranked first (1.38, 5 of 8 first): the icon gives each tab its own centre on crowded rows, and the soft pill matches the soft buttons; plain words with a bar (1.88) looked like text, not like part of an app of soft buttons; ink capsules (4.25) looked like main buttons. Tabs inside tabs cut content off square (INSPECT-7).

**From:** shared components round, part 2 (7 Dec).

### Title row and headings
**Rule:**
- Every place has the same title row (`--title-row-h`, `--title-size` in panel-frame.css): on a phone 70 px high with the title in Literata 28, on a laptop 56 px high with Literata 24, and only the place's own switch (Vocabulary) or ⋯ beside it. On a phone the middle of the title is 28 px from the top on every page, with or without a grey line under it, and the title grows with the reader's letters (Ane, 29 Dec, number 9; it was 20 px, although part 6 said 28).
- An optional grey line under the title names the book or says "For all books". Never a count, never the part's name.
- Every place has the same title row and the same last row, Practice's sheet of definitions and What's new included (`frame-head`, `FrameLastRow`).
- Every sheet closes in the same ways: Close, the phone's Back, Escape, and a swipe down where it has a handle. Each closes the sheet alone, never what is under it. A new sheet gets this from `useSheetCloses` (`use-sheet.ts`), and a menu from `useMenuCloses`; `tests/sheets-close-alike.test.ts` fails when a sheet goes its own way.
- Section headings are 15 px 600 ink, sentence case, on phone and laptop (`--heading`). Only the days of the Reading log are in the book's face. No uppercase letters spaced out: Korean, Chinese and Japanese have no capitals, and readers heard them as a dashboard voice.

**From:** shared components round, part 2 (7 Dec); INSPECT-29; component check (Ane, 22 Dec: 15 px ink everywhere; this part said 13 px grey while part 5 said 15 px ink).

### Rows and grouped sections
**Rule:**
- Short groups of rows sit on rounded paper cards (12 px) on the paper; Vocabulary's words have a card for each day. Contents is one long list straight on the paper, as wide as the page (Ane, 29 Dec).
- A row: label on the left, current value in grey on the right, shown as a picture where one fits (part 2.11). A › appears only when the row opens a page.
- Rows are 50 px (`--row-h`), one line each, everywhere: Settings, Contents, Vocabulary, the word lists of the chapter end and of Practice, and menus. Hairlines between rows begin where the words do: 16 px in, or after the icon. What is said under a row begins there too.
- No dotted leaders, no Literata sentences or pills for interface text, no stats.

**Why:** Inset grouped rows ranked first (1.50, 5 of 8 first places). Readers could not tell ⌄ "changes here" from › "opens a page", so changes in place became joined rows on the card.

**From:** shared components round, part 3 (7 Dec).

### Menus
**Rule:**
- One floating list shape for every menu: 50 px rows (`--row-h`), groups split by an 8 px band, 12 px corners, the one shadow.
- **A menu of places** (the tools menu) grows up from the bottom bar's ⋯, on the bar's own desk tone, and ⋯ turns into Close in the same spot. On a phone it is as wide as the screen, in two columns of white groups, so that all ten places are within the thumb's reach; on a laptop it is one column, its groups parted by a line (Ane, 29 Dec, number 14). Vocabulary and Practice sit nearest the thumb, Help at the far end. Each row is an icon, then the word. It mirrors to the left with the left-handed setting. On laptop each row shows its key.
- **A menu of actions** on one thing (Vocabulary's ⋯: Choose several, Back up now) puts the word first and the icon after. Its ⋯ sits away from Close.
- **Home for a reader with books** (Ane, 29 Dec, numbers 2 and 23) begins with the book being read: a card with its title, how far, and three lines from the page where the reader stopped, with a strip of its cover's colour at the side. Under it are the other books as covers, "Open a book" and "Paste a text" as two tiles of the same size, and a card of rows: Backups (first until there is a backup), Vocabulary and "Choose words to practise". At the foot are two large buttons, Continue reading and today's words. The language is beside Settings at the top. In a low window the card shows two lines, and the covers and buttons are lower. On a laptop the rows stand beside the book. "See all" opens the whole list of books, with how far in each as its chapters, and "Remove from Home" behind ⋯, so that no book is removed by a slip on Home. Backups does not stand between the book and the covers: readers disliked it. No drawn desk objects, and no version number. `Home.tsx`, `HomeBooks.tsx`, `home.css`.

**Why:** The list growing from ⋯ ranked first (1.88). The desk was turned down by 8 of 8 readers. An always-on bar of places on the reading page was turned down by 3.

**From:** shared components round, part 4 (7 Dec); open points P4.

### Icons
**Rule:**
- One icon family: line icons on a 24 px grid, 1.75 stroke with round ends, in the text colour (`Icon.tsx`). Strokes heavy enough for low vision. No emoji. No chevrons on things that cannot be pressed.
- **A picture people already know** (Ane, 27 Dec 2026: each icon should be "as intuitively readable as possible"). Use the sign that other apps use for the same thing: a loudspeaker for Listen, a cogwheel for Settings, a triangle for a warning. Where there is none, it shows what the thing is in HiLight: Ignore is an underlined letter, as a marked word in the book, with a forbidden sign beside it (Ane, 28 Dec 2026). It is still drawn for the app, in the family's lines, and not taken from a stock set.
- **No grey boxes.** The highlighted word as a soft box (7 Dec) is gone: all 6 simulated readers of the old set took those icons for another set, and most were not understood.
- **Letters** have the shape of the A in the Text icon, tall and narrow (Ane, 27 Dec: "i like that text icon font").
- **One thing, one picture:** the Test tab uses the Practice icon, Help's Your words uses the Vocabulary icon, Settings' Data tab uses the Storage icon, and "Back up now" is the same everywhere (`back-up-icon.ts`). A thing and its opposite, or two different places, never share one.
- **Keep the word beside the picture** where readers could not guess it: Sort words, Backups, Word splits, Words and Phrases, Origin, Data. No drawing for these was understood alone. Ignore keeps its word on the ready-made word panels: its icon was understood alone by 3 of 3 simulated readers, but most were a little afraid to press a button without a word. A reader can still choose the icon alone.
- **An anchor for the basic form of a word** (Ane, 28 Dec 2026). It has no book in it, so that it does not look like Vocabulary's notebook. It stands alone, without the word beside it (Ane: "an icon is an icon"). Of 22 drawings simulated readers understood none without its name, the anchor included.
- **Sort** is the tray with a word slip going into it (Ane preferred it, 7 Dec 13:43 UTC, over a card going to two piles).
- **Same size, same weight, same detail** (Ane: "one long and thin one looks weird next to a chunky one … same with little detail next to a lot"): near-square shapes, drawn area about 17.5 × 17.5 (wide at most 19 × 16, tall at most 16 × 18.5), two to four strokes each, no solid blocks. Glyphs (›, ×, ⋯, ✓) are the exception.

**Why:** The tools menu mixed drawn desk objects and line icons; readers noticed, and did not read the drawn objects as a desk. Icons drawn from the app's own highlighted word were not understood without their words (44 simulated readers, 27 Dec). Icons of different footprint and detail look unbalanced side by side in a tab row.

**From:** brand round; open points P4 (locked by Ane 7 Dec); shared components icon pass (7 Dec, drawings in shared-parts/icons/). Icon round (27 Dec): alternatives and what readers said, https://claude.ai/artifact/54YP7TkYsHoShxhMM3UvGK. Gerd (cataracts) found thin icons fuzzy.

Built: the tools use `Icon.tsx` (Reading log is a book with a clock, Backups a file with an arrow, Text a big and a small A); `DeskIcon.tsx` is gone. Sort goes back to the tray with a word slip (shared parts build, SP7). The start page keeps its sample words under steps 2 and 3, because they show what a mark looks like (principle 2.11).

---

## 8. Words on the page and level controls

- **Word marks** take no room and differ in shape, not only colour: a line, a tint, nothing, dots. Details are in `design.md`.
- **A highlight has rounded ends, like a marker's stroke** (Ane's pick, 15 Dec). The tint over a word is a band over its lower 60 % with half-ellipse ends 0.2 em wide (`--mark-cap`), or a third of a very narrow word, not a plain box; in vertical text the ends are at the top and bottom of the column. A highlight over a whole box (the "Aa" samples, words in panels, Practice chips) takes the same ends as its corners (`--mark-ends`). The shape is the same for every level colour. It is drawn as background gradients only, so it costs no scrolling speed and moves no letter.
  **Why:** the flat rectangle read as a plain box. Of 14 shapes drawn from markers, print, stamps and paper, five were drawn on the reading screen; Ane picked rounded ends. Slanted ends looked crooked in vertical Japanese, low bands looked like the Unknown line in dark mode, and an inked lower edge added a second line under the word.
  **From:** highlight shape round, 15 Dec (project folder `highlight-look/`).
- **Any word wearing its level highlight responds to tap and hold the same way everywhere,** including inside panels and form rows. A tap means one thing (Ane's rule, PR 253).
- **Holding a level button shows its name, and the name follows the finger** as it slides along the row, as on an iPhone's keyboard: letting go on a level picks it, letting go off the row picks nothing (Ane, 11 Dec: she could read only the first name she held). Every level row works this way (`level-row-slide.ts`).
- **Selection** (a word in focus, or a phrase being chosen):
  - one soft ink shape hugging the words
  - round-dot handles
  - the start word loses its own ring
  - a guessed name keeps a dashed outline

  **From:** selection Study 3, locked 7 Dec.
- **Practice's dots are plain, and the line says what to do** (Ane, 28 Dec 2026, after 30 simulated readers over three rounds). One dot for each card: a filled dot is a right answer, an empty ring a missed one, the long dot the card shown now, and a grey dot a card to come, also when it is a missed word that comes back. Answered dots are in ink, never in a level's colour (Ane, 10 Dec). At the end of the line stands what to do on this card: "Pick the definition", "Remember the definition", "Pick the word", "Remember the word" ("phrase" for a phrase). Settings names the steps with the same words, in a written list. Until then the dots were circles filled in quarters, with Recognise, Remember, Choose and Produce beside them; 10 of 12 readers put those last. Tried and left out: a small stairs on every card (read as a score or a phone's signal), dots that go up and down (read as a fault), no tick while words are left.
- **A Practice card asks in large letters, just over the answers** (Ane, 29 Dec 2026, number 20 of the drawings). The word, or the definition when the word is asked for, comes first, its sentence under it, and the answers under that, so the eyes go one way. A word is 36 px, and 28 px in a window under 700 px high; a definition is 28 px. The answer has its room from the start, laid out unseen, and what is asked about never moves while the card is answered (`use-still-card.ts`). When there is too little room, a long sentence shows fewer lines, always whole ones, the line with the word first, and it scrolls. Before, the word stood at the top of the card, far from the answers, and on small phones it could be out of sight.
- **On a computer a round of Practice is one card in the middle of the window** (Ane, 29 Dec 2026, number 3; tried in the working app by 6 simulated readers, 2 Jan 2027, and 6 of 6 would keep it). Practice's first screen opens in the column as every place does. When the round starts, its card slides straight across to the middle, and "‹ Practice" slides it back. Round it is only the desk tone: in the narrow column beside an empty white page, 4 of 6 thought that something was broken. The card keeps one height and its foot one place, so Continue reading is where Next was. Close stands beside the card, 16 px from it and level with Next, and not in the bottom bar; in a window less than 800 px wide it stays in the bar. A second click on the answer that was pressed goes on, as Next does. A double click does not, and one click more in the same place within a second does not answer the next card. Only 2 of 6 found the second click, so Next is always there. The way from Start to the first card makes a short round longer for the pointer than in the column; a round of twenty is shorter with the second click. No › on "Did not know" and "Knew it" here: beside the sign of the key ← it pointed the other way. `practice-round.css`, `RoundInMiddle.tsx`.
- **"I don’t know" stands where Next will be** (Ane, 29 Dec 2026), in place of a greyed-out Next with "Pick a definition first" over it. It shows the right answer, and the card counts as missed. A press in the first half second does nothing, because "Show the definition" stood there on the card before.
- **After a wrong answer in Practice** (Ane, 28 Dec 2026, version 24 of 26, tried with 16 simulated readers): a small cross stands at the end of the answer that was pressed, the right answer is filled green, and the line over the answers says which word the pressed answer belongs to: “pocket” is **bolsillo**. Where words are picked it says what the word is: **cama** is “bed”, or **vivía** is a form of **vivir**, “to live”. The line names the first thing the definition lists, and is left out when nothing is known of the word on this device. The room for the cross is kept from the start, so nothing moves. A right answer has only the green fill, with an outline just inside its edge. Until then the pressed answer had a yellow outline, which 10 of 10 readers put last: it was read as the answer chosen, a hint, or nearly right. Tried and left out: "You picked bolsillo (pocket)" (they had pressed "pocket"), a cross and a tick without the line (it does not say which one was pressed), the answer struck through (short words are hard to read), and the cross inside the line (read as a close button).
- **The end of Practice is stairs up to Known**: one step for each right answer it takes, a flag on the top one, and every word on its step, wearing its level. ↑ marks a word that went up; a missed one went down and has ↓ and a slight tilt. A word with no right answer yet stands on the ground in front of the stairs. The words go from their old steps to their new ones when the screen is opened, the missed ones first, and nothing waits for them. The four steps are not named there: 13 of 17 simulated readers could not explain at least one of Recognise, Remember, Choose and Produce on that screen. Do not make it a list (Ane, 27 Dec: "there was a reason we had the more fun one before"). Tried and left out: three circles for the right answers at Produce (6 of 17 thought that three right answers in all make a word Known), ticks on the steps, drawings of the next question, and "+4" for hidden words, which was read as points (27 Dec 2026).
- **A tick means that nothing is left** (27 Dec 2026, 37 simulated readers over five rounds). When no word is left for today, the end of Practice shows today's page of a calendar with a green tick and "Done for today", Home says "Done for today" with a green card on the button for today's words, and Practice opened again that day shows the same page, with everything else there is to practise behind "Choose words to practise" (28 Dec 2026). Under it stand "Tomorrow" and the first words that come then, when some are left: with "Done for today" alone, 11 of 12 simulated readers could not tell whether words were left. While words still wait there is no tick, which readers called false, but what was done: "20 words practised today". The way back to the book is the main button, where Next was, and "Practise 5 more" stands above it, with the first of those words while today is not done. Never say how many are left. Tried and left out: a number on the calendar (read as a date), a moon (read as bedtime), a week of ticks (felt like days missed).
- **Practice's rows show their words, not figures.** The warm-up shows the very words its button takes, and "Words you often miss" shows its words (28 Dec 2026: three empty rings there were not understood). "0%" and "1%" there were taken for the reader's own score (27 Dec 2026).

---

## 9. Messages and tips

- **Where:** in the place they are about.
- **How long:** until the next step. No timers.
- **Errors:** stay until closed. They are in ink, with the "!" circle, never red. Red is kept for the warning that words can be lost for good (no backup, no space left) and for a delete action.
- **A long message** (more than 80 characters) has its button under the words, so that the words keep the whole width.
- **A word without a definition** is said one way everywhere: "No definition was found." (`NO_DEFINITION`).
- **Asks** wait for a chapter end or 30 minutes, and never come in the reader's first minute back.
- **After updates:** what HiLight changed in the reader's words is told on one What's new card, one row each, once; other messages wait until it is closed (2.7).
- **The chapter-end "This sitting" summary** is shown in full once, then as one line.
- **Messages read "Word: State"** with the state capitalised ("Rosa: Ignored").
- **The message line** (shared components, 7 Dec) is the one place a message shows. **It always sits just above the bar, panel or band it belongs to, never inside it:**
  - On the reading page it sits just above the bottom line, over the end of the page text. The bottom line ("2 pages left in this chapter") and its ⋯ never change, hide or move.
  - Over the low word panel it sits just above the panel's top edge. The panel's own rows (word and definition, the button row that ends with the level's name, level row, ‹ Close ›) never change, so the chosen level is always named.
  - In a place it sits just above the bottom band, over the end of the scrolling page, which keeps 44 px free at its end. The band never changes height.
  - **Undo keeps a finger's width (44 px, `--target-min`) clear of a band the reader presses again and again** (Practice's answers, Sort's band). Above such a band the line stands 44 px higher than "just above", and the page keeps that room too. A tap meant for the next answer, a little high, must never take back the last one (`footerPlace` in `Toasts.tsx`). With a stack of bands (answers over a Close row) the line sits above the top one, never between them, so its coming moves no button.
  - When there is no message, nothing is drawn.
  - 44 px high: × at the far end, a small mark for the kind (the level's "Aa" sample for a word, a drag picture for a tip, an ink "!" circle for an error, never red), the words, then Undo or "Try again" at the thumb end. On the phone's word panel a "word: level" message that has an Undo (a phrase taking over a saved one) is instead one wide Undo across the line's middle that names what it takes back, with × at its end: at the thumb end of a line just above the panel, Undo sat where the thumb bends into the palm (ergonomics round 3, 9 Dec, 16 of 17 readers). A level set on one word or phrase has no message at all (part 7).
  - Why above and not inside: inside the bottom line, Undo took the exact spot of ⋯, so reaching for the menu would undo 164 marks; inside the panel it pushed out the level's name (synthesis check, 7 Dec).
  - **Its shape:** rounded like every other surface (`--radius-lg`, 12 px), with the one float shadow (`--shadow-toast`), standing 8 px in from the screen's or panel's sides and 8 px above the bar or panel it belongs to. A square band across the full width looked unfinished, and its corners met the panel's rounded ones (Ane, 11 Dec).
  - It never floats as a card over the page. A floating card covered rows and the last line of the book (4 of 8 readers turned it down).

**From:** messages round A (6 Dec); shared components round, part 1 (7 Dec): the bottom line ranked 2.00 and the named Undo 1.88, against 4.88 for today. The clearance above answer bands: R22 (Hana tapped Knew it twice and undid it, PR 598) and R23 (Sam on a shaking bus, Leif's left thumb, PR 625).

---

## 10. Numbers and progress

See `numbers.md` for every count.

**The test for any progress number.** It:
- shows change in the reader, not activity
- can be checked
- informs and does not push
- compares with the reader's own past
- is honest
- appears at a natural end
- leaves the reader absorbed in the book

**From:** motivation research (7 Dec). Streaks were faked by 8 of 9 readers, and all 8 whose streak broke left.

**Rules:**
- "Then / today" shows only at the book end.
- No streaks or minutes.
- No count of skipped words.
- **The bar of known words has two sizes:** a thin strip beside a number, and 12 px (`--known-bar-h`) where it is the picture itself, with the words not known yet in one pale tint (`--known-bar-rest`).

---

## 11. Laptop

**Rule:**
- The laptop is designed as its own size, not as a stretched phone.
- Pointer travel is short.
- Keys work for every place and are written next to their buttons.
- Wording says "click".
- Panels share one right-hand column.
- **A click on the page closes a place the reader only looks at:** Settings, Help, the Reading log and Backups, and the Text sheet (Ane, 27 Dec, about Settings). In the four places, the click does nothing else: no word changes level and no page turns. Contents and Vocabulary stay open, since they are used together with the page, and so do Practice and Sort, where a stray click would end a round.
- **Hover, with a mouse only** (`src/styles/hover.css`): whatever can be clicked takes a soft ink wash (`--surface-hover-strong`) under the pointer, a word in the book included, so the reader sees which word a click is for. It fades in over `--dur-fast`, the same everywhere, except on a word in the book, which takes it at once: words pass under a resting pointer as the page scrolls, and a fade on each made Chrome's scrolling stutter (14 Dec). Nothing moves, grows or lifts (2.1). Every button, `role="button"`, `summary` and radio or checkbox label gets the wash from one rule in `hover.css`, unless it is chosen (`aria-pressed`, `aria-selected`, `aria-current`) or draws its own hover (the bars at the page's head and foot, tabs, whose pill behind the icon darkens). So a new control needs nothing, as long as its fill is set with `background-color`: the `background` shorthand, or a `background-image` of its own (a divider between joined cells), wipes the wash, as it did on the menu's places and on every joined cell after the first until 8 Dec. A control with its own `transition` lists `--hover-wash` in it. Contents rows take the wash like every other row, not an underline (2.3: no button looks like a link). A row of a list or grouped card (start page, Settings, Help, Contents) takes it as a rounded shape set in 4 px from the row's edges on every side, with corners that follow the card's, and the same shape marks the row you are on or have chosen (`src/styles/row-mark.css`; Ane, 15 Dec: a square wash running into the card's edge looked unintentional). The browser tests cannot see hover (their Chrome reports `hover: none`): `node tools/hover-audit.mjs` hovers every control on the key screens with Playwright and lists those whose look does not change (`--shots <dir>` for before and under-the-pointer pictures side by side).

**Why:** Phone wording and phone layouts on laptop came up in every round since R18. A phone Settings sheet on laptop looked out of place (R16).

**From:** close and frame, Frame A; desktop column (3 Dec); R18-R20; hover (Ane, 7 Dec: the 4 % tint read as no hover at all).

---

## 12. Scripts and right-to-left

- **Book text:** each script gets a book face (see `design.md`).
- **Interface text:** what the app says stays horizontal in vertical books.
- **Vertical books: only the book turns.** Panels, buttons and labels stay horizontal and in their usual places. Direction follows the book: forward is to the left, and the next word is down the column. Nothing covers what the reader reads next (the tapped word, the rest of its column, the columns to its left); when this clashes with "usual places", it wins. On a phone the page keeps a foot margin as tall as the tallest usual low word panel, so the panel opens over empty paper and the page stays still from word to word; whatever is opened while reading rises from that margin. The step buttons read ˄ and ˅ and name the word they go to. Level samples in Japanese and Chinese books are 字, not "Aa". The Unknown line stands left of the column in Japanese (furigana take the right) and right of it in Chinese (a left line marks a name), back on the left where a Chinese word shows its reading.
  **Why:** the first vertical design squeezed the horizontal panel into a 190 px column over the columns still to read; Ane called it "a glitchy adaptation" and all 8 simulated vertical readers agreed. Kindle, Apple Books, BookLive and honto keep every control horizontal.
  **From:** vertical reading round, 8 Dec (project folder `vertical-design/`); Ane's pick 8 Dec 12:31 UTC.
- **Right-to-left books:** the frame follows the book, and the interface's own labels stay as they are. On a computer the places (Vocabulary, Settings, Practice, Sort, Reading log, Help) open as a column on the left, next to Close, and the page slides right to clear them; Contents opens on the right, over the corner with the book's name; their resize edge is on the column's right side (`column-side.css`, set by `data-book-dir` on the root; design check, 17 Dec). The app's English inside them still reads left to right.
- **Examples:** shown in the reader's own language, never in Spanish for everyone. Nearly every R16 and R17 reader hit this.

---

## 13. How to make a design

How to work on a design, from the reader's job to the finished build, is in [`design-sessions.md`](design-sessions.md).

**Overruling a rule here?** Write the new reason under the rule.

---

## 14. Open points

Decided on 7 Dec after the open points test (page "Open points: what readers chose"): greyed-out look, small actions in Settings, Contents, icons and the desk, blue, the night main button, and the word page's level row. They are written into the parts above.

Still to do, each a settled rule that some screens break:

| Gap | What to do |
|---|---|
| Settings | Retire the "Settings book" look: the same grouped sections as Vocabulary. |
| Undo | One look everywhere (part 7): the shared components build. |
| Text sizes outside the tokens | Move all of them onto the tokens. |
| Title page and chapter end | Drawn and chosen (part 3, Book pages); the shared components build makes them. |
