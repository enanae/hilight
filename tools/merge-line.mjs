#!/usr/bin/env node
/**
 * The line of pull requests that wait to be merged into dev (docs/branches.md, "The line for merging").
 *
 * A pull request joins the line with the label READY_LABEL. .github/workflows/merge-line.yml then joins the first ones
 * with the newest dev, runs every check and all browser tests on the result, and merges them if it passes. So a fault is
 * found before it is in dev. GitHub's own merge queue is only for repositories owned by an organisation.
 *
 * Each label put on starts one run of the workflow, and the runs wait for each other. A run can leave some waiting (one
 * that is merged by hand is tested alone), so its last job starts the line again while anyone waits (27 Dec 2026: #1560
 * waited two hours for a run that never came). Every run takes at least one out of the line, merged or sent back.
 *
 *   node tools/merge-line.mjs take                         choose the next pull requests; writes "pulls" and "join" to GITHUB_OUTPUT
 *   node tools/merge-line.mjs join <dev commit> <head>...  put the pull requests' changes on that commit of dev, here in the checkout
 *   node tools/merge-line.mjs judge <results folder>       merge what was tested, or send it back; writes "failing" when it is not known whose fault it is
 *   node tools/merge-line.mjs blame <results folder>       send back the pull requests on which the failing tests fail alone
 *   node tools/merge-line.mjs next                         start the line again if any still wait
 *   node tools/merge-line.mjs already                      after a merge by hand: writes "tested" when the line tested just what dev now holds
 *
 * They need GITHUB_TOKEN, GITHUB_REPOSITORY and RUN_URL. "judge" and "blame" also read PULLS and BASE (what "take" and
 * the join gave), and "judge" reads CHECKS (the result of the job with the other checks) and MACHINES. "already" needs
 * GITHUB_SHA, the new commit of dev.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync } from 'node:fs';
import { join as joinPath } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { DevGate, FIX_LABEL, SECOND_TIME, failedTwice, passedSecondTime, requestOf, testsNamed } from './dev-gate.mjs';
import { readMachines } from '../e2e/summarise-results.mjs';

export const READY_LABEL = 'ready to merge';
export const LINE_STATUS = 'All browser tests with the newest dev';
/** Tested together, so that the line keeps up with a busy hour: 9 pull requests were merged within 30 minutes on 25 Dec 2026. */
export const MOST_TOGETHER = 6;
/** Checks of a pull request that say nothing about its own change: the line's own jobs, and those about dev. */
const NOT_ABOUT_THE_CHANGE = [/^Merge line/, /^Look up the tests that fail on dev$/, /^Run only the failing tests$/];
const PASSED = new Set(['success', 'skipped', 'neutral']);
const WORKFLOWS = '.github/workflows/';
const LINE_WORKFLOW = 'merge-line.yml';
const AGAIN = `Put the label "${READY_LABEL}" on again when it is ready.`;
/** GitHub works out anew whether a pull request can be merged each time dev changes, and refuses until it has. */
const MERGE_TRIES = 6;
const MERGE_WAIT_MS = 10_000;
const NOT_FOUND = 404;

/** Kept on what was tested, so that `alreadyTested` can tell which commit of dev it was tested with. */
const allPassedOn = (base) => `All passed on dev ${base.slice(0, 7)}`;

const listed = (ids) => ids.map((id) => `- ${id}`).join('\n');
const numbers = (pulls) => pulls.map(({ number }) => `#${number}`).join(', ');
const labelled = (pull, label) => pull.labels.some(({ name }) => name === label);

/** What the newest run of each check says about a pull request: 'passed', or why it cannot be merged yet. */
export function checksOf(runs) {
  const own = runs.filter(({ name }) => !NOT_ABOUT_THE_CHANGE.some((pattern) => pattern.test(name)));
  const names = (some) => [...new Set(some.map(({ name }) => name))].join(', ');
  const failed = own.filter(({ status, conclusion }) => status === 'completed' && !PASSED.has(conclusion));
  if (failed.length > 0) return `These checks did not pass: ${names(failed)}.`;
  const running = own.filter(({ status }) => status !== 'completed');
  if (running.length > 0) return `These checks are not finished: ${names(running)}.`;
  return own.length === 0 ? 'Its checks have not started.' : 'passed';
}

