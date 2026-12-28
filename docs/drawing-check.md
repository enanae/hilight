# Checking a drawing against the app

A drawing (a mockup, a studies page or a working prototype) is made outside the app, where the app's own tests do not look at it. This check does. It fails when a drawing uses a size or an icon that the app does not have.

**Why:** Ane, 28 Dec 2026: "why are we not keeping to the style guides when we design??" The drawing of the word panel had been corrected a pixel or two at a time over many rounds, and had come to use 15 letter sizes where the app has 5.

**Rule:** every drawing uses the app's own sizes, icons and parts, and passes this check before Ane or a reader sees it, simulated readers included.

## Running it

```
node tools/drawing-check.mjs drawing.html
```

| Option | What it does |
|---|---|
| `--screen=laptop` | compares with the laptop's sizes. Without it, the phone's |
| `--inside=.phone` | looks only inside these elements, on a page with text around the drawings |
| `--skip=".text,.sample"` | leaves these out: the book's own text, whose size the reader chooses |
| `--press=".more,.done"` | presses these in turn, and measures again after each |
| `--times=1.3` | the drawing shows letters that the reader has made this much larger |

A script that takes a drawing through many states can call `faultsOn(page, options)` from the same file, with a page that is open in Playwright.

## What it measures

It reads the sizes from `src/styles/theme-tokens.css` and the icons from `src/app/components/Icon.tsx`, so it follows the app when they change. Then it measures what the browser shows:
- the size of the letters, and their weight: 400 and 600, as the style guide says
- whether buttons that stand side by side have letters of one size. On 28 Dec 2026 "Next" and "Close" were 17 px and "Ignore word" between them 15 px. Every size was one the app has, and Ane still saw that they looked random
- the space between things (margins and gaps), and the space inside a thing (padding)
- corners, and the height of buttons. A button may be higher when its text takes two lines
- icons whose lines are not in the app

## What it cannot tell

- Whether the right step was chosen. 8 px between two groups passes, although the style guide says 16.
- Whether a shared part, such as the joined row, looks as it does in the app. Copy its styles from the app and compare it with a picture in `/mnt/project-files/current-screens/`.
- Whether the same kind of text has the same size in every place. Decide it in one place in the drawing: one size and weight for each kind (the word, what is read, buttons, captions).
- Colours and line heights.
- Anything that is not on the screen when it measures. Use `--press`, or a script, for the other states.

## Keeping to the sizes from the start

Copy the size tokens into the drawing and write `var(--gap-rows)`, not `8px`. When something does not fit, change the layout or the words. If a drawing needs a new icon or size, say so where it is shown to Ane, so that it is a decision and not a slip.
