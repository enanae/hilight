# The thumb simulation

`tools/thumb-simulation.mjs` compares designs by how much they strain the thumb. A simulated reader goes through fifty
words with each design and does the same jobs in the same order: opens words, chooses levels, goes on, puts mistakes
right, reads the sentence in English. The tool adds up what every touch costs and how tired the muscles of the thumb get
on the way, with recovery in the pauses.

Use it to compare sketches before they are built, and to compare a change with what is there today. Nothing of it is in
the app that readers download.

**It does not say how much anyone will hurt.** It says which of two designs asks more of a thumb. Only real thumbs can
answer the rest.

## Use it

```
node tools/thumb-simulation.mjs                                 today's word panel
node tools/thumb-simulation.mjs my-designs.mjs                  your designs against it
node tools/thumb-simulation.mjs my-designs.mjs --against=a1     against another design in the file
node tools/thumb-simulation.mjs my-designs.mjs --doubt          how sure the comparison is (about 15 seconds for 30 designs)
node tools/thumb-simulation.mjs my-designs.mjs --report=x.html  a page with pictures
node tools/thumb-simulation.mjs --check                         the simulation beside a published experiment
```

A design is a list of touches and the touches that each job takes. `tools/thumb/word-panel.mjs` is today's panel written
down in this way, and the top of `tools/thumb/session.mjs` explains every field.

```js
export const DESIGNS = [{
  id: 'a1', name: 'Large next word', mirror: true, page: { width: 393, height: 659 },
  touches: [
    { move: 'learning', x: 197, y: 521, w: 119, h: 40 },   // x and y are the centre, in CSS px
    { move: 'next', x: 183, y: 573, w: 197, h: 44 },
  ],
  steps: { markAndGoOn: ['learning', 'next'], skip: ['next'] },
}];
```

When the design is already a page, `touchesOnPage` in `tools/thumb/from-page.mjs` reads the places off it.

Give every job its steps. A job that is left out costs nothing, so the design looks easier than it is, and the tool says
so under the table.

## Read the result

- **Strain** is how tired the most tired muscle gets. The first design is 100 for a right hand of usual size, holding an
  iPhone 15 alone, with HiLight opened from the Home Screen. 50 is half as much.
- **Left, Both, Browser, Small hand** are the same design for other readers. In the browser the page ends 134 px higher
  up, so the same button sits higher under the thumb. The small hand holds a large phone.
- **Hardest** is the worst of 54 readers: three hands, three phones, right, left or both hands, Home Screen or browser.
- **Effort** is the work for each word, counted in easy presses: presses on a large button where the thumb rests.
- **Span** and **Easier** come with `--doubt`. Many of the numbers are assumed, so the comparison is made again a hundred
  times with every number moved at random between its low and its high value. *Easier* says in how many of the hundred the
  design still beat the first one.

Call a design easier only when it wins in at least 95 of 100. Differences of a few points mean nothing.

## Rank the pages of the app

Which page of the app asks most of the thumb?

    node e2e/screens.mjs --out /tmp/places --sizes iphone-home --reach
    node tools/thumb-ranking.mjs /tmp/places --report=ranking.html

The first command measures where every button is in the built app, as it stands on an iPhone 15 opened from the Home
Screen. The second ranks 48 pages and cards by the strain of the task a reader usually does there.

- `tools/thumb/app-pages.mjs` holds the pages, their tasks and how often each task is done. When a button gets a new name
  or goes away, the command stops and says which one. When a page is added to the app, add it there.
- The hand holds the phone as it does while going from word to word. So a button high up also costs the way there.
- How often a task is done is a guess, because HiLight does not count it.
- Two pages are told apart only when one is harder in at least 95 of 100 tries. The ranking shows between which places
  each page can lie.

## How it works

1. **Place.** The thumb is one arm that turns about a point beside the phone. A place is easy when it is neither too near
   nor too far and not too far round from the way the thumb rests. Beyond full reach the phone has to be moved in the
   hand. The hand holds the phone at the height that makes the design easiest, within the heights people use.
2. **Work.** Each touch is a movement, a press, and sometimes a slide or a hold. Movements across the thumb's own
   direction load one group of muscles, and bending and stretching load another. Small buttons cost more.
3. **Tiring.** Each group of muscles gets tired with load and time and recovers in the pauses, by a published model of
   tiring that was measured on hand muscles.

Every number stands in `tools/thumb/numbers.mjs` with its range, its unit, its study, and one of three words: 9 are
*measured* in a study, 3 are *fitted* so that the simulation gives a published experiment back, and 16 are *assumed*. After
a change to any of them, run `node tools/thumb/fit.mjs` and write its three answers into the file; a test fails if they
no longer agree.