/** What a full run on dev with the pull requests says. `machines` holds the results of each machine that reported. */
export function verdict({ checks, machines, expectedMachines }) {
  const failing = failedTwice(machines.flat());
  if (failing.length > 0) return { passed: false, failing, reason: `These browser tests failed twice:\n${listed(failing)}` };
  if (checks !== 'success') return { passed: false, failing, reason: 'The type check, the unit tests or the check of the built app did not pass.' };
  if (machines.length < expectedMachines) return { passed: false, failing, reason: 'One of GitHub\'s machines stopped before its browser tests had run. This says nothing about the change.' };
  return { passed: true, failing, reason: '' };
}

/** The pull requests on which one of the failing tests fails alone. When none does, they only fail together, and the last one waits. */
export function blamed(pulls, resultsOf) {
  const alone = pulls.filter(({ number }) => failedTwice(resultsOf(number)).length > 0);
  return alone.length > 0 ? alone : pulls.slice(-1);
}

export class MergeLine {
  constructor(request, { runUrl, wait = sleep, log = console.log } = {}) {
    this.request = request;
    this.runUrl = runUrl;
    this.wait = wait;
    this.log = log;
    this.gate = new DevGate(request, { runUrl });
  }

  async devCommit() {
    return (await this.request('GET', 'branches/dev')).commit.sha;
  }

  /** The pull requests with the label, those that correct a failing test first, then the oldest first. */
  async waiting() {
    const pulls = await this.request('GET', 'pulls?state=open&base=dev&per_page=100');
    const ready = pulls.filter((pull) => labelled(pull, READY_LABEL) && pull.head.repo?.full_name === pull.base.repo.full_name);
    return ready.sort((a, b) => labelled(b, FIX_LABEL) - labelled(a, FIX_LABEL) || a.number - b.number);
  }

  /** The next pull requests to test together. One that cannot be merged as it is, is sent back. `canJoin(shas)` tries them on dev. */
  async take(canJoin) {
    const failing = await this.gate.failingOnDev();
    const taken = [];
    for (const pull of await this.waiting()) {
      if (taken.length === MOST_TOGETHER) break;
      const { number, title, head } = pull;
      const reason = await this.whyNot(pull, failing);
      if (reason) {
        await this.sendBack(pull, `${reason} ${AGAIN}`);
        continue;
      }
      const byHand = await this.whyByHand(pull);
      if (byHand && taken.length > 0) continue;
      if (!canJoin([...taken.map(({ sha }) => sha), head.sha])) {
        // Beside another one it only waits for the next run: dev may then hold what it clashes with, or not.
        if (taken.length === 0) await this.sendBack(pull, `It does not fit the newest dev. Merge dev into it. ${AGAIN}`);
        continue;
      }
      taken.push({ number, title, sha: head.sha, byHand });
      if (byHand) break;
    }
    this.log(taken.length > 0 ? `Testing ${numbers(taken)} with the newest dev.` : 'Nothing waits in the line.');
    return taken;
  }

  async whyNot(pull, failing) {
    if (failing.length > 0 && !labelled(pull, FIX_LABEL)) return `A test fails on dev, and only its correction is merged now: ${failing.join(', ')}.`;
    const { check_runs: runs } = await this.request('GET', `commits/${pull.head.sha}/check-runs?filter=latest&per_page=100`);
    const checks = checksOf(runs);
    return checks === 'passed' ? null : checks;
  }

  /** Why the line can only test a pull request, alone, and must ask for it to be merged by hand; null when it can merge it. */
  async whyByHand({ number, head }) {
    if (await this.changesWorkflows(number)) return 'It changes a workflow, which GitHub does not let the line merge. Please merge it by hand';
    if (await this.bringsMain(head.sha)) return 'It brings `main` into `dev`, and the line would make one commit of its history. Please merge it by hand with a merge commit';
    return null;
  }

  async changesWorkflows(number) {
    return (await this.request('GET', `pulls/${number}/files?per_page=100`)).some(({ filename }) => filename.startsWith(WORKFLOWS));
  }

  /** Whether the pull request holds commits of main that dev has not. */
  async bringsMain(sha) {
    const { merge_base_commit: newestOfMain } = await this.request('GET', `compare/main...${sha}`);
    return (await this.request('GET', `compare/dev...${newestOfMain.sha}`)).ahead_by > 0;
  }

  /** The author may have taken the label off already, which GitHub answers with 404 (#1587, 27 Dec 2026). */
  async takeLabelOff(number) {
    try {
      await this.request('DELETE', `issues/${number}/labels/${encodeURIComponent(READY_LABEL)}`);
    } catch (error) {
      if (error.status !== NOT_FOUND) throw error;
    }
  }

