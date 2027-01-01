#!/usr/bin/env node
/**
 * Holds back merges into dev while a browser test fails there, apart from the merge that fixes it (docs/branches.md).
 *
 * The answer to "do all browser tests pass on dev?" is kept as commit statuses on dev's own commits: ANSWER for the
 * whole set, and one "Failing test: …" for each test that failed twice on that commit. The newest commit that has an
 * answer counts. A test that failed once and then passed does not hold anyone back. It is kept on the commit as
 * "Passed only the second time: …", so that the list of tests that give different answers on the same code is not lost.
 *
 * Every open pull request into dev carries the status GATE. It is red while a test fails on dev. A pull request with
 * the label FIX_LABEL gets it green once one of the failing tests passes on that pull request.
 *
 *   node tools/dev-gate.mjs record <results folder> --machines=N   after a full run on dev: keep its answer, tell all pull requests
 *   node tools/dev-gate.mjs failing                                print the tests that fail on dev, one per line
 *   node tools/dev-gate.mjs changing                               list the tests that passed only the second time, on dev's last 100 commits
 *   node tools/dev-gate.mjs recheck <results folder>               after only the failing tests ran on dev: keep which still fail
 *   node tools/dev-gate.mjs pull <number>                          set GATE on one pull request
 *   node tools/dev-gate.mjs fix <number> <results folder>          the same, after the failing tests ran on that pull request
 *
 * On GitHub, .github/workflows/browser-tests.yml and dev-gate.yml run it, with GITHUB_TOKEN, GITHUB_REPOSITORY,
 * GITHUB_SHA (dev's commit, for record and recheck) and RUN_URL (where a status links to). Anywhere else it asks through
 * the "gh" command, for "failing" and "changing".
 */
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { isFailure, readMachines } from '../e2e/summarise-results.mjs';

export const ANSWER = 'All browser tests on this commit';
export const FAILING_TEST = 'Failing test: ';
export const SECOND_TIME = 'Passed only the second time: ';
export const GATE = 'All browser tests on dev';
export const FIX_LABEL = 'fixes a failing test';
const FIXES = 'Fixes ';
/** GitHub refuses a longer description of a status. */
const LONGEST_DESCRIPTION = 140;

const shorten = (text) => (text.length <= LONGEST_DESCRIPTION ? text : `${text.slice(0, LONGEST_DESCRIPTION - 1)}…`);
const count = (tests) => (tests.length === 1 ? '1 test fails' : `${tests.length} tests fail`);

/** The tests that failed and failed again. */
export const failedTwice = (rows) => rows.filter((row) => isFailure(row) && row.failedAgain !== false).map(({ id }) => id);

/** The tests that failed and then passed on the same code. */
export const passedSecondTime = (rows) => rows.filter((row) => isFailure(row) && row.failedAgain === false).map(({ id }) => id);

/** The status of a pull request into dev, when `failing` are the tests that fail there. `current` is the status it has now. */
export function gateFor({ labels, current }, failing) {
  if (failing.length === 0) return { state: 'success', description: 'No test keeps failing on dev.' };
  const isFix = labels.includes(FIX_LABEL);
  if (isFix && current?.state === 'success' && current.description.startsWith(FIXES)) return current;
  const next = isFix ? 'Waiting for the failing tests to run here.' : 'Only the fix is merged now.';
  return { state: isFix ? 'pending' : 'failure', description: shorten(`${count(failing)} on dev. ${next} ${failing.join(', ')}`) };
}

/** The status of a pull request that says it is the fix, once the failing tests ran on it. A test it removed counts as fixed. */
export function gateForFix(failing, rows) {
  const stillFailing = new Set(rows.filter(isFailure).map(({ id }) => id));
  const fixed = failing.filter((id) => !stillFailing.has(id));
  if (fixed.length > 0 || failing.length === 0) return { state: 'success', description: shorten(`${FIXES}${fixed.join(', ')}`) };
  return { state: 'failure', description: shorten(`${count(failing)} on dev, and also here: ${failing.join(', ')}`) };
}

/** What the gate needs from GitHub. `request(method, path, body)` answers with the parsed JSON. */
export class DevGate {
  constructor(request, { sha = null, runUrl = undefined } = {}) {
    this.request = request;
    this.sha = sha;
    this.runUrl = runUrl;
  }

  /** The newest statuses of a commit, one per name. */
  async statuses(sha) {
    const { statuses } = await this.request('GET', `commits/${sha}/status?per_page=100`);
    return statuses;
  }

  setStatus(sha, context, { state, description }) {
    return this.request('POST', `statuses/${sha}`, { context, state, description, target_url: this.runUrl });
  }

  /** The tests that fail on dev, by the newest commit that has an answer; none while no commit has one. */
  async failingOnDev() {
    for (const { sha } of await this.request('GET', 'commits?sha=dev&per_page=100')) {
      const statuses = await this.statuses(sha);
      if (statuses.some(({ context }) => context === ANSWER)) return testsNamed(statuses, FAILING_TEST, 'failure');
    }
    return [];
  }

  /** Keeps on dev's commit `sha` which tests passed there only the second time. */
  async recordChanging(changing) {
    for (const id of changing) await this.setStatus(this.sha, `${SECOND_TIME}${id}`, { state: 'success', description: 'Gives different answers on the same code.' });
  }

