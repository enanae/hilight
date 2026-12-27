// @vitest-environment node
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { functionLengths } from '../tools/code-measures/code.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { rowOf, withRow } from '../tools/code-measures/measure.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { answerOf, longestFailure, measureTestRuns, minutesToResult, passing } from '../tools/code-measures/test-runs.mjs';

const at = (time: string) => `2026-12-25T${time}:00Z`;
const run = (merged: string, ended: string, conclusion: string | null) => ({ head_sha: merged, created_at: at(merged), updated_at: at(ended), conclusion });

describe('the length of functions', () => {
  it('is counted in lines, by the name they are known by, with functions inside others', () => {
    const source = 'export function outer() {\n  const inner = () => {\n    return 1;\n  };\n  return inner;\n}\nconst short = () => 2;\n';
    expect(functionLengths(source)).toEqual([{ name: 'outer', lines: 6 }, { name: 'inner', lines: 3 }, { name: 'short', lines: 1 }]);
  });
});

describe('the full browser test runs on dev', () => {
  const runs = [run('10:00', '10:40', 'failure'), run('10:10', '10:20', 'cancelled'), run('10:20', '11:00', 'success'), run('11:10', '11:12', null)];

  it('count as passed or not only when they came to an end', () => {
    expect(passing(runs)).toEqual({ passed: 1, finished: 2 });
  });

  it('give a merge whose own run was cancelled the answer of the next run', () => {
    // 40 minutes, 50 minutes (from 10:10 to 11:00) and 40 minutes. The last merge has no answer yet.
    expect(minutesToResult(runs)).toBe(40);
    expect(minutesToResult([run('10:10', '10:20', 'cancelled'), run('10:20', '11:00', 'success')])).toBe(45);
    expect(minutesToResult([])).toBeNull();
  });
});

describe('how long a test kept failing', () => {
  const answer = (time: string, ...failing: string[]) => ({ at: at(time), failing });

  it('is from the first answer where it failed to the first where it passes', () => {
    const answers = [answer('12:00'), answer('10:00', 'a:x'), answer('11:00', 'a:x', 'b:y'), answer('09:00')];
    expect(longestFailure(answers, at('13:00'))).toEqual({ test: 'a:x', minutes: 120 });
  });

  it('counts until now for a test that still fails, and is nothing when none failed', () => {
    expect(longestFailure([answer('10:00', 'a:x')], at('13:00'))).toEqual({ test: 'a:x', minutes: 180 });
    expect(longestFailure([answer('10:00')], at('13:00'))).toBeNull();
  });

  it('is read from the statuses on a commit', () => {
    const statuses = [
      { context: 'All browser tests on this commit', state: 'failure', updated_at: at('10:00') },
      { context: 'Failing test: a:x', state: 'failure', updated_at: at('09:59') },
      { context: 'Failing test: b:y', state: 'success', updated_at: at('09:59') },
    ];
    expect(answerOf(statuses)).toEqual({ at: at('10:00'), failing: ['a:x'] });
    expect(answerOf(statuses.slice(1))).toBeNull();
  });
});

describe('asking GitHub', () => {
  it('reads every page of runs, and each commit once', async () => {
    const first = Array.from({ length: 100 }, () => run('10:00', '10:40', 'success'));
    const asked: string[] = [];
    const request = async (_method: string, path: string) => {
      asked.push(path);
      if (path.startsWith('commits/')) return { statuses: [] };
      return { workflow_runs: path.endsWith('page=1') ? first : [run('11:00', '11:30', 'failure')] };
    };
    expect(await measureTestRuns(request, at('00:00'), at('13:00'))).toEqual({ passed: 100, finished: 101, minutesToResult: 40, longestFailure: null });
    expect(asked.filter((path) => path.startsWith('commits/'))).toHaveLength(2);
  });
});

describe('the table', () => {
  const measured = (version: string, looseFiles: number) => rowOf({
    version,
    date: new Date(at('10:00')),
    code: { longFunctions: 4, longestFunction: { name: 'createReader', lines: 996 }, looseFiles, languageFiles: 117 },
    tests: { passed: 9, finished: 10, minutesToResult: 24.6, longestFailure: { test: 'a:x', minutes: 150 } },
  });

  it('says each number in words a reader of the table understands', () => {
    expect(measured('2.5.0', 241)).toEqual(['2.5.0', '25 December 2026', '9 of 10', '2.5 hours (a:x)', '25 minutes', '4', '996 lines (createReader)', '241', '117']);
  });

  it('starts with the goals, gets one row more with each version, and one row for a version measured twice', () => {
    const table = withRow(withRow(withRow('', measured('2.5.0', 241)), measured('2.6.0', 200)), measured('2.6.0', 199));
    const rows = table.trimEnd().split('\n').filter((line: string) => line.startsWith('|'));
    expect(rows).toHaveLength(2 + 4 + 2);
    expect(rows.at(-2)).toContain('| 2.5.0 |');
    expect(rows.at(-1)).toContain('| 199 |');
    expect(new Set(rows.map((line: string) => line.split('|').length))).toEqual(new Set([11]));
  });
});
