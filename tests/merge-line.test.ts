// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { ANSWER, FAILING_TEST, FIX_LABEL, SECOND_TIME } from '../tools/dev-gate.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { LINE_STATUS, MOST_TOGETHER, MergeLine, READY_LABEL, checksOf, joinHere, verdict } from '../tools/merge-line.mjs';

type Check = { name: string; status: string; conclusion: string | null };
type Status = { context: string; state: string; description: string };
type Row = { id: string; status: string; failedAgain?: boolean };
type Taken = { number: number; title: string; sha: string; byHand: string | null };
interface Pull {
  number: number;
  title: string;
  state: string;
  labels: { name: string }[];
  head: { sha: string; repo: { full_name: string } };
  base: { repo: { full_name: string } };
  checks: Check[];
  bringsMain?: boolean;
  files: string[];
}

const check = (name: string, conclusion: string | null = 'success'): Check => ({ name, status: conclusion ? 'completed' : 'in_progress', conclusion });
const row = (id: string, status: string, failedAgain?: boolean): Row => ({ id, status, failedAgain });
const EVERY_MACHINE_PASSED = [[row('a:x', 'PASS')], [row('b:x', 'PASS')]];
const passed = { checks: 'success', machines: EVERY_MACHINE_PASSED, expectedMachines: 2 };

function pull(number: number, changes: Partial<Pull> & { also?: string[] } = {}): Pull {
  const { also = [], ...rest } = changes;
  const labels = [READY_LABEL, ...also].map((name) => ({ name }));
  return { number, title: `Change ${number}`, state: 'open', labels, head: { sha: `head-${number}`, repo: { full_name: 'us/app' } }, base: { repo: { full_name: 'us/app' } }, checks: [check('typecheck')], files: ['src/a.ts'], ...rest };
}

/** GitHub as far as the line uses it. A merge puts a new commit on dev. */
function fakeGitHub(pulls: Pull[]) {
  const dev = ['dev-0'];
  const statuses = new Map<string, Map<string, Status>>();
  const comments = new Map<number, string>();
  const refusals = { merges: 0, starts: 0 };
  const started: string[] = [];
  const runs = { waiting: 0 };
  const of = (sha: string) => statuses.get(sha) ?? statuses.set(sha, new Map()).get(sha)!;
  const byNumber = (number: string) => pulls.find((one) => one.number === Number(number))!;
  const answers: [RegExp, (found: RegExpMatchArray, body: never) => unknown][] = [
    [
      /^POST actions\/workflows\/merge-line\.yml\/dispatches$/,
      (_, { ref }: { ref: string }) => {
        if (refusals.starts-- > 0) throw new Error('422 refused');
        started.push(ref);
      },
    ],
    [/^GET actions\/workflows\/merge-line\.yml\/runs\?status=pending/, () => ({ total_count: runs.waiting })],
    [/^GET branches\/dev$/, () => ({ commit: { sha: dev[0] } })],
    [/^GET pulls\?/, () => pulls.filter(({ state }) => state === 'open')],
    [/^GET pulls\/(\d+)$/, ([, number]) => byNumber(number!)],
    [/^GET pulls\/(\d+)\/files/, ([, number]) => byNumber(number!).files.map((filename) => ({ filename }))],
    [/^GET compare\/main\.\.\.(.+)$/, ([, sha]) => ({ merge_base_commit: { sha: pulls.find(({ head }) => head.sha === sha)!.bringsMain ? 'newer-main' : 'main-in-dev' } })],
    [/^GET compare\/dev\.\.\.(.+)$/, ([, sha]) => ({ ahead_by: sha === 'newer-main' ? 2 : 0 })],
    [/^GET commits\/([^/]+)$/, ([, sha]) => ({ parents: [{ sha: dev[dev.indexOf(sha!) + 1] }] })],
    [/^GET commits\/([^/]+)\/pulls$/, ([, sha]) => pulls.filter(({ number }) => sha === `merged-${number}`).map((one) => ({ ...one, merge_commit_sha: sha }))],
    [/^GET commits\?/, () => dev.map((sha) => ({ sha }))],
    [/^GET commits\/([^/]+)\/check-runs/, ([, sha]) => ({ check_runs: pulls.find(({ head }) => head.sha === sha)!.checks })],
    [/^GET commits\/([^/]+)\/status/, ([, sha]) => ({ statuses: [...of(sha!).values()] })],
    [/^POST statuses\/(.+)$/, ([, sha], body: Status) => of(sha!).set(body.context, body)],
    [/^POST issues\/(\d+)\/comments$/, ([, number], body: { body: string }) => comments.set(Number(number), body.body)],
    [/^DELETE issues\/(\d+)\/labels\/ready%20to%20merge$/, ([, number]) => {
      const one = byNumber(number!);
      if (!one.labels.some(({ name }) => name === READY_LABEL)) throw Object.assign(new Error('404 Label does not exist'), { status: 404 });
      one.labels = one.labels.filter(({ name }) => name !== READY_LABEL);
    }],
    [
      /^PUT pulls\/(\d+)\/merge$/,
      ([, number]) => {
        if (refusals.merges-- > 0) throw new Error('405 Base branch was modified');
        byNumber(number!).state = 'closed';
        dev.unshift(`merged-${number}`);
      },
    ],
  ];
  const request = async (method: string, path: string, body?: never) => {
    for (const [pattern, answer] of answers) {
      const found = `${method} ${path}`.match(pattern);
      if (found) return answer(found, body!);
    }
    throw new Error(`not expected: ${method} ${path}`);
  };
  const line = new MergeLine(request, { runUrl: 'https://run', wait: async () => {}, log: () => {} });
  return { line, dev, comments, refusals, started, runs, statusOf: (sha: string, context: string) => of(sha).get(context)?.state, setStatus: (sha: string, context: string, state: string) => of(sha).set(context, { context, state, description: '' }) };
}

