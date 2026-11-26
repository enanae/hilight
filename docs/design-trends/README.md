# Design trends 2026

A survey of interface design practice as of November 2026, sorted into lasting principles (A), recent developments useful for a reading app (B) and fashions to leave alone (C), with twelve independent proposals for the reader. Each proposal is shown as two live mock screens, the current design ("Now", built from the values in `src/styles/`) next to the changed one ("Proposed").

## How to open it

Open `index.html` in a browser, from disk or from any static server. Everything is in the one file; fonts load from Google Fonts, so the type comparisons need a network connection. The switch at the top sets System, Light or Dark; `?theme=dark` or `?theme=light` in the URL does the same. Frames for proposals 3, 5 and 11 are interactive (drag, scroll, button). The page also covers the 2026 colours of the year tested against the app's palettes, candidate text and interface faces, and a list of sources.

## Proposals

| # | Change | Group | Recommendation |
|---|---|---|---|
| 1 | Literata at its optical size (request the opsz axis) | B | Adopt |
| 2 | `text-wrap: balance` on headings, `pretty` on paragraphs | B | Adopt (time the paragraph rule on a long chapter) |
| 3 | Definition sheet whose handle works: two heights, drag to close (or remove the handle) | A | Adopt |
| 4 | Toolbar at the bottom on phones | A, B | Try behind a setting |
| 5 | Toolbar steps aside while scrolling forward | B | Try behind a setting |
| 6 | Native `<dialog>`, dimmed backdrop without blur | B | Adopt |
| 7 | Stronger word marks under `prefers-contrast: more` | A | Adopt |
| 8 | Phone side margins 16 px instead of 24 px | A | Try |
| 9 | Vocabulary list: sticky controls, aligned counts, Forget behind one step | A | Adopt |
| 10 | Plainer start screen: example first, no decorative icon | A, C | Adopt |
| 11 | Chapter change with a view transition | B | Leave |
| 12 | Ink blue instead of violet for the accent and the unknown line | A, C | Optional |
| Type | System UI font for the interface instead of Inter; keep Literata for books | A, C | Adopt |

Two findings outside the proposals: the line under an unknown word measures 2.16:1 against the light page and 2.23:1 against sepia, below WCAG's 3:1 for graphics (proposals 7 and 12 address it); and `docs/design.md` lists a spacing scale (4 to 48 px) that differs from the tokens in `theme-tokens.css` (2 to 24 px).