  /** The tests that passed only the second time on dev's last 100 commits, each with those commits, most often first. */
  async changingOnDev() {
    const commitsOf = new Map();
    const onEach = await Promise.all((await this.request('GET', 'commits?sha=dev&per_page=100')).map(async ({ sha }) => ({ sha, statuses: await this.statuses(sha) })));
    for (const { sha, statuses } of onEach) {
      for (const id of testsNamed(statuses, SECOND_TIME, 'success')) commitsOf.set(id, [...(commitsOf.get(id) ?? []), sha]);
    }
    return [...commitsOf].map(([id, commits]) => ({ id, commits })).sort((a, b) => b.commits.length - a.commits.length);
  }

  /** Keeps the answer for dev's commit `sha`, and passes it on to every open pull request into dev. */
  async recordFailing(failing) {
    const before = testsNamed(await this.statuses(this.sha), FAILING_TEST, 'failure');
    for (const id of before.filter((name) => !failing.includes(name))) await this.setStatus(this.sha, `${FAILING_TEST}${id}`, { state: 'success', description: 'Passes now.' });
    for (const id of failing) await this.setStatus(this.sha, `${FAILING_TEST}${id}`, { state: 'failure', description: 'Failed twice on this commit.' });
    // Last, because it is what makes this commit's answer count.
    await this.setStatus(this.sha, ANSWER, failing.length === 0 ? { state: 'success', description: 'No test failed twice.' } : { state: 'failure', description: shorten(`${count(failing)}: ${failing.join(', ')}`) });
    await this.tellAllPulls();
  }

  async tellAllPulls() {
    // Asked again: a newer commit of dev may have an answer of its own by now.
    const failing = await this.failingOnDev();
    for (const pull of await this.request('GET', 'pulls?state=open&base=dev&per_page=100')) await this.tellPull(pull, failing);
  }

  async tellPull({ number, head, labels }, failing) {
    const current = (await this.statuses(head.sha)).find(({ context }) => context === GATE);
    const next = gateFor({ labels: labels.map(({ name }) => name), current }, failing);
    if (current?.state !== next.state || current.description !== next.description) await this.setStatus(head.sha, GATE, next);
    console.log(`#${number}: ${next.state}. ${next.description}`);
  }

  async tellPullNumber(number) {
    await this.tellPull(await this.request('GET', `pulls/${number}`), await this.failingOnDev());
  }

  async tellFix(number, rows) {
    const { head } = await this.request('GET', `pulls/${number}`);
    const next = gateForFix(await this.failingOnDev(), rows);
    await this.setStatus(head.sha, GATE, next);
    console.log(`#${number}: ${next.state}. ${next.description}`);
  }
}

/** The tests in the statuses whose names start with `prefix`. */
export const testsNamed = (statuses, prefix, wanted) => statuses.filter(({ context, state }) => context.startsWith(prefix) && state === wanted).map(({ context }) => context.slice(prefix.length));

/** Asks through the "gh" command, which knows who is signed in. Only for reading. */
const ghRequest = async (_method, path) => {
  const { stdout } = await promisify(execFile)('gh', ['api', `repos/{owner}/{repo}/${path}`], { maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(stdout);
};

function gitHubRequest({ GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL = 'https://api.github.com' }) {
  return async (method, path, body) => {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
      method,
      headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) throw Object.assign(new Error(`${method} ${path}: ${response.status} ${await response.text()}`), { status: response.status });
    // Some answers are empty, such as that of a workflow started.
    return response.status === 204 ? null : response.json();
  };
}

/** How to ask GitHub from here. */
export const requestOf = (env) => (env.GITHUB_ACTIONS ? gitHubRequest(env) : ghRequest);

async function main([command, ...args]) {
  const gate = new DevGate(requestOf(process.env), { sha: process.env.GITHUB_SHA, runUrl: process.env.RUN_URL });
  const machinesOption = args.find((arg) => arg.startsWith('--machines='));
  if (command === 'failing') console.log((await gate.failingOnDev()).join('\n'));
  else if (command === 'changing') for (const { id, commits } of await gate.changingOnDev()) console.log(`${commits.length}  ${id}  (${commits.map((sha) => sha.slice(0, 7)).join(', ')})`);
  else if (command === 'pull') await gate.tellPullNumber(args[0]);
  else if (command === 'fix') await gate.tellFix(args[0], onlyMachine(args[1]));
  else if (command === 'recheck') await gate.recordFailing(failedTwice(onlyMachine(args[0])));
  else if (command === 'record') {
    const machines = readMachines(args[0]);
    await gate.recordChanging(passedSecondTime(machines.flat()));
    // Tests that did not run have no answer, so the last answer stands.
    if (machines.length < Number(machinesOption?.split('=')[1])) return console.log('Not every machine finished, so the last full result still counts.');
    await gate.recordFailing(failedTwice(machines.flat()));
  } else throw new Error('usage: dev-gate.mjs record|failing|recheck|pull|fix …');
}

/** The rows of a run on one machine. A run that wrote no results never got to its tests, and says nothing about them. */
function onlyMachine(folder) {
  const machines = readMachines(folder);
  if (machines.length !== 1) throw new Error(`expected the results of one run in ${folder}, found ${machines.length}`);
  return machines[0];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
