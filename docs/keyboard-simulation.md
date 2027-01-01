# The keyboard simulation

`tools/keyboard-simulation.mjs` compares ways of working with the keyboard, for different readers and different
keyboards. It answers two questions:

1. **Can this reader press the keys at all, and how many at once?** This is read from real keyboard layouts and from
   HiLight's own code, so it is certain as far as those go.
2. **Which way tires the fingers and arms least?** This is a simulation with many assumed numbers. It compares designs,
   and it does not say how much anyone will hurt.

It is the sister of the [thumb simulation](thumb-simulation.md). Both send a reader through the same fifty words, build up
tiredness in the same way, and call a design easier only when it wins in 95 of 100 tries. Nothing of it is in the app that
readers download.

## Use it

```
node tools/keyboard-simulation.mjs                              the word panel's keys of today, used in five ways
node tools/keyboard-simulation.mjs my-keys.mjs                  your designs against them
node tools/keyboard-simulation.mjs --layouts                    which keys each country's layout lacks
node tools/keyboard-simulation.mjs --doubt                      how sure the comparison is (about 20 seconds)
node tools/keyboard-simulation.mjs --report=x.html              a page with pictures
node tools/keyboard-simulation.mjs --way=two --keyboard=tablet --layout=no --hand=small     for another reader
```

Run `--layouts` whenever a key is added or changed. A design is a list of presses and the presses that each job takes.
`tools/keyboard/word-panel.mjs` is today's word panel written down in this way.

```js
export const DESIGNS = [{
  id: 'a1', name: 'J goes on',
  presses: [
    { move: 'next', keys: ['J'] },                      // a letter in capitals or a sign: wherever the layout has it
    { move: 'learning', keys: ['Digit2'] },             // a place, as event.code names it
    { move: 'known', keys: ['Digit3'], shift: true },   // with Shift held
  ],
  claimed: ['Digit1', 'Digit2', 'Shift+Digit2'],        // presses that mean something else, whatever sign they type
  steps: { markAndGoOn: ['learning', 'next'], skip: ['next'] },     // the jobs are those of tools/thumb/session.mjs
}];
```

## Look for easier keys

```
node tools/better-keys.mjs                      what the suggested sets of keys gain (about a minute)
node tools/better-keys.mjs --report=page.html   the same as a page with pictures
node tools/better-keys.mjs --search             search again for the easiest keys (about ten minutes)
```

It goes through the most used sequences in reading, Practice, Sort and Vocabulary (`tools/keyboard/whole-app.mjs`), for
every way of using the hands. How often each one is done is assumed there. The arrows, digits, Space, Enter and Esc keep
their work, and a key that only moves never lies beside one that changes a word. The search ends in different letters from
different starts with nearly the same strain, so the exact letters matter little. It suggests keys, and Ane chooses.

## Who and what it knows

- **Ways of using the hands:** all fingers, two fingers, one hand on the keys with the other on the mouse or trackpad
  (either way round), and only the right or only the left hand. Each with a small, usual or large hand.
- **Keyboards:** laptop, full size with a number pad, without a number pad, small without arrow keys, split in two halves,
  and a tablet's without Esc.
- **Layouts:** 26, from US, Norwegian, German and French to Russian, Arabic, Thai, Hindi and Japanese.

A reader who only wants the arrow keys is not a separate reader, but a design: write down steps that use only those.

## Read the result

- **Strain** is how tired the most tired finger or arm gets. The first design is 100 for the reader you chose.
- **Each way of using the hands by itself** (with `--doubt`, and in the page) makes the first design 100 again for every
  reader. Read this one to see what is best for whom.
- **Effort, keys, hand moves** are for each word. Effort is counted in presses of the index finger on the key it lies on.
- **\*** means that this reader cannot do every job, so the number is too kind.

Differences that are not marked as sure mean nothing.

## How it works

1. **Which keys.** A letter is found where the layout has it. HiLight's own `keyOf` is asked, so the tool hears a key as
   the app does. A key that a keyboard lacks is pressed as two: Fn with a letter for the arrows, ⌘ with the full stop for
   Esc on a tablet.
2. **Which finger.** A finger reaches for keys near it, and further away the whole hand moves and stays there. Of the ways
   that are about equally easy, the finger that has worked least takes its turn.
3. **Work and tiring.** A press loads one finger, more when it reaches and more for the ring and little finger. Holding
   Shift loads the finger that holds it. Moving the hand loads the arm. Tiredness builds up and goes away by the published
   model that the thumb simulation uses.

Every number stands in `tools/keyboard/numbers.mjs` with its range and source: 6 are measured and 12 are assumed.

## What it cannot tell you

- **It has not been checked against tired fingers.** No published experiment was found that times how long people can press
  keys until a finger is tired. The thumb simulation has such a check, and this one does not.
- **What holding Shift costs** is assumed, and it changes the comparison more than anything else.
- **Where the arrows, the trackpad and the mouse are** differs between makers. The places here are typical ones.
- **Mac layouts** differ from these on some signs. The layouts come from xkb-data 2.41 and follow keyboards for Windows.
- **Input methods** for Japanese, Chinese and Korean are not simulated, only the letters that such a keyboard types.
- **Habits and memory.** Whether a key is easy to remember, or whether the
  reader has to look down for it, is not in it.

## Sources

According to their abstracts on PubMed: [Martin et al. 1996](https://doi.org/10.1518/001872096778827288) (fingers type
with about 10% of their full strength), [Pereira et al. 2013](https://doi.org/10.1177/0018720812465005) (17 to 19 mm
between keys makes no difference; used as a test). Read through an automatic summary of the full text:
[Qin et al. 2011](https://doi.org/10.1016/j.jelekin.2010.12.002) (tapping to and fro over 42 mm loads the joints 55% more),
and Card, Moran & Newell's times from 1980 (0.4 s to move a hand between keyboard and mouse), taken from a teaching page
about them. The model of tiring is the thumb simulation's, with [its sources](thumb-simulation.md#sources).
