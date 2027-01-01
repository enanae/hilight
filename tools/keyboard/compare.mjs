/** Puts designs side by side: for every way of using the hands, on every keyboard, and in every country's layout. */
import { againstTheFirst, movedNumbers } from '../strain/doubt.mjs';
import { jobsNotDrawn } from '../thumb/session.mjs';
import { KEYBOARDS } from './keyboards.mjs';
import { NUMBERS } from './numbers.mjs';
import { HANDS, USUAL_READER, WAYS } from './readers.mjs';
import { simulate } from './simulate.mjs';
import { LAYOUTS, strokesFor } from './strokes.mjs';

/** Every reader with this layout: all ways of using the hands, all keyboards, all sizes of hand. */
const everyReader = (layout) =>
  Object.keys(WAYS).flatMap((way) => Object.keys(KEYBOARDS).flatMap((keyboard) => Object.keys(HANDS).map((hand) => ({ way, keyboard, hand, layout }))));

const strainOf = (design, reader, changed) => simulate(design, reader, { changed }).builtUp;

/** With all numbers moved at once, a hundred times: how often each design beats the first one, for this reader. */
export function manyTries(designs, reader, tries = 100) {
  return againstTheFirst(movedNumbers(NUMBERS, tries).map((changed) => designs.map((d) => strainOf(d, reader, changed))));
}

/** In how many of a hundred tries a design has to win, or to lose, before it is called easier or harder. */
const SURE = 0.95;

/**
 * The comparison made again for one reader at a time, changing only how they use their hands, and then only their
 * keyboard. In every row the first design is 100, so a row says which design is easier for that reader. `sure` is
 * "easier" or "harder" when it comes out so in at least 95 of 100 tries.
 */
export function forEachReader(designs, reader = USUAL_READER, tries = 100) {
  const row = (name, who) => {
    const strains = designs.map((d) => strainOf(d, who));
    const verdict = ({ easier, from }) => (easier >= SURE * tries ? 'easier' : from > 1 ? 'harder' : null);
    const doubts = manyTries(designs, who, tries);
    return { name, cells: designs.map((d, i) => ({ id: d.id, strain: Math.round((100 * strains[i]) / strains[0]), sure: i === 0 ? null : verdict(doubts[i]), complete: simulate(d, who).cannotDo.length === 0 })) };
  };
  return {
    ways: Object.entries(WAYS).map(([way, { name }]) => row(name, { ...reader, way })),
    keyboards: Object.entries(KEYBOARDS).map(([keyboard, { name }]) => row(name, { ...reader, keyboard })),
  };
}

/** One number at a time. Gives the numbers that change the comparison most, with the largest change of any design. */
export function whatMattersMost(designs, reader) {
  const compared = (changed) => designs.map((d) => strainOf(d, reader, changed)).map((s, _, all) => s / all[0]);
  const usual = compared({});
  return Object.entries(NUMBERS)
    .map(([name, n]) => ({ name, kind: n.kind, change: Math.max(...[n.low, n.high].flatMap((value) => compared({ [name]: value }).map((r, i) => Math.abs(r - usual[i])))) }))
    .sort((a, b) => b.change - a.change);
}

/** The first design is the one the others are compared with: its strain for `reader` is 100. */
export function compare(designs, reader = USUAL_READER, { doubt = false } = {}) {
  const unit = strainOf(designs[0], reader) / 100;
  const inUnits = (strain) => Math.round(strain / unit);
  const result = (design, other) => {
    const { builtUp, cannotDo } = simulate(design, { ...reader, ...other });
    return { strain: inUnits(builtUp), cannotDo };
  };
  const doubts = doubt ? manyTries(designs, reader) : [];
  return designs
    .map((design, i) => {
      const own = simulate(design, reader);
      const everyone = everyReader(reader.layout).map((who) => ({ reader: who, ...result(design, who) }));
      return {
        id: design.id,
        name: design.name,
        strain: inUnits(own.builtUp),
        ways: Object.entries(WAYS).map(([way, { short, name }]) => ({ short, name, ...result(design, { way }) })),
        keyboards: Object.entries(KEYBOARDS).map(([keyboard, { name }]) => ({ keyboard, name, ...result(design, { keyboard }) })),
        hardest: everyone.reduce((worst, r) => (r.strain > worst.strain ? r : worst)),
        tiredest: own.hardest,
        effortPerWord: own.effortPerWord,
        keysPerWord: own.keysPerWord,
        handMovesPerWord: own.handMovesPerWord,
        cannotDo: own.cannotDo,
        notDrawn: jobsNotDrawn(design),
        moves: own.moves,
        line: own.line.map(({ at, tired }) => ({ at, strain: tired / unit })),
        ...(doubts[i] && { doubt: doubts[i] }),
      };
    })
    .sort((a, b) => a.strain - b.strain);
}

/**
 * What each press of a design takes in every layout, on one keyboard: how many keys at once, 0 when nothing the reader
 * can press does it. `taken` is set when a key that has the sign on it does something else, also when another way is left.
 */
export function pressesByLayout(design, keyboard = USUAL_READER.keyboard) {
  return Object.entries(LAYOUTS).map(([layout, { name }]) => ({
    layout,
    name,
    presses: design.presses.map((press) => {
      const { strokes, taken } = strokesFor(press, { keyboard: KEYBOARDS[keyboard], layout, claimed: design.claimed });
      const keys = strokes.length ? Math.min(...strokes.map((s) => (s.held ? 2 : 1))) : 0;
      return { move: press.move, keys, ...(taken.length > 0 && { taken: taken[0] }) };
    }),
  }));
}
