/** Puts designs side by side: what each asks of the eyes for one word, with the first design as 100. */
import { againstTheFirst, movedNumbers } from '../strain/doubt.mjs';
import { NUMBERS, valuesOf } from './numbers.mjs';
import { costOfWord, READERS } from './session.mjs';

const PARTS = ['travel', 'clutter', 'place', 'split'];

export function compare(designs, { doubt = false, changed = {} } = {}) {
  const v = valuesOf(changed);
  const usual = designs.map((d) => costOfWord(d, v));
  const fresh = designs.map((d) => costOfWord(d, v, READERS.new));
  const points = (ms) => Math.round((ms / usual[0].ms) * 100);
  const inDoubt = (reader) => againstTheFirst(movedNumbers(NUMBERS).map((moved) => designs.map((d) => costOfWord(d, moved, reader).ms)));
  const [doubts, freshDoubts] = doubt ? [inDoubt(READERS.usual), inDoubt(READERS.new)] : [];
  return designs.map(({ id, name }, i) => ({
    id, name, cost: points(usual[i].ms), newReader: points(fresh[i].ms), mm: Math.round(usual[i].mm),
    parts: Object.fromEntries(PARTS.map((part) => [part, points(usual[i][part])])),
    ...(doubt ? { doubt: doubts[i], newReaderDoubt: freshDoubts[i] } : {}),
  })).sort((a, b) => a.cost - b.cost);
}

/** How far each number alone can change the comparison: the largest change for any design, as a share of the first one. */
export function whatMattersMost(designs) {
  const shares = (changed) => {
    const costs = designs.map((d) => costOfWord(d, valuesOf(changed)).ms);
    return costs.map((c) => c / costs[0]);
  };
  return Object.entries(NUMBERS).map(([name, n]) => {
    const [low, high] = [shares({ [name]: n.low }), shares({ [name]: n.high })];
    return { name, kind: n.kind, change: Math.max(...low.map((l, i) => Math.abs(l - high[i]))) };
  }).sort((a, b) => b.change - a.change);
}