const always = () => true;
const numbersOf = (taken: Taken[]) => taken.map(({ number }) => number);

describe('the checks of a pull request', () => {
  it('may be skipped, and those of the line itself do not count', () => {
    expect(checksOf([check('typecheck'), check('chrome', 'skipped'), check('Merge line, choose', null), check('Look up the tests that fail on dev', null)])).toBe('passed');
  });

  it('hold a pull request back while one runs, failed, or none has started', () => {
    expect(checksOf([check('typecheck'), check('unit-tests', null)])).toContain('not finished: unit-tests');
    expect(checksOf([check('typecheck', 'failure'), check('unit-tests', null)])).toContain('did not pass: typecheck');
    expect(checksOf([check('Merge line, choose', null)])).toContain('not started');
  });
});

describe('choosing what to test together', () => {
  it('takes the oldest first, and no more than fit in one run', async () => {
    const github = fakeGitHub([8, 7, 6, 5, 4, 3, 2, 1].map((number) => pull(number)));
    expect(numbersOf(await github.line.take(always))).toEqual([1, 2, 3, 4, 5, 6, 7, 8].slice(0, MOST_TOGETHER));
  });

  it('leaves out what has no label or comes from another repository', async () => {
    const stranger = pull(2, { head: { sha: 'head-2', repo: { full_name: 'someone/app' } } });
    expect(numbersOf(await fakeGitHub([pull(1, { labels: [] }), stranger, pull(3)]).line.take(always))).toEqual([3]);
  });

  it('sends back one whose checks did not pass, and says so', async () => {
    const github = fakeGitHub([pull(1, { checks: [check('typecheck', 'failure')] }), pull(2)]);
    expect(numbersOf(await github.line.take(always))).toEqual([2]);
    expect(github.comments.get(1)).toContain('typecheck');
    expect(numbersOf(await github.line.take(always))).toEqual([2]);
  });

  it('sends back one that does not fit dev, and only leaves out one that does not fit beside another', async () => {
    const github = fakeGitHub([pull(1), pull(2), pull(3)]);
    const fits = (shas: string[]) => shas[0] !== 'head-1' && shas.join() !== 'head-2,head-3';
    expect(numbersOf(await github.line.take(fits))).toEqual([2]);
    expect([...github.comments.keys()]).toEqual([1]);
  });

  it('tests a change of a workflow alone', async () => {
    const workflow = { files: ['.github/workflows/checks.yml'] };
    expect(numbersOf(await fakeGitHub([pull(1), pull(2, workflow), pull(3)]).line.take(always))).toEqual([1, 3]);
    expect(await fakeGitHub([pull(1, workflow), pull(2)]).line.take(always)).toMatchObject([{ number: 1, byHand: expect.stringContaining('workflow') }]);
  });

  it('takes only the correction while a test fails on dev', async () => {
    const github = fakeGitHub([pull(1), pull(2, { also: [FIX_LABEL] })]);
    github.setStatus('dev-0', ANSWER, 'failure');
    github.setStatus('dev-0', `${FAILING_TEST}a:x`, 'failure');
    expect(numbersOf(await github.line.take(always))).toEqual([2]);
    expect(github.comments.get(1)).toContain('a:x');
  });
});