  /** Takes a pull request out of the line and says why, where its thread hears it. */
  async sendBack({ number, sha, head }, reason) {
    this.log(`#${number} goes back: ${reason}`);
    await this.takeLabelOff(number);
    await this.gate.setStatus(sha ?? head.sha, LINE_STATUS, { state: 'failure', description: 'Not merged. The comment on the pull request says why.' });
    await this.request('POST', `issues/${number}/comments`, { body: `**Not merged.** ${reason}\n\n[The run](${this.runUrl})` });
  }

  /** Whether a pull request is no longer what was tested. */
  async hasChanged({ number, sha }) {
    const now = await this.request('GET', `pulls/${number}`);
    return now.state !== 'open' || !labelled(now, READY_LABEL) || now.head.sha !== sha;
  }

  /** Sends back each pull request that changed while it was tested. Answers with the others. */
  async withoutChanged(pulls) {
    const same = [];
    for (const pull of pulls) {
      if (await this.hasChanged(pull)) await this.sendBack(pull, `It changed while it was tested. ${AGAIN}`);
      else same.push(pull);
    }
    return same;
  }

  /**
   * Merges the tested pull requests in order. Answers whether dev now holds all of them, which is what was tested. When
   * one changed meanwhile, the others are merged all the same, and dev is tested as it then is with the next in the line
   * (27 Dec 2026: a push to one of three held back the other two, and a run of 45 minutes was lost).
   */
  async merge(base, pulls) {
    if ((await this.devCommit()) !== base) {
      await this.sendBack(pulls.at(-1), `Dev changed while it was tested. ${AGAIN}`);
      return false;
    }
    const same = await this.withoutChanged(pulls);
    for (const pull of same) {
      await this.gate.setStatus(pull.sha, LINE_STATUS, { state: 'success', description: `${allPassedOn(base)} with ${numbers(pulls)}.` });
      if (pull.byHand) {
        await this.askToMerge(pull);
        return false;
      }
      await this.mergeOne(pull);
    }
    return same.length === pulls.length;
  }

  async askToMerge({ number, sha, byHand }) {
    await this.takeLabelOff(number);
    await this.request('POST', `issues/${number}/comments`, { body: `**All tests passed with the newest dev.** ${byHand} now (${sha.slice(0, 7)}), before anything else is merged.\n\n[The run](${this.runUrl})` });
  }

  async mergeOne({ number, title, sha }) {
    for (let tries = 1; ; tries++) {
      try {
        await this.request('PUT', `pulls/${number}/merge`, { sha, merge_method: 'squash', commit_title: `${title} (#${number})` });
        this.log(`#${number} is merged.`);
        return;
      } catch (error) {
        if (tries === MERGE_TRIES) throw error;
        await this.wait(MERGE_WAIT_MS);
      }
    }
  }

  /** Keeps the answer on dev's new commit, which GitHub starts no run for: a workflow's own merge starts none. */
  async recordAnswer(changing) {
    const gate = new DevGate(this.request, { sha: await this.devCommit(), runUrl: this.runUrl });
    await gate.recordChanging(changing);
    await gate.recordFailing([]);
  }

  /**
   * Whether dev's new commit `sha` holds just what the line tested before it asked for a merge by hand. If so, the answer
   * is kept on dev, and the same tests need not hold up the line once more (27 Dec 2026).
   */
  async alreadyTested(sha) {
    const { parents } = await this.request('GET', `commits/${sha}`);
    for (const { head, merge_commit_sha: merged } of await this.request('GET', `commits/${sha}/pulls`)) {
      if (merged !== sha) continue;
      const statuses = await this.gate.statuses(head.sha);
      const tested = statuses.find(({ context }) => context === LINE_STATUS);
      if (tested?.state !== 'success' || !tested.description.startsWith(`${allPassedOn(parents[0].sha)} `)) continue;
      await this.recordAnswer(testsNamed(statuses, SECOND_TIME, 'success'));
      return true;
    }
    return false;
  }

