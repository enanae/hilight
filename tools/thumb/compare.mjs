/** Puts designs side by side: the usual reader, a few other ways of holding a phone, and the hardest of all readers. */
import { manyTries } from './doubt.mjs';
import { HANDS, PHONES } from './phones.mjs';
import { jobsNotDrawn } from './session.mjs';
import { simulate, USUAL_READER } from './simulate.mjs';

/** The readers that get a column of their own. */
export const SHOWN_READERS = [
  { short: 'Left', name: 'Left hand', reader: { side: 'left' } },
  { short: 'Both', name: 'Both hands', reader: { grip: 'two' } },
  { short: 'Browser', name: 'In the browser', reader: { opened: 'browser' } },
  { short: 'Small hand', name: 'Small hand, large phone', reader: { hand: 'small', phone: 'large' } },
];

const HOLDS = [{ side: 'right', grip: 'one' }, { side: 'left', grip: 'one' }, { side: 'right', grip: 'two' }];

/** Every hand, phone, way to hold it and way to open HiLight that the simulation knows. */
export const ALL_READERS = Object.keys(HANDS).flatMap((hand) =>
  Object.keys(PHONES).flatMap((phone) => HOLDS.flatMap((hold) => ['home', 'browser'].map((opened) => ({ ...hold, hand, phone, opened })))),
);

/** The first design is the one the others are compared with: its strain for the usual reader is 100. */
export function compare(designs, { doubt = false } = {}) {
  const strainOf = (design, reader) => simulate(design, reader).builtUp;
  const unit = strainOf(designs[0], USUAL_READER) / 100;
  const inUnits = (strain) => Math.round(strain / unit);
  const doubts = doubt ? manyTries(designs, USUAL_READER) : [];
  return designs
    .map((design, i) => {
      const usual = simulate(design, USUAL_READER);
      const everyone = ALL_READERS.map((reader) => ({ reader, strain: inUnits(strainOf(design, reader)) }));
      return {
        id: design.id,
        name: design.name,
        strain: inUnits(usual.builtUp),
        readers: SHOWN_READERS.map(({ short, name, reader }) => ({ short, name, strain: inUnits(strainOf(design, reader)) })),
        hardest: everyone.reduce((worst, r) => (r.strain > worst.strain ? r : worst)),
        effortPerWord: usual.effortPerWord,
        touchesPerWord: usual.touchesPerWord,
        moves: usual.moves.map(({ move, times, each, regrip }) => ({ move, times, each, regrip })),
        gripMm: usual.gripMm,
        notDrawn: jobsNotDrawn(design),
        line: usual.line.map(({ at, tired }) => ({ at, strain: tired / unit })),
        ...(doubts[i] && { doubt: doubts[i] }),
      };
    })
    .sort((a, b) => a.strain - b.strain);
}
