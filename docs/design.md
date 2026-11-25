# Design

What the app should look like and why. The values here are the source for `src/styles/theme-tokens.css`; when the two disagree, the stylesheet is what ships and this file is out of date.

## Direction

A quiet book page with tools that appear when called. The text has one flat background, the same as the app's. Bars use that colour with a thin border. Colour carries meaning only: the accent marks the current item, primary actions and focus; status colours appear on words and in counts. Nothing glows. One shadow, for things that float (popup, menus, toasts).

The strongest mark goes to the smallest group. On a new book most words are unknown, so an unknown word gets the lightest mark and a word being learned the strongest.

## Colour schemes

Dark, light and sepia, and "System", which follows the device between dark and light.

| Token | Dark | Light | Sepia |
|---|---|---|---|
| `--bg` | `#141416` | `#fbfaf7` | `#f4ecd8` |
| `--surface` (bars, panels, dialogs) | `#1a1a1e` | `#ffffff` | `#f9f3e3` |
| `--surface-raised` (popup, inputs) | `#232328` | `#f2f0eb` | `#ebe1c8` |
| `--text` | `#dedad2` | `#1f1d1a` | `#3b3126` |
| `--text-muted` | `#9b978f` | `#6b665e` | `#6e6152` |
| `--border` | `#2f2f35` | `#e3dfd6` | `#dccfb2` |
| `--border-control` | `#706e76` | `#8d877d` | `#8b7c66` |
| `--accent` | `#a58cf0` | `#6849cf` | `#6b48a3` |
| `--accent-fill` (white text on it) | `#6f52d9` | `#5b3fc0` | `#5d3d94` |
| `--unknown` (as text, in counts) | `#a48feb` | `#6d4ad1` | `#6849a5` |
| `--unknown-line` (the line under a word) | `--unknown` at 60 % | `#7c5cd6` at 55 % | `#7d5fb8` at 60 % |
| `--learning-bg` (tint) | `#4a3c1c` | `#fbe3a0` | `#e8cf8a` |
| `--learning` (counts, badges) | `#e0b040` | `#865c00` | `#76510f` |
| `--known` (counts, badges) | `#5cc497` | `#27714e` | `#41643d` |
| `--name` (dotted line) | `#77736c` | `#a8a296` | `#a89a80` |
| `--danger` | `#f07a6e` | `#b8342a` | `#a2362a` |

Text on its background is at least 4.5 to 1 in every scheme, muted text included, measured for every pair that occurs; several colours were darkened from the first proposal to reach it. The line under an unknown word is not text and is kept lighter than the count's colour, since most words on a new page carry it. Learning is amber, not blue: violet and blue look alike to readers with red-green colour blindness, and amber differs from violet in lightness as well as hue.

Shadow: dark `0 8px 24px rgba(0,0,0,.45)`; light and sepia `0 6px 20px rgba(40,30,10,.12)`.

## Word marks

Marks take no room: no padding, no border. They are drawn with a background gradient or `text-decoration`, so marking a word never moves the text or opens a gap before punctuation.

| State | Latin, Cyrillic, Arabic | Chinese, Japanese (horizontal) | Vertical text |
|---|---|---|---|
| Unknown | a 1.5 px solid line under the word, in `--unknown` | the same line, stopping 0.1 em short of each end of the word, so neighbouring words show a break in the line and no space is added | the line beside the column |
| Learning | a tint over the lower 60 % of the word, in `--learning-bg` | the same | the tint over the column's width |
| Known | nothing | nothing | nothing |
| Name | a 1 px dotted line in `--name` | the same, with the breaks | beside the column |
| Grammar word | nothing | nothing | nothing |
| Word whose popup is open | a 2 px outline in `--text`, 2 px away, 4 px corners | the same | the same |
| Word in focus in review | a 2 px outline in `--accent`, 3 px away | the same | the same |

A line, a block, nothing, dots, a box: the states differ in shape, not only in colour. A setting lets the reader hide the mark on unknown words, leaving only learning words marked.

## Type

Interface: Inter, weights 400 and 600.

| Use | Size / weight / line height |
|---|---|
| Counts, hints, key chips | 12 / 400 / 1.4, tabular figures |
| Body, buttons, lists | 14 / 400 or 600 / 1.45 |
| Popup headword, inputs | 16 / 600 / 1.4 |
| Dialog title | 18 / 600 / 1.3 |
| Start screen headline | 24 / 600 / 1.25 |
| Section labels | 12 / 600, upper case, muted |

Book text:

| | |
|---|---|
| Typeface, Latin, Greek, Cyrillic | Literata, then Georgia |
| Japanese | Hiragino Mincho ProN, Yu Mincho, Noto Serif JP |
| Chinese | Songti SC, Noto Serif SC, Source Han Serif SC |
| Korean | Noto Serif KR, AppleMyungjo |
| Arabic | Noto Naskh Arabic, Geeza Pro, at 1.15 times the size |
| Size | 18 px on phones, 19 px from 1024 px wide; the reader's setting scales both |
| Line height | 1.6 Latin; 1.8 Chinese and Japanese; 2.0 vertical text; 1.9 Arabic; a setting scales these |
| Measure | 34 em of the text's own size (about 66 characters); 36 em for Chinese and Japanese |
| Alignment | ragged with hyphenation on phones, justified from 600 px; a setting overrides |
| Vertical text | 32 px margins at the screen's edges |

## Space, corners

Space: 4, 8, 12, 16, 24, 32, 48 px. Corners: 4 px (chips, badges), 8 px (buttons, inputs, menus), 12 px (popup, dialogs, sheets).

## Controls

Four buttons: primary (accent fill, white text), secondary (raised surface, thin border), quiet (no fill or border; toolbar, menus, close, text actions in the popup), danger (secondary with danger-coloured text). One segmented control for filters and review grades. Switch rows in Settings: name left, switch right, state in muted text below. Touch targets 44 px.

Icons are drawn for this app as inline SVG in the text's colour, 20 px, 1.75 px strokes. No emoji as icons.

## Popup

On a phone the definition is a sheet at the bottom of the screen, full width, at most half the screen high, above the bottom bar; the pressed word is scrolled into the upper half. On wider screens it is a card 360 px wide placed below the word, or above when there is no room, 8 px away; it never covers the word or the toolbar.

## Right-to-left books

The frame follows the book: the contents panel, the bottom bar and the slider run right to left for an Arabic or Hebrew book; the interface's own English labels stay as they are.