## What it was checked against

| Known answer | Simulation |
|---|---|
| Holding a grip at 20% and at 50% of full strength: 447 and 102 seconds ([Frey Law & Avin 2010](https://doi.org/10.1080/00140130903389068)) | 473 and 106 seconds |
| Pressing until tired, once a second: large button 129 s, small button 78 s, side to side 75 s, bending and stretching 43 s ([Xiong & Muraki 2016](https://doi.org/10.1186/s40064-016-2877-y)) | The same within 1 s. It was fitted to these four |
| Round the four corners, once a second: 54 s, give or take 22 (same study) | 63 s. It was not fitted to this |
| The same five as fast as possible: 33, 25, 23, 20 and 24 s (same study) | 45, 29, 47, 30 and 42 s: **too kind to hurried thumbs** |
| The bottom corner by the holding hand and the far top corner are the hard places ([Trudeau et al. 2012](https://doi.org/10.1016/j.jbiomech.2012.07.012), not read in full; [Le et al. 2018](https://doi.org/10.1145/3173574.3173605)) | The same two |
| Presses spread over about 24 cm² of the screen ([Mayer et al. 2019](https://doi.org/10.1145/3343055.3359705)), and 34 to 42 cm² can be reached in comfort (Le et al. 2018) | 23 cm² are easy |

`tests/thumb-simulation.test.ts` holds these, and the plain ones: two hands are never worse than one, a left hand finds a
mirrored design as hard as a right hand finds the design, a second press costs more than one.

## What it cannot tell you

- **How hard the lowest part of the screen is** is the least certain. It depends on how low people hold the phone and how
  far the thumb swings down without strain. A design at the very foot of the screen can look worse here than it is.
- **Hurry.** Pressing as fast as possible is more tiring than the simulation says.
- **Holding the phone** tires the hand too, all the time and in every design alike. That is left out.
- **Which way a stroke goes.** Studies disagree about whether strokes towards or away from the palm are harder, so both
  cost the same.
- **The index finger**, used by many who hold the phone in the other hand, is not in it.
- **How often each job comes** is assumed (`FIFTY_WORDS` in `tools/thumb/session.mjs`), and there is no reading between
  the words. That makes the thumb work without its usual rests, the same for all designs.
- **The people in the main experiment** were about 65 years old and used a small phone.
- **Whether readers understand the design**, or press the wrong thing. A design that is easy on the thumb can still be a
  bad one.

One more thing, for designs drawn on a page that reaches the foot of the screen: opened from the Home Screen, HiLight
leaves 34 px empty there, for the iPhone's own bar. The designs are not lifted by that much. For the 28 sketches of 27
December this moved no result by more than 8 of 100.

## The older, simpler model

`tools/thumb-model.mjs` stays. It answers one question about a built screen, whether a button is in easy reach, and
`e2e/reach.e2e.mjs` and `tools/reach-report.mjs` use it in the browser tests. This simulation answers how a whole way of
working adds up. Its easy distances are the older model's, written as shares of the length of the thumb.

## Sources

Read in full: [Coppola et al. 2018](https://doi.org/10.1016/j.apergo.2017.12.015) (muscle activity and discomfort, near
and far places on tablets), [Frey Law & Avin 2010](https://doi.org/10.1080/00140130903389068) (how long a load can be
held), [Frey-Law et al. 2012](https://doi.org/10.1016/j.jbiomech.2012.04.018) and
[Looft et al. 2018](https://doi.org/10.1016/j.jbiomech.2018.06.005) (tiring and recovery of hand muscles),
[Trudeau et al. 2014](https://doi.org/10.1371/journal.pone.0107070) (speed and direction), and
[Xiong & Muraki 2016](https://doi.org/10.1186/s40064-016-2877-y) (thumbs pressing until tired).

Read through an automatic summary of the full text, so check an exact number in the paper before using it elsewhere:
[Le et al. 2018](https://doi.org/10.1145/3173574.3173605) (hand sizes and comfortable area),
[Lee, Yau & Hui 2024](https://doi.org/10.1080/10447318.2024.2327199) (where the thumb's joint sits on a phone), and
[Mayer et al. 2019](https://doi.org/10.1145/3343055.3359705) (where people press).

Only the abstract was read: [Trudeau et al. 2012](https://doi.org/10.1016/j.jbiomech.2012.07.012) and
[Chang et al. 2017](https://doi.org/10.1016/j.apergo.2016.12.008) (discomfort at the edges of the screen).
