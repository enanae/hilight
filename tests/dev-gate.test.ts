import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { ANSWER, DevGate, FAILING_TEST, FIX_LABEL, GATE, failedTwice, passedSecondTime, gateFor, gateForFix } from '../tools/dev-gate.mjs';

type Status = { context: string; state: string; description: string };
type Pull = { number: number; head: { sha: string }; labels: { name: string }[] };

const pull = (number: number, labels: string[] = []): Pull => ({ number, head: { sha: `pull-${number}` }, labels: labels.map((name) => ({ name })) });
const row = (id: string, status: string, failedAgain?: boolean) => ({ id, status, failedAgain });

/** GitHub as far as the gate uses it: dev's commits, newest first, the open pull requests, and the statuses of both. */
function fakeGitHub(devCommits: string[], pulls: Pull[]) {
  const statuses = new Map<string, Map<string, Status>>();
  const of = (sha: string) => statuses.get(sha) ?? statuses.set(sha, new Map()).get(sha)!;
  const request = async (method: string, path: string, body?: Status) => {
    const [, sha] = path.match(/^(?:commits|statuses)\/([^/?]+)/) ?? [];
    if (method === 'POST') return of(sha!).set(body!.context, body!);
    if (sha) return { statuses: [...of(sha).values()] };
    if (path.startsWith('commits?')) return devCommits.map((commit) => ({ sha: commit }));
    if (path.startsWith('pulls?')) return pulls;
    return pulls.find(({ number }) => path === `pulls/${number}`);
  };
  return { request, gateOf: (number: number) => of(`pull-${number}`).get(GATE) };
}

describe('which failures hold back merges', () => {
  it('counts a test that failed again, not one that passed the second time', () => {
    expect(failedTwice([row('a:x', 'PASS'), row('a:y', 'FAIL', true), row('a:z', 'FAIL', false), row('a:w', 'KNOWN')])).toEqual(['a:y']);
  });
});

describe('the status of a pull request into dev', () => {
  const none = { labels: [], current: undefined };

  it('is green while no test keeps failing', () => {
    expect(gateFor(none, []).state).toBe('success');
  });

  it('is red while a test fails, and names it', () => {
    expect(gateFor(none, ['a:y'])).toMatchObject({ state: 'failure', description: expect.stringContaining('a:y') });
  });

  it('waits for the failing tests when it says it is the fix', () => {
    expect(gateFor({ ...none, labels: [FIX_LABEL] }, ['a:y']).state).toBe('pending');
  });

  it('stays green for a fix that was already seen to work', () => {
    const current = gateForFix(['a:y'], [row('a:y', 'PASS')]);
    expect(gateFor({ labels: [FIX_LABEL], current }, ['a:y', 'b:x'])).toBe(current);
    expect(gateFor({ labels: [], current }, ['a:y']).state).toBe('failure');
  });

  it('is green for a fix once one of the failing tests passes there', () => {
    expect(gateForFix(['a:y', 'b:x'], [row('a:y', 'PASS'), row('b:x', 'FAIL', true)]).state).toBe('success');
    expect(gateForFix(['a:y'], [row('a:y', 'FAIL', true)]).state).toBe('failure');
  });

  it('keeps within the length GitHub takes', () => {
    const many = Array.from({ length: 30 }, (_, i) => `some-file:someTest${i}`);
    expect(gateFor(none, many).description.length).toBeLessThanOrEqual(140);
  });
});

describe('the answer kept on dev', () => {
  it('reaches every open pull request, and is taken back when the tests pass again', async () => {
    const github = fakeGitHub(['newest', 'older'], [pull(1), pull(2)]);
    await new DevGate(github.request, { sha: 'older' }).recordFailing(['a:y']);
    expect([github.gateOf(1)?.state, github.gateOf(2)?.state]).toEqual(['failure', 'failure']);
    await new DevGate(github.request, { sha: 'newest' }).recordFailing([]);
    expect([github.gateOf(1)?.state, github.gateOf(2)?.state]).toEqual(['success', 'success']);
  });

  it('is that of the newest commit with an answer, also when an older run ends later', async () => {
    const github = fakeGitHub(['no-answer-yet', 'newer', 'older'], [pull(1)]);
    await new DevGate(github.request, { sha: 'newer' }).recordFailing([]);
    await new DevGate(github.request, { sha: 'older' }).recordFailing(['a:y']);
    expect(await new DevGate(github.request).failingOnDev()).toEqual([]);
    expect(github.gateOf(1)?.state).toBe('success');
  });

  it('forgets a test that failed in the short run and passed in the full run of the same commit', async () => {
    const github = fakeGitHub(['one'], []);
    const gate = new DevGate(github.request, { sha: 'one' });
    await gate.recordFailing(['a:y', 'b:x']);
    await gate.recordFailing(['b:x']);
    expect(await gate.failingOnDev()).toEqual(['b:x']);
  });

  it('stays red for the others until every failing test passes', async () => {
    const github = fakeGitHub(['fixed-one', 'broken'], [pull(1)]);
    await new DevGate(github.request, { sha: 'broken' }).recordFailing(['a:y', 'b:x']);
    await new DevGate(github.request, { sha: 'fixed-one' }).recordFailing(['b:x']);
    expect(github.gateOf(1)).toMatchObject({ state: 'failure', description: expect.stringContaining('b:x') });
  });

  it('keeps a list of the tests that passed only the second time', async () => {
    const github = fakeGitHub(['two', 'one'], []);
    const changing = passedSecondTime([row('a:y', 'FAIL', false), row('b:x', 'FAIL', true)]);
    for (const sha of ['one', 'two']) await new DevGate(github.request, { sha }).recordChanging(changing);
    expect(await new DevGate(github.request).changingOnDev()).toEqual([{ id: 'a:y', commits: ['two', 'one'] }]);
  });

  it('is written under names that say what they are', async () => {
    const github = fakeGitHub(['one'], []);
    await new DevGate(github.request, { sha: 'one' }).recordFailing(['a:y']);
    const { statuses } = (await github.request('GET', 'commits/one/status')) as { statuses: Status[] };
    expect(statuses.map(({ context }) => context)).toEqual([`${FAILING_TEST}a:y`, ANSWER]);
  });
});
