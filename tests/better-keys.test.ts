import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { addedTo, insteadOf, riskyNeighbours, scorer, search, whatIsGained } from '../tools/keyboard/better-keys.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { betterKeysPage } from '../tools/keyboard/better-keys-report.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { faultsInDesign } from '../tools/keyboard/simulate.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { SETS } from '../tools/keyboard/suggested-sets.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { MARKING, PLACES } from '../tools/keyboard/whole-app.mjs';

const FEW_TRIES = 3;
type Set = { id: string; presses: { move: string; keys: string[] }[]; steps: Record<string, unknown> };
const keysOf = (set: Set, move: string) => set.presses.find((p) => p.move === move)?.keys;

describe('the suggested sets of keys', () => {
  it('have keys for every sequence of the app', () => {
    const jobs = Object.values(PLACES as Record<string, { session: { often: object } }>).flatMap((place) => Object.keys(place.session.often));
    for (const set of SETS as Set[]) {
      expect(jobs.filter((job) => !(job in set.steps))).toEqual([]);
      expect(faultsInDesign(set).filter((fault: string) => !fault.startsWith('unknown job'))).toEqual([]);
    }
  });

  it('never use one letter for two actions that are open at once', () => {
    const sameWork = [['forward', 'next', 'knew'], ['back', 'previous', 'missed']];
    const nameOf = (move: string) => sameWork.find((group) => group.includes(move))?.[0] ?? move;
    for (const set of SETS as Set[]) {
      const actions = new Map<string, string>();
      for (const { move, keys } of set.presses) {
        for (const key of keys.filter((k) => /^[A-Z]$/.test(k))) expect(`${key}: ${actions.set(key, actions.get(key) ?? nameOf(move)).get(key)}`).toBe(`${key}: ${nameOf(move)}`);
      }
    }
  });

  it('keep today’s keys beside A and D', () => {
    expect(keysOf(SETS[2], 'next')).toEqual(['ArrowRight', 'N', 'D']);
    expect(keysOf(SETS[2], 'previous')).toEqual(['ArrowLeft', 'P', 'A']);
  });
});

describe('the search', () => {
  it('sees that Next beside Ignore is a risk, and that A and D are none', () => {
    expect(riskyNeighbours(addedTo({ forward: 'J', back: 'D' }))).toContain('J and I (us)');
    expect(riskyNeighbours(addedTo({ forward: 'D', back: 'A' }))).toEqual([]);
  });

  it('ends at allowed letters that are no worse than where it began', () => {
    const starts: number[] = [];
    const score = (design: Set) => {
      starts.push(keysOf(design, 'forward')!.at(-1)!.charCodeAt(0));
      return starts.at(-1)!;
    };
    const found = search({ actions: ['forward', 'back'], letters: ['C', 'D', 'X'], build: insteadOf, score, random: () => 0.5 });
    expect(found.letters.forward).toBe('C');
    expect(found.strain).toBeLessThanOrEqual(starts[0]!);
  });

  it('gives the first set 1, and less when one key does the work of two', () => {
    const score = scorer(SETS[0]);
    expect(score(SETS[0])).toBeCloseTo(1);
    expect(score(SETS[1])).toBeLessThan(1);
  }, 20_000);
});

it('Space stands for a level only when the word before got the same one', () => {
  const [first, ...rest] = MARKING.spaceForTheSame.markAndGoOn;
  expect(first).toEqual(['learning', 'next']);
  expect(rest).toContainEqual(['sameLevelAndOn']);
});

it('writes a page with every set', () => {
  const rows = whatIsGained(SETS, { tries: FEW_TRIES });
  const page = betterKeysPage({ sets: SETS, rows, smallKeyboard: rows });
  expect(page.match(/<svg/g)).toHaveLength(SETS.length);
}, 20_000);
