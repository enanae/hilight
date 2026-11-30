# Notes on the three popup layouts

Files: `alternatives.html` (the three layouts, eight states each, phone and desktop), `inventory.md` (what the popup holds and where each item goes), `screenshot-a.png`, `screenshot-b.png`, `screenshot-c.png`, `screenshot-levels.png` (headless Chrome, 900 px wide, light theme). `gen.mjs` produces the HTML; it is only a drawing tool, not part of the product.

What was checked in Chrome: for every frame, whether the sheet's body needs to scroll at its default height, whether anything sticks out past the frame's edge, and whether any tappable thing on the phone is shorter than 44 px. Result: no clipping, nothing under 44 px, and no scrolling at the default height in any state except B's deliberately long entry (the bar stays in place there, which is the point of B).

## What all three share

These are the changes in the inventory that do not depend on the choice. Together they take the most effort.

1. **One level control.** `StatusChoice.tsx` becomes a grid with one-pixel hairlines (3 columns, 6-column spans for five levels) instead of `.segmented` wrapping. This removes the grey empty cell at four levels, the clipped fifth level on desktop and the clipped right edge on a phone (the last comes from the scrollbar covering the body's padding; the grid has no overflow of its own). The current level is a darker warm fill with semibold text; the 2 px inset box goes. Each button gets a small digit on desktop. This control is also used by `PhraseSheet.tsx` and by practice, so check both.
2. **Key chips on their controls, key line removed.** `KeyHint` in `DefinitionPopup.tsx` is deleted. N and P go into `WordMoves`, I into `NameButton`, S into the new "Whole sentence" control, A into "All words". Shift+digit and Space appear only in Help's shortcut table (they already do).
3. **"Whole sentence" replaces "Translate sentence".** `SentenceTranslation.tsx` is deleted from the popup. S and the control call the phrase selection with the whole sentence (the audit's four prerequisites apply: no 12-word cap for a whole sentence, text with punctuation, a touch control, a decision on very long phrases). The download question, progress and result live in `PhraseSheet.tsx`. This is the largest single piece and has to be built whichever layout is chosen.
4. **One state line.** New small component `StateLine` (text, optional Undo), used for the chapter edge (`stepText`), "Phrase saved as ... Undo" (`PhraseSheet`), "X is a name, Undo" and correction undos. While a state line carries an Undo, the matching toast is not raised (`announce` in `PhraseSheet.tsx`, `act` in `WordFix.tsx`). Text wraps to two lines and is never clamped.
5. **Fix this word as its own view.** `WordFix.tsx` stops appending to the body. It becomes a view that replaces the body (header: back arrow, "Fix this word", close), at the sheet's large height. Join options become plain rows in `.rows`; labels in sentence case instead of upper case; "Save" and "Split here" use the secondary button.
6. **Two button styles and plain links.** `.btn-secondary` and the level control remain. `.word-fix-toggle`, `.hl-popup-more`, `.hl-popup-retry` (as a boxed button), `.hl-popup-name`, `.hl-popup-all` and `.btn-quiet` usage inside the popup collapse into one `.popup-link` style (text colour, underline in `--border-control`, 44 px target). The accent violet is no longer used for links in the popup, so that violet means "unknown" only, as the report's direction proposes.
7. **"All words" becomes a labelled toggle** with an on/off mark and moves out from between Previous and Next.
8. **"Back to the phrase" moves into the header row** of the word view.
9. **Phone sheet default height is the content's height** up to half the screen, as now; the three layouts differ in how much of that they use (see below).

## A. Compact header, level row, one overflow

**Optimises for** the fewest things on screen for the usual word, with the shape the app already has (header, body, levels, Previous/Next). It is the smallest departure from today.

**What changes in the code.**
- `DefinitionPopup.tsx`: header gets a "more" button (new `OverflowMenu` component, a menu of four rows: Whole sentence, This is a name, Fix this word, All words); `WordMoves` loses "All words"; `KeyHint`, `SentenceTranslation`, the lower `WordFix` buttons and the stand-alone name button are removed from the body. `NameButton` stays in the body only under "No definition found".
- A new menu component (the app already has the toolbar's More menu: `.overflow-item` styles in `style.css` can be reused, so not new CSS).
- `WordFix.tsx` changes as in 5 above; `PhraseSheet.tsx` gets the state line and the "Words (n)" collapse.
- Nothing about sheet height or placement.

**Word-by-word with one thumb on a phone.** Levels are at mid-sheet, Previous and Next just below them: about 150 px from the bottom edge to the top of the level row, which is reachable but is the upper half of a thumb's comfortable range on a large phone. Marking and moving is two taps (or one with "move on after marking"), no scrolling, nothing changes position between words unless the definition's length does. The ⋯ and ✕ are in the top corner, out of the thumb's way, which is right for rarely used controls.

**Risks.**
- The menu hides "This is a name" and "Fix this word" one tap deeper. For novels with many names the name action becomes two taps per name, except under "No definition found" where it stays visible. If name-marking is more frequent than assumed, promote it back as a link.
- On a short definition the sheet is short and the buttons move up and down from word to word. The thumb has to re-find them. (A and C have this; B does not.)
- A menu inside a sheet needs care with the sheet's scroll and drag handling (the handle and header already capture pointer events in `DefinitionPopup.tsx`).

## B. Definition first, fixed action bar

**Optimises for** a stable position for the thumb: the levels and Previous/Next sit in a bar at the bottom edge of the sheet and do not move between words, whatever the definition's length. The definition scrolls above it; a row of plain links under the senses holds the rest.

**What changes in the code.**
- `DefinitionPopup.tsx`: the popup body is split into a scrolling part and a bar. Today `.hl-popup-body` is the only scroller and the controls are inside it; here `WordStatus`, `WordMoves` and the state line move out of `.hl-popup-body` into a sibling `.hl-popup-bar` (flex: none), which is the largest structural change of the three. The sheet-height logic (`sheetStyle`, `placeSheet`, `settle`) already measures content height; it must measure body plus bar.
- The links row is `WordFix`'s closed state plus "Whole sentence" and "All words", written as `.popup-link` buttons; no menu component needed.
- `PhraseSheet.tsx`: same bar for its levels and state line.
- The desktop card gets the bar too, so one component serves both.

**Word-by-word with one thumb on a phone.** Best of the three. The level row and Previous/Next are always at the same screen position, about 100 to 190 px above the bottom edge: the thumb learns it and stays there. Reading the definition and marking do not compete for scroll. A long entry scrolls above the bar without hiding the controls.

**Risks.**
- The bar takes about 100 px (levels + Previous/Next) plus a state line of one or two lines. With six levels the bar is about 145 px. On a small screen (iPhone SE class, 568 px high, default sheet at half the height = 284 px) the bar alone fills half of the sheet and the definition has about 100 px. The sheet can use the large height for long entries, but the first sight of a word with six levels on a small phone is a cramped one. This is the real cost of the layout.
- The links row wraps into two lines at 375 px (the four links are about 420 px wide). It could drop "All words" to the bar or to Settings only to save 44 px.
- Largest rewrite of the placement code (`DefinitionPopup.tsx` sheet height, `onResize` callbacks, `phraseRect` logic); highest risk of layout regressions in vertical and RTL books, which place the card differently.

## C. Two tiers: a strip that expands

**Optimises for** the reader who mostly marks: the sheet at its default height is a strip (word, meaning, levels, ‹ ›), about 225 to 270 px, leaving more of the page visible, and the page being read is the thing that matters in word-by-word mode. A tap on "More" or the handle (the existing handle, which already toggles default and large height) shows the rest.

**What changes in the code.**
- `DefinitionPopup.tsx`: Previous/Next move into the header as icon buttons; the actions list (Whole sentence, This is a name, Fix this word, All words, Last looked up) renders only when the sheet is large (the code already has `sheetHeight === 'large'`) or when the desktop card is expanded (new `expanded` state; `More` toggles it). On a phone "More" and the handle do the same thing.
- A new "More" row component; the actions list reuses `.rows`.
- `WordFix.tsx`, `PhraseSheet.tsx` as in the shared list. `PhraseSheet.tsx` also gets a "More" for its word list.
- Small: the state line sits under the levels in the strip.

**Word-by-word with one thumb on a phone.** The strip is the smallest popup of the three, so on a phone it leaves 60% of the screen for the page, which helps if the word's next occurrence is just above. Marking is the same two taps as A. The Previous/Next arrows are at the top of the sheet, the farthest point from a thumb at the bottom: for a reader who steps without marking (Next, Next, Next) this is the worst of the three. Hypothesis: most readers mark with "move on after marking", which makes Next rare; the owner's own use should decide.

**Risks.**
- Icon-only ‹ › in the header are not self-evident (the others write "Previous" and "Next"). The key chips P and N help on desktop only. A first-time user may take ‹ › for a back button.
- The default view hides "This is a name" and "Fix this word" two taps deep, and hides the state-line's context less well than A: the chapter-edge message appears under the levels, far from the arrows that triggered it.
- Two different sheet heights now hold two different contents; a screen reader and a keyboard user must be able to reach the hidden actions (they are in the DOM only when expanded; keyboard users get them by Tab to "More"). The shortcuts S, I and A must work while collapsed (they do not depend on visibility).
- "Show only the first part" has a content cost: here both senses fit, but a word with a long first sense and four more would have the sheet scroll or show only the first sense. The strip as drawn shows all senses that exist for common words and relies on the sheet's body scrolling beyond its default height; if the writer wants the strip to be strictly short, a rule such as "first two senses, then 'More'" has to be decided (and "never cut mid-sentence" means whole senses only).

## Recommendation

**A, with one borrowed piece from B.** Build A: its cost is the smallest (a menu component built from the app's existing menu styles, no change to how the sheet is measured or placed), it fixes every fault in the report's inventory list that is about clutter, and it keeps Previous and Next where readers already find them. Borrow from B only the idea that the level row and Previous/Next stay in one place: on a phone, give the sheet a minimum height of the control block (levels plus Previous/Next) so that the buttons do not move between a short and a long definition. That costs one CSS rule and removes A's main weakness for word-by-word reading.

B is the better layout for one-thumb word-by-word reading, and if the owner reads mainly in that mode on a phone, B is worth its cost: it needs a restructured body in `DefinitionPopup.tsx` and the sheet-measurement code, and it crowds a small phone at six levels. C is the right choice only if the owner wants more of the page showing than any popup can give; its arrows at the top are the weak point.

The decision depends on one fact only the owner knows: how often the name and Fix actions are used. If most books are novels with many names, A's menu adds a tap to a common action; if not, it is fine.

Open points for the writer, none changed here: "Whole sentence" (new wording requested by the report), "Words (3)" and "Less" (placeholders in the drawings), "All words" with an on/off state word, and "Phrase saved as learning" (existing).

Not drawn: dark and sepia themes (the structure uses only tokens, so they follow), right-to-left and vertical books (the card placement is unchanged), the download question inside the phrase sheet.