  /** Acts on a full run. Answers with the tests to run on each pull request alone, when several were tested and it failed. */
  async judge(base, pulls, result) {
    const { passed, failing, reason } = verdict(result);
    if (passed) {
      const changing = passedSecondTime(result.machines.flat());
      if (await this.merge(base, pulls)) await this.recordAnswer(changing);
      // Not on dev yet: kept on what was tested until it is merged by hand.
      else if (pulls[0].byHand) await new DevGate(this.request, { sha: pulls[0].sha, runUrl: this.runUrl }).recordChanging(changing);
      return [];
    }
    if (pulls.length > 1 && failing.length > 0) return failing;
    await this.sendBack(pulls.at(-1), `${reason}\n\n${pulls.length > 1 ? `It was tested together with ${numbers(pulls.slice(0, -1))}, which are tried again without it. ` : ''}${AGAIN}`);
    return [];
  }

  /** A run that waits for this one takes them. Each label starts a run, and the one before took its pull request already: 55 waited on 27 Dec 2026. */
  async anotherRunWaits() {
    return (await this.request('GET', `actions/workflows/${LINE_WORKFLOW}/runs?status=pending&per_page=1`)).total_count > 0;
  }

  /** Starts the line again for those that still wait. If GitHub refuses, they are sent back rather than left waiting. */
  async callNext() {
    const waiting = await this.waiting();
    if (waiting.length === 0) return this.log('Nothing waits in the line.');
    if (await this.anotherRunWaits()) return this.log(`The next run takes ${numbers(waiting)}.`);
    try {
      await this.request('POST', `actions/workflows/${LINE_WORKFLOW}/dispatches`, { ref: 'dev' });
      this.log(`The line starts again for ${numbers(waiting)}.`);
    } catch (error) {
      this.log(`GitHub did not start the line again: ${error.message}`);
      for (const pull of waiting) await this.sendBack(pull, `The line could not start again by itself. ${AGAIN}`);
    }
  }

  async blame(pulls, resultsOf) {
    for (const pull of blamed(pulls, resultsOf)) {
      const alone = failedTwice(resultsOf(pull.number));
      const why = alone.length > 0 ? `With the newest dev, these browser tests fail on it:\n${listed(alone)}` : `A browser test fails only when it is joined with ${numbers(pulls.filter((other) => other !== pull))}, which are tried again without it.`;
      await this.sendBack(pull, `${why}\n\n${AGAIN}`);
    }
  }
}

const git = (...args) => execFileSync('git', ['-c', 'user.name=Merge line', '-c', 'user.email=merge-line@users.noreply.github.com', ...args], { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' }).trim();

/** Puts the changes of `heads` on the commit `base`, one commit each, as GitHub's squash merge does. */
export function joinHere(base, heads, run = git) {
  run('checkout', '--quiet', '--detach', base);
  for (const head of heads) {
    run('merge', '--quiet', '--squash', head);
    run('commit', '--quiet', '--no-verify', '--allow-empty', '-m', `Join ${head}`);
  }
}

function canJoinOn(base) {
  return (heads) => {
    git('fetch', '--quiet', 'origin', base, ...heads);
    try {
      joinHere(base, heads);
      return true;
    } catch {
      git('reset', '--quiet', '--hard', base);
      return false;
    }
  };
}

const output = (name, value) => appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);

async function main([command, ...args]) {
  if (command === 'join') return joinHere(args[0], args.slice(1));
  const line = new MergeLine(requestOf(process.env), { runUrl: process.env.RUN_URL });
  if (command === 'take') {
    const base = await line.devCommit();
    const pulls = await line.take(canJoinOn(base));
    output('pulls', JSON.stringify(pulls));
    output('base', base);
    return output('join', pulls.length > 0 ? [base, ...pulls.map(({ sha }) => sha)].join(' ') : '');
  }
  if (command === 'next') return line.callNext();
  if (command === 'already') return output('tested', (await line.alreadyTested(process.env.GITHUB_SHA)) ? 'yes' : 'no');
  const pulls = JSON.parse(process.env.PULLS);
  if (command === 'judge') {
    const machines = existsSync(args[0]) ? readMachines(args[0]) : [];
    const failing = await line.judge(process.env.BASE, pulls, { checks: process.env.CHECKS, machines, expectedMachines: Number(process.env.MACHINES) });
    return output('failing', failing.join(' '));
  }
  if (command === 'blame') {
    const resultsOf = (number) => {
      const folder = joinPath(args[0], `alone-${number}`);
      return existsSync(folder) ? readMachines(folder).flat() : [];
    };
    return line.blame(pulls, resultsOf);
  }
  throw new Error('usage: merge-line.mjs take|join|judge|blame|next|already …');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
