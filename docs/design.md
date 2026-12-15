# Design

> **Read [`style-guide.md`](style-guide.md) first.** It holds the rules and their reasons, and wins where the two differ. This file stays as the technical reference for word marks, reader-defined levels, book type per script and the level menu. Its Direction, colour values, Controls (toolbar, buttons, underlined small actions) and Popup sections predate the 6-7 Dec design rounds and are out of date.

What the app should look like and why. The values here are the source for `src/styles/theme-tokens.css`; when the two disagree, the stylesheet is what ships and this file is out of date.

## Direction

A quiet book page with tools that appear when called. The text has one flat background, the same as the app's. Bars use that colour with a thin border. Colour carries meaning only: the accent marks the current item, primary actions and focus; status colours appear on words and in counts. Nothing glows. One shadow, for things that float (popup, menus, toasts).

The strongest mark goes to the smallest group. On a new book most words are unknown, so an unknown word gets the lightest mark and a word being learned the strongest.

## Colour schemes

Dark, light and sepia, and "System", which follows the device between dark and light.

| Token | Dark | Light | Sepia |
|---|---|---|---|
| `--bg` | `#141416` | `#fbfaf7` | `#f4ecd8` |
| `--surface` (panels, dialogs, menus; the bars stay on `--bg`) | `#232327` | `#f3f0e9` | `#f9f3e3` |
| `--surface-raised` (the popup, toasts, the level menu) | `#232328` | `#f2f0eb` | `#ebe1c8` |
| `--control` (fields, secondary buttons: a step lighter than the panel in every scheme) | `#2c2c31` | `#ffffff` | `#fdf9ef` |
| `--selected` (the chosen option; a neutral, never a level's colour) | `#34343a` | `#e8e3d8` | `#e4dbc9` |
| `--text` | `#dedad2` | `#1f1d1a` | `#3b3126` |
| `--text-muted` | `#9b978f` | `#6b665e` | `#6e6152` |
| `--border` | `#2f2f35` | `#e3dfd6` | `#dccfb2` |
| `--border-control` | `#706e76` | `#8d877d` | `#8b7c66` |
| `--accent` | `#a58cf0` | `#6849cf` | `#6b48a3` |
| `--accent-fill` (white text on it) | `#6f52d9` | `#5b3fc0` | `#5d3d94` |
| `--unknown` (as text, in counts) | `#a48feb` | `#6d4ad1` | `#6849a5` |
| `--unknown-line` (the line under a word) | `--unknown` at 60 % | `#7c5cd6` at 45 % | `#7d5fb8` at 60 % |
| `--learning-bg` (tint) | `#584518` | `#fbe3a0` | `#e8cf8a` |
| `--learning` (counts, badges) | `#e0b040` | `#865c00` | `#76510f` |
| `--known` (counts, badges) | `#5cc497` | `#27714e` | `#41643d` |
| `--name` (dotted line) | `#77736c` | `#a8a296` | `#a89a80` |
| `--danger` | `#f07a6e` | `#b8342a` | `#a2362a` |

Text on its background is at least 4.5 to 1 in every scheme, muted text included, measured for every pair that occurs; several colours were darkened from the first proposal to reach it. The line under an unknown word is not text and is kept lighter than the count's colour, since most words on a new page carry it. The dark learning tint is the strongest mark on a dark page and still keeps 6.6 to 1 for the text on it and 4.6 to 1 for the amber count drawn on it. Learning is amber, not blue: violet and blue look alike to readers with red-green colour blindness, and amber differs from violet in lightness as well as hue.

Shadow: dark `0 8px 24px rgba(0,0,0,.45)`; light and sepia `0 6px 20px rgba(40,30,10,.12)`.

## Word marks

Marks take no room: no padding, no border. They are drawn with a background gradient or `text-decoration`, so marking a word never moves the text or opens a gap before punctuation.

| State | Latin, Cyrillic, Arabic | Chinese, Japanese (horizontal) | Vertical text |
|---|---|---|---|
| Unknown | a 1.5 px solid line under the word, in `--unknown-line` (1 px on screens of 1.5 dppx or less, where 1.5 px renders as a soft 2 px); Arabic 0.28 em below the baseline | the same line, stopping 0.1 em short of each end of the word, so neighbouring words show a break in the line and no space is added | a 1 px line beside the column, at 60 % of `--unknown-line`'s strength |
| Learning | a tint over the lower 60 % of the word, in `--learning-bg`, with rounded ends | the same | the tint over the column's width, rounded at the top and bottom |
| Known | nothing | nothing | nothing |
| Name | a 1 px dotted line in `--name` | the same, with the breaks | beside the column |
| Grammar word | nothing | nothing | nothing |
| Word whose popup is open | a 2 px outline in `--text`, 2 px away, 4 px corners | the same, 1 px away, clear of the next character | the same |
| Word in focus in review | a 2 px outline in `--accent`, 3 px away | the same | the same |

A line, a block, nothing, dots, a box: the states differ in shape, not only in colour. A setting lets the reader hide the mark on unknown words, leaving only learning words marked.

The quiet marks stay under WCAG's 3 to 1 for graphics on purpose: the unknown line measures 1.9 (light), 2.2 (sepia) and 3.2 (dark) to 1 against the page, the learning tint 1.2, 1.3 and 2.0 to 1. When the device asks for more contrast (`prefers-contrast: more`) the unknown line is drawn 2 px in `--unknown` (5.7, 5.8 and 6.8 to 1); the learning tint gets a 1.5 px line of `--learning` along its lower edge (5.7, 6.0 and 9.2 to 1 against the page, 4.6 to 1 against the tint); a name's dots take the usual muted colour (5.0, 4.6 and 5.4 to 1); muted text moves halfway toward `--text` and control borders 40 % of the way. In forced colours (Windows high contrast), where tints and gradients are dropped, every mark is a text decoration in a system colour: unknown a solid line in `CanvasText`, learning a double line in `Highlight`, a name dots in `CanvasText`; the pressed word's outline is `CanvasText`, the review focus `Highlight`.

### Reader-defined levels

The reader can change the levels (Settings → Word levels): unknown and known stay first and last, and up to four levels go between them, each with a name, a style and a colour. The default is the table above, with "Learning" as the one level between. Three styles: a line under the word, a tint over its lower 60 %, or coloured text (colour only, the weight is unchanged, so a word keeps its width); known may also have no mark, as it does by default. Every style is drawn by the same per-script rules as above (the line a background inset 0.1 em in Chinese and Japanese, beside the column in vertical text, and so on), reading custom properties that a generated rule per level sets (`src/levels/marks.ts`). Eight curated colours (violet, blue, teal, green, amber, orange, red, grey) are defined per scheme in `theme-tokens.css` as a line, a tint and a text colour (`--mark-<name>-line`, `-tint`, `-text`); violet is the unknown colour, amber the learning tint, green the known colour. Each text colour keeps 4.5 to 1 on its page and on its own tint, and each tint is as far from the page as the learning tint (1.2 light, 1.2 to 1.3 sepia, 1.5 to 2.0 dark). A custom colour (the browser's colour picker) is one hex in every scheme, its tint mixed 30 % with the page; Settings warns when it is used as text below 4.5 to 1 against the page in use. With more contrast every line takes its colour's text colour at 2 px and every tint gets the 1.5 px edge line. In forced colours each level gets a line by its place in the order: solid (CanvasText), double (Highlight, 2 px), dashed, wavy, dotted, so that levels stay apart when colours are replaced. What stays fixed: names keep their dots, grammar words have no mark, the pressed word and the review focus keep their outlines, and marks still take no room.

## Type

Interface: the device's own interface face (`system-ui`, then -apple-system, Segoe UI, Roboto, Helvetica Neue, Noto Sans), weights 400 and 600: San Francisco on Apple devices, Segoe UI on Windows, Roboto on Android. Nothing is downloaded for it, and it looks the same offline. Titles and headlines are balanced over their lines (`text-wrap: balance`).

| Use | Size / weight / line height |
|---|---|
| Counts, hints, key chips | 12 / 400 / 1.4, tabular figures |
| Body, buttons, lists | 14 / 400 or 600 / 1.45 |
| Inputs, section headings (Settings, Help, the start screen) | 16 / 400 or 600 / 1.4 |
| A word or phrase from the book (the popup's headword, a practice card, the word list) | the book's face for its language: popup 20 / 600, practice 24 / 600, list 16 / 400, each wearing its level's mark |
| Panel and dialog title | 18 / 600 / 1.3 |
| Start screen headline | 24 / 600 / 1.25 |

Book text:

| | |
|---|---|
| Typeface, Latin, Greek, Cyrillic | Literata, then Georgia. Literata comes with the app (the `@fontsource-variable/literata` package, stored for offline use) with its optical-size axis (opsz 7 to 72) and weights 200 to 900; the browser picks the optical size from the font size (`font-optical-sizing: auto`), so 18 px text gets the cut drawn for 18 px, a little lighter and finer than the 12-point text cut |
| Japanese | Zen Old Mincho (comes with the app), then Hiragino Mincho ProN, Yu Mincho |
| Chinese | Noto Serif SC, or Noto Serif TC for a reader of Taiwan Mandarin (both come with the app), then Songti |
| Korean | Noto Serif KR (comes with the app), then AppleMyungjo |
| Arabic | Scheherazade New (comes with the app), then Noto Naskh Arabic, at 1.2 times the size |
| Hindi (Devanagari) | Eczar (comes with the app), after Literata, so Latin letters and quote marks stay in Literata |
| Thai | Noto Sans Thai Looped (comes with the app; looped letters, which Thai readers and learners tell apart more easily), after Literata |
| How the script faces load | Only for a book in that script: the face's rules are fetched when such a book opens (never on a first visit), and its font files only for the characters on the page (Chinese, Japanese and Korean come in about a hundred slices). The files are kept for offline use once fetched. Latin letters in these books stay in Literata. Chosen in the font study of 9 Dec: 61 faces narrowed to 4 or 5 per script, ranked blind by 17 simulated readers (`tools/book-fonts.mjs` writes the rules) |
| Outside the book | Any text in the book's language (a cover, a chapter name in Vocabulary, a word in Sort or a message) takes the same face: `--font-book` follows the element's `lang` (`src/styles/book-lang-faces.css`); text with no `lang` tries Literata, then each script's face. `node e2e/screens.mjs --faces` writes `faces.json`, the face Chrome drew each piece of text in, and `e2e/book-faces.e2e.mjs` guards it |
| Underline under scripts with marks below the letters | Arabic, Hindi and Thai: the Unknown line runs unbroken, lower down (0.36, 0.38 and 0.44 em), clear of the dots, vowel signs and tails below the letters |
| Size | 18 px on phones, 21 px from 1024 px wide; the reader's setting (12 to 32) scales both |
| Line height | 1.6 Latin; 1.8 Chinese and Japanese; 2.0 vertical text; 1.9 Arabic; a setting scales these |
| Measure | 34 em of the reader's base size (about 66 characters), for every script: Arabic's larger text does not widen the column; 36 em for Chinese and Japanese. On a phone (up to 600 px) the column fills the screen less 16 px at each side, the same as the bars' ends: 343 px on a 375 px screen, about 39 characters a line at 18 px (24 px margins gave about 35 to 37). Wider screens keep 24 px before the centring margins |
| Alignment | ragged without automatic hyphenation under 600 px (a word stays whole, its mark and target in one piece); justified from 600 px, hyphenating only words of 10 letters or more, at least 4 letters each side of the break; a setting overrides the alignment |
| Line breaking | Japanese strict (no line starts with ー, a small kana or closing punctuation); Chinese normal, so a closing quote is not pushed to the next line, with closing punctuation allowed to hang at the line's end |
| Wrapping | headings balanced over their lines (`text-wrap: balance`); paragraphs avoid a lone short word on the last line (`text-wrap: pretty`, in Chrome and Safari), which adds about 5 to 8 ms of layout to a 30,000-word section on a phone-speed CPU |
| Blank paragraphs | a paragraph that holds only line breaks is not shown; a scene break with a mark in it ("＊") is |
| Vertical text | 32 px margins at the screen's edges |
| Chapter banners ("Previous chapter", "Next chapter") | interface face, 12 / 600, muted; about 48 px between the banner and the chapter's heading |

## Space, corners

Space: 4, 8, 12, 16, 24, 32, 48 px. Corners: 4 px (chips, badges), 8 px (buttons, inputs, menus), 12 px (popup, dialogs, sheets).

## Controls

Four buttons: primary (accent fill, white text), secondary (raised surface, thin border), quiet (no fill or border; toolbar, menus, close, text actions in the popup), danger (secondary with danger-coloured text). On a raised surface (the popup, a toast) a secondary button keeps `--surface-raised`, lightened or darkened by the hover-tint token, with a `--border-control` border. Hover fills appear only where the pointer can hover, so a tapped button does not keep one. One segmented control for filters and review grades; in review the focused word's current grade is boxed (an inset 2 px `--border-control` line), not filled. With more than three levels the status control wraps into rows of three on a phone, and the vocabulary panel's status filters become chips that wrap. Colour choices are round swatches (radio buttons) beside an "Other colour…" button that opens the browser's picker. Switch rows in Settings: name left, switch right, state in muted text below; a set of choices always goes full width under its name. Every button, field, select and choice row is one height (`--control-h`): 40 px with a mouse, 44 px on a touch screen or under 600 px; only the bottom bar's counts are lower, with a larger hidden target. A small action that is not a button ("Add a note", "Save as a file", "Move up") is 14 px text in the text colour, underlined in `--border-control` (`.popup-link`); a link to another page inside a sentence is the accent, at the sentence's size. On a phone the toolbar's five buttons share its width equally.

Type sizes: 12, 14, 16, 18 and the start screen's 24 px. Two exceptions, each in one place: 11 px for the toolbar's labels and the version number, 13 px for the level menu's cells with five or six levels.

Icons are drawn for this app as inline SVG in the text's colour, 20 px, 1.75 px strokes. No emoji as icons.

The reader's toolbar holds Contents, the book's title (left out on a phone), Text, Review, Vocab and More. Text shows "Aa" in the book's typeface in an icon's place; it opens a small card under the button (on a phone, a sheet at the bottom of the screen) with the text size, colour scheme and line spacing, with no backdrop, so the page shows each change. More holds Help, Reference, Focus, Underline unknown words, Settings, Open book and Close book. Mark known is not in the toolbar: it is the K key and the button at the foot of the vocabulary panel.

The bottom bar's counts, its saved count and its position ("chapter · 12%") are buttons drawn as the text they were: no fill, no border, the usual focus ring. A count opens the vocabulary panel at that level, the saved count opens it at All, the position opens Contents. On a touch screen each answers over 44 px: an invisible area from the bar's lower edge up into the page, so the bar keeps its height. In review the bar's first row also has "All words" (the A key) before the exit cross, boxed while on.

The reader's toolbar is at the top. A setting ("Toolbar at the bottom", off by default) moves it, on screens under 600 px, to the bottom under the counts row, with no line between the two, so they read as one bar within reach of the thumb; the text keeps its height, the More menu opens upward, and the definition sheet sits above both.

Breakpoints. The layout has two designed sizes, a phone (up to 600 px wide) and a desktop (1024 px and wider); the sizes between them (a tablet, a phone on its side, a narrow window) use the desktop's layout with these changes (`src/styles/sizes.css`, checked at 667 × 375, 768 × 1024, 900 × 700 and 1024 × 768 with `npm run screens -- --sizes phone-landscape,tablet,desktop-narrow,desktop-1024`):

| Width or height | What changes |
|---|---|
| up to 600 px | The phone layout: the definition is a sheet, Settings and Help fill the screen, the toolbar's title and the reference pane are left out, review's grades and moves are rows under the counts |
| 601 to 719 px | The bottom bar's key hints (Tab review, R reference, ? help) are left out; they no longer fit beside the counts and the position |
| 601 to 999 px, with more than three levels | The same, up to 999 px, since the counts are wider |
| 601 to 1099 px | In review the grades and the three moves take a row under the counts (side by side if they fit), the key hints beside them are left out |
| 1100 to 1399 px, with five or six levels | The same, because those grades are about 500 px wide |
| up to 1023 px, reference pane open | The book's column is under 520 px: its text is ragged, as on a phone, since justified text in a column that narrow spreads into gaps |
| height 500 px or less (a phone on its side) | The start screen's column starts under the header; in the vocabulary panel the search and filters scroll with the list |
| height 320 px or less (the keyboard open on a phone on its side) | The vocabulary panel's footer (Practice, Mark unknown words) is left out until the keyboard closes |

The definition is a sheet when the window is under 600 px wide and a card from 600 px, whatever the height. In landscape a full-width sheet would cover half of a 375 px screen and its large height 90 %; a card 360 px wide at most 60 % of the height, beside the word, leaves the text readable. A test (`layout.e2e.mjs`) checks that the card leaves at least a third of the page at 667 × 375 and 768 × 1024.

## Popup

On a phone the definition is a sheet at the bottom of the screen, the screen's full width with 12 px top corners, at most half the screen high, above the bottom bar, with 16 px under its last line plus the device's safe area; the pressed word is scrolled into the upper half. On wider screens it is a card 360 px wide, 8 px from the pressed word's outline: below the word when the room there takes the card at its largest or is more than the room above, else above. The side is chosen from the room alone, not from the content, so the card does not jump when the definition arrives; it never covers the word or the toolbar.

## Level menu

Holding a word on a touch screen and sliding up opens the reader's levels as a strip above the word, like the phone's own edit menu: one bar of cells side by side, Unknown on the left, with a small point toward the word. The thumb, below the word, hides none of it, and the word stays in view. The cells lie as the level row in the word's sheet lays its options: three in a row, four as two by two, five as three and two, six as two rows of three, so that no cell is empty. The bar is three cells wide (288 px, less on a narrow screen) for three to six levels, each row's cells sharing it equally; cells are 44 px high, names up to two lines, 14 px (13 px with five or six levels). It is a floating panel like the popup: `--surface`, one `--border` hairline round it and between the cells (the grid's gap, as in the level row), 8 px corners, and the shadow. The cell under the finger is filled with the main button's ink (`--primary-fill`, its name in `--on-primary`, without its mark); the word's current level has the level row's pressed shade (`--selected`, name in 600). Each other name wears the mark its words wear in the book. On the first lines of the page, where there is no room above, the strip goes below the word. In vertical text it stands to the right of the word as one column (left of it when there is no room). Lifting in the strip, in the gap between it and the word, or up to 24 px past its far edge chooses the cell there; lifting on the word, along its line or beside the strip chooses nothing.

## Right-to-left books

The frame follows the book: the contents panel, the bottom bar and the slider run right to left for an Arabic or Hebrew book; the interface's own English labels stay as they are.
