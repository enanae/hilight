# The eye simulation

`tools/eye-simulation.mjs` compares designs by how much they ask of the eyes. A simulated reader opens a marked word,
looks at the definition, chooses a level, goes on, and finds the place in the text again. The tool adds up what every
move of the eyes costs. Long moves cost more than short ones, and moves over things that look like the thing the reader
is looking for cost more again.

Use it to compare sketches before they are built, beside [the thumb simulation](thumb-simulation.md) and
[the keyboard simulation](keyboard-simulation.md). Nothing of it is in the app that readers download.

**No real eyes were measured, and the result has not been checked against any.** The tool does not say whether a reader
likes a design, or is annoyed by it. It says which of two designs makes the eyes travel and search more.

## Use it

```
node tools/eye-simulation.mjs                                 today's word panel
node tools/eye-simulation.mjs my-designs.mjs                  your designs against it
node tools/eye-simulation.mjs my-designs.mjs --against=a1     against another design in the file
node tools/eye-simulation.mjs my-designs.mjs --doubt          how sure the comparison is (about 10 seconds for 45 designs)
```

A design is a picture of one screen with a word open, read off a page in the browser, and the buttons that are pressed:

```js
import { sceneOnPage } from './tools/eye/scene-from-page.mjs';

const scene = await sceneOnPage(page, {
  root: '.phone',            // the screen
  text: '.book-text',        // everything that belongs to the book
  looks: { word: '.open-word', definition: { text: 'firewood,' }, level: '[data-level="learning"]', next: '.next-word' },
});
export const DESIGNS = [{ id: 'a1', name: 'Card at the foot', scene, path: ['level', 'next'], wordStays: false }];
```

- Draw every design on the same story, so that only the design differs. Today's panel is drawn on the story of the word
  panel sketches.
- `wordStays: true` is for a design that moves the page so that the open word always stands at the height in the drawing.
  Otherwise the open word can be anywhere above the panel, and the tool takes the average of five heights.

## Read the result

- **Cost** is what one marked word asks of the eyes, for a reader who knows the design. Today's panel is 100.
- **Moves, Lookalikes, Place, Split** add up to the cost: the moves themselves, the things that look like the target,
  finding the place in the text again, and reading over something that stands between two lines.
- **New reader** does not know where anything is, looks through the whole screen, and looks at every button. It is on the
  same scale.
- **mm** is how far the eyes go for each word.
- **Span** and **Easier** come with `--doubt`: the comparison is made again a hundred times with every number moved at
  random between its low and its high value. **Easier, new** is the same for the new reader.

Call a design easier only when it wins in at least 95 of 100. The order between designs that are close means nothing.

## How it works

1. **The move.** Its time grows with the distance, and a long one costs extra. The eyes stop about a tenth short, so after
   a long move they often need a second one.
2. **Lookalikes.** Everything nearer to the target than half the length of the move makes the target harder to make out,
   and so does everything the eyes pass over, at half the price. A longer move therefore meets more of them. How much each
   costs depends on how much it looks like the target: size, weight, typeface, colour, highlight, background, and whether
   both lie on the same surface. A colour of its own is a full break. A thin line, a shadow or white space is half a break.
3. **Finding the place.** After a long move back the eyes may land on the wrong line. The mark on the open word helps.
   Text that moves while the word is open, because the page is moved or the lines part, costs some of the same.
4. **A split text.** Reading on over something between two lines costs the longer way and the words that are passed.

## Where the numbers come from

Every number stands in `tools/eye/numbers.mjs` with its range, its unit, its study, and *measured* or *assumed*. 7 are
measured in studies, though most of their ranges are assumed. 11 are assumed.

| Measured | Value | Study |
|---|---|---|
| How far away a phone is held | 33 cm | [Boccardo et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10096186/) |
| The eyes stop short of the target | 10% | Becker 1972, quoted in [a 2019 paper on return sweeps](https://pmc.ncbi.nlm.nih.gov/articles/PMC6863793/) |
| The stop before a second move | 0.13 s | [the same paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC6863793/) |
| Text can be read this far from where the eyes rest | 1° (6 mm) | [Halverson 2008](https://www.cs.uoregon.edu/Reports/PHD-200811-Halverson.pdf) |
| Searching among things that look alike | 0.02 to 0.03 s each | [Wolfe 1998](https://www.cns.nyu.edu/~msl/courses/2223/Readings/WolfeMillionTrials.pdf) |
| Things nearer than half the distance disturb | 0.5 | [Chanceaux & Grainger 2013](https://doi.org/10.3389/fpsyg.2013.00119) |
| A highlight shortens finding the place again | to 53% | [Cane et al. 2012](https://www.interruptions.net/literature/Cane-QJExpPsychol12.pdf) |

The studies were read through automatic summaries of their full text, so check an exact number in the paper before using
it elsewhere. That people avoid eye moves that take effort is shown by
[Koevoet et al. 2025](https://elifesciences.org/articles/97760). They compared directions, not distances.

Two of the assumed numbers were asked for by Ane: the extra price of long moves, and the price of passing over things that
look alike. The studies point that way, but do not give an amount. These and the other numbers were set before any design
was compared. One rule was changed after the first comparison: the price for text that moves was at first charged only when
the whole page moved, and is now charged when the lines part as well. It makes such designs look a little worse.

## What it cannot tell you

- **How annoying it is that the text is split.** The tool counts the longer way and the words in between. It does not know
  what it does to somebody who is inside a story. It can therefore judge a design that opens the lines too kindly.
- **Movement.** Something that slides or fades draws the eyes. Only still pictures are compared.
- **What is understood.** A definition that is found quickly can still be unclear, and a button can be misread.
- **How long the reading takes.** Reading the definition itself is left out.
- **Pictures and shapes.** Only words are seen. An icon without words does not count as clutter.
- **How much text is covered.** Ask that separately.
- **Laptops.** The size of a px and the distance to the eyes are those of a phone.
- **How often a reader looks at a button before pressing it** is assumed, and changes the comparison more than any other
  number.