describe('what a full run says', () => {
  it('passes when a test failed only the first time', () => {
    expect(verdict({ ...passed, machines: [[row('a:x', 'FAIL', false)], []] }).passed).toBe(true);
  });

  it('does not pass when a check failed or a machine stopped', () => {
    expect(verdict({ ...passed, checks: 'failure' }).passed).toBe(false);
    expect(verdict({ ...passed, machines: [[]] }).reason).toContain('says nothing about the change');
  });
});

describe('after the run', () => {
  const tested = async (pulls: Pull[]) => {
    const github = fakeGitHub(pulls);
    return { ...github, taken: (await github.line.take(always)) as Taken[] };
  };
  const failed = { ...passed, machines: [[row('a:x', 'FAIL', true)], []] };

  it('merges all of them in order, and keeps the answer on dev', async () => {
    const { line, taken, dev, statusOf } = await tested([pull(1), pull(2)]);
    expect(await line.judge('dev-0', taken, passed)).toEqual([]);
    expect(dev).toEqual(['merged-2', 'merged-1', 'dev-0']);
    expect(statusOf('head-1', LINE_STATUS)).toBe('success');
    expect(statusOf('merged-2', ANSWER)).toBe('success');
  });

  it('asks again while GitHub is not ready to merge the next one', async () => {
    const { line, taken, dev, refusals } = await tested([pull(1)]);
    refusals.merges = 2;
    await line.judge('dev-0', taken, passed);
    expect(dev[0]).toBe('merged-1');
  });

  it('merges nothing when dev changed meanwhile', async () => {
    const moved = await tested([pull(1), pull(2)]);
    moved.dev.unshift('someone-elses');
    await moved.line.judge('dev-0', moved.taken, passed);
    expect(moved.dev).toEqual(['someone-elses', 'dev-0']);
    expect([...moved.comments.keys()]).toEqual([2]);
  });

  it('merges the others when one of them changed meanwhile, and keeps no answer for what was not tested', async () => {
    const pulls = [pull(1), pull(2), pull(3)];
    const { line, taken, dev, comments, statusOf } = await tested(pulls);
    pulls[1]!.head.sha = 'newer';
    await line.judge('dev-0', taken, passed);
    expect(dev).toEqual(['merged-3', 'merged-1', 'dev-0']);
    expect([...comments.keys()]).toEqual([2]);
    expect(statusOf('merged-3', ANSWER)).toBeUndefined();
  });

  it('goes on when the author has already taken the label off', async () => {
    const pulls = [pull(1), pull(2)];
    const { line, taken, dev, comments } = await tested(pulls);
    pulls[0]!.labels = [];
    await line.judge('dev-0', taken, passed);
    expect(dev).toEqual(['merged-2', 'dev-0']);
    expect([...comments.keys()]).toEqual([1]);
    await line.blame([taken[0]], () => [row('a:x', 'FAIL', true)]);
    expect(comments.get(1)).toContain('a:x');
  });

  describe('and a merge by hand', () => {
    const byHand = async () => {
      const github = await tested([pull(1, { files: ['.github/workflows/checks.yml'] })]);
      await github.line.judge('dev-0', github.taken, { ...passed, machines: [[row('a:x', 'FAIL', false)], []] });
      return github;
    };

    it('needs no second run when dev holds just what was tested', async () => {
      const { line, dev, statusOf } = await byHand();
      dev.unshift('merged-1');
      expect(await line.alreadyTested('merged-1')).toBe(true);
      expect(statusOf('merged-1', ANSWER)).toBe('success');
      expect(statusOf('merged-1', `${SECOND_TIME}a:x`)).toBe('success');
    });

    it('needs one when dev had changed, or the line never tested it', async () => {
      const changed = await byHand();
      changed.dev.unshift('merged-1', 'someone-elses');
      expect(await changed.line.alreadyTested('merged-1')).toBe(false);
      const untested = await tested([pull(1)]);
      untested.dev.unshift('merged-1');
      expect(await untested.line.alreadyTested('merged-1')).toBe(false);
      expect(untested.statusOf('merged-1', ANSWER)).toBeUndefined();
    });
  });

  it('asks for a merge by hand of a change of a workflow', async () => {
    const { line, taken, dev, comments, statusOf } = await tested([pull(1, { files: ['.github/workflows/checks.yml'] })]);
    await line.judge('dev-0', taken, passed);
    expect(dev).toEqual(['dev-0']);
    expect(statusOf('head-1', LINE_STATUS)).toBe('success');
    expect(comments.get(1)).toContain('by hand');
  });

  it('asks for a merge commit by hand when it brings main into dev', async () => {
    const { line, taken, dev, comments } = await tested([pull(1, { bringsMain: true }), pull(2)]);
    expect(numbersOf(taken)).toEqual([1]);
    await line.judge('dev-0', taken, passed);
    expect(dev).toEqual(['dev-0']);
    expect(comments.get(1)).toContain('merge commit');
  });

  it('sends back a single one with the tests that failed', async () => {
    const { line, taken, dev, comments, statusOf } = await tested([pull(1)]);
    expect(await line.judge('dev-0', taken, failed)).toEqual([]);
    expect(dev).toEqual(['dev-0']);
    expect(comments.get(1)).toContain('a:x');
    expect(statusOf('head-1', LINE_STATUS)).toBe('failure');
  });

  it('asks for the failing tests on each of several, and sends back the one they fail on', async () => {
    const { line, taken, comments } = await tested([pull(1), pull(2), pull(3)]);
    expect(await line.judge('dev-0', taken, failed)).toEqual(['a:x']);
    expect(comments.size).toBe(0);
    await line.blame(taken, (number: number) => [row('a:x', number === 2 ? 'FAIL' : 'PASS', number === 2 ? true : undefined)]);
    expect([...comments.keys()]).toEqual([2]);
    expect(numbersOf(await line.take(always))).toEqual([1, 3]);
  });

  it('starts the line again for one that waited, and not when none waits', async () => {
    const { line, taken, started } = await tested([pull(1), pull(2, { files: ['.github/workflows/checks.yml'] })]);
    await line.judge('dev-0', taken, passed);
    await line.callNext();
    expect(started).toEqual(['dev']);
    await line.judge('merged-1', await line.take(always), passed);
    await line.callNext();
    expect(started).toEqual(['dev']);
  });

  it('starts no run when one waits already', async () => {
    const { line, started, runs } = await tested([pull(1)]);
    runs.waiting = 1;
    await line.callNext();
    expect(started).toEqual([]);
  });

  it('sends back those that wait when GitHub does not start the line again', async () => {
    const { line, comments, refusals } = await tested([pull(1)]);
    refusals.starts = 1;
    await line.callNext();
    expect(comments.get(1)).toContain('could not start again');
  });

  it('sends back the last one when they fail only together', async () => {
    const { line, taken, comments } = await tested([pull(1), pull(2)]);
    await line.blame(taken, () => [row('a:x', 'PASS')]);
    expect([...comments.keys()]).toEqual([2]);
    expect(comments.get(2)).toContain('#1');
  });
});

describe('joining pull requests with dev', () => {
  it('gives the files as merging them would, and fails when two do not fit', () => {
    const folder = mkdtempSync(join(tmpdir(), 'hilight-join-'));
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: folder, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const commit = (file: string, text: string) => {
      writeFileSync(join(folder, file), text);
      git('add', '.');
      git('commit', '-qm', file);
      return git('rev-parse', 'HEAD');
    };
    const branch = (from: string, file: string, text: string) => {
      git('checkout', '-q', '--detach', from);
      return commit(file, text);
    };
    try {
      git('init', '-q');
      const start = commit('a.txt', 'one');
      const first = branch(start, 'a.txt', 'two');
      const second = branch(start, 'b.txt', 'new');
      const clash = branch(start, 'a.txt', 'three');
      const dev = branch(start, 'c.txt', 'dev');
      joinHere(dev, [first, second], git);
      expect(['a.txt', 'b.txt', 'c.txt'].map((file) => readFileSync(join(folder, file), 'utf8'))).toEqual(['two', 'new', 'dev']);
      expect(() => joinHere(dev, [first, clash], git)).toThrow();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
