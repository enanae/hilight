import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the browser tests, without types
import { dealFiles, expectedSeconds, parseMachine } from '../e2e/lib/deal-files.mjs';
// @ts-expect-error: a plain JavaScript module of the browser tests, without types
import { mostUsedFiles } from '../e2e/lib/most-used.mjs';
// @ts-expect-error: a plain JavaScript module of the browser tests, without types
import { changingTests, secondsPerFile, summarise } from '../e2e/summarise-results.mjs';

const seconds: Record<string, number> = { a: 60, b: 50, c: 30, d: 20, e: 10, f: 10 };
const secondsOf = (file: string) => seconds[file];
const row = (id: string, status = 'PASS', ms = 1000, message: string | null = null) => ({ id, file: `${id.split(':')[0]}.e2e.mjs`, status, ms, message });

describe('dividing the browser tests over machines', () => {
  it('gives every file to exactly one machine', () => {
    const shares = dealFiles(Object.keys(seconds), 3, secondsOf);
    expect(shares.flatMap((share: { files: string[] }) => share.files).sort()).toEqual(Object.keys(seconds));
  });

  it('gives the machines about the same amount of work', () => {
    const shares = dealFiles(Object.keys(seconds), 3, secondsOf);
    expect(shares.map((share: { seconds: number }) => share.seconds)).toEqual([60, 60, 60]);
  });

  it('deals the same way whatever order the files are listed in', () => {
    const files = Object.keys(seconds);
    expect(dealFiles([...files].reverse(), 3, secondsOf)).toEqual(dealFiles(files, 3, secondsOf));
  });

  it('guesses the time of a file that has not been timed from its length', () => {
    expect(expectedSeconds('timed', { timed: 12 }, () => 1000)).toBe(12);
    expect(expectedSeconds('new', {}, () => 1000)).toBeGreaterThan(0);
  });

  it('refuses a machine outside the total', () => {
    expect(parseMachine('2/6')).toEqual({ number: 2, of: 6 });
    for (const wrong of ['7/6', '0/6', '2', 'two/six']) expect(() => parseMachine(wrong)).toThrow('--machine');
  });
});

describe('the set every pull request runs', () => {
  it('names only test files that exist, each once', () => {
    const files: string[] = mostUsedFiles();
    expect(files.filter((file) => !existsSync(join('e2e', file)))).toEqual([]);
    expect(new Set(files).size).toBe(files.length);
  });
});

describe('the report on all the machines', () => {
  it('passes when every machine reported and no test failed', () => {
    expect(summarise([[row('one:a')], [row('two:b', 'KNOWN')]], 2).ok).toBe(true);
  });

  it('names each failed test with its reason', () => {
    const { ok, markdown } = summarise([[row('one:a'), row('one:b', 'FAIL', 1000, 'the menu did not open')]], 1);
    expect(ok).toBe(false);
    expect(markdown).toContain('one:b');
    expect(markdown).toContain('the menu did not open');
  });

  it('fails when a machine never reported, since its tests did not run', () => {
    expect(summarise([[row('one:a')]], 2).ok).toBe(false);
  });

  it('names the tests that gave different answers on the same code', () => {
    const rounds = [[row('one:a'), row('one:b', 'FAIL', 1, 'x'), row('one:c')], [row('one:a'), row('one:b', 'FAIL', 1, 'x'), row('one:c', 'FAIL', 1, 'x')]];
    expect(changingTests(rounds.flat())).toEqual([{ id: 'one:c', failed: 1, ran: 2 }]);
    expect(summarise(rounds, 2).markdown).toContain('one:c: failed 1 of 2 times');
  });

  it('adds up the time of each test file', () => {
    expect(secondsPerFile([row('two:a', 'PASS', 1500), row('one:a', 'PASS', 250), row('two:b', 'PASS', 1000)])).toEqual({ 'one.e2e.mjs': 0.3, 'two.e2e.mjs': 2.5 });
  });
});
