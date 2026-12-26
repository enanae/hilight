/**
 * The measures of the full browser tests on dev (.github/workflows/browser-tests.yml): how often they pass, how long
 * a merge waits for their answer, and how long a test kept failing.
 */
import { ANSWER, FAILING_TEST } from '../dev-gate.mjs';

const MINUTE = 60_000;
const minutesBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / MINUTE;

/** A newer merge cancels a run that has not started yet, so only these have an answer. */
const hasAnswer = ({ conclusion }) => conclusion === 'success' || conclusion === 'failure';

export function passing(runs) {
  const finished = runs.filter(hasAnswer);
  return { passed: finished.filter(({ conclusion }) => conclusion === 'success').length, finished: finished.length };
}

function median(numbers) {
  const sorted = numbers.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * The usual number of minutes from a merge to the first full result that holds it, or null without one. Every merge
 * starts a run, so a cancelled run stands for a merge that got its answer from a later one.
 */
export function minutesToResult(runs) {
  const finished = runs.filter(hasAnswer);
  const waits = runs.flatMap(({ created_at: merged }) => {
    const ends = finished.filter(({ created_at: started }) => started >= merged).map(({ updated_at: ended }) => minutesBetween(merged, ended));
    return ends.length > 0 ? [Math.min(...ends)] : [];
  });
  return waits.length > 0 ? median(waits) : null;
}

/** What one commit's statuses say, or null when it has no answer: when it came, and the tests that failed. */
export function answerOf(statuses) {
  const answer = statuses.find(({ context }) => context === ANSWER);
  if (!answer) return null;
  const failing = statuses.filter(({ context, state }) => context.startsWith(FAILING_TEST) && state === 'failure').map(({ context }) => context.slice(FAILING_TEST.length));
  return { at: answer.updated_at, failing };
}

/** The test that kept failing longest over `answers`, with its minutes, or null when none failed. Still failing counts until `now`. */
export function longestFailure(answers, now) {
  const since = new Map();
  const ended = [];
  for (const { at, failing } of answers.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
    for (const [test, start] of since) {
      if (failing.includes(test)) continue;
      ended.push({ test, minutes: minutesBetween(start, at) });
      since.delete(test);
    }
    for (const test of failing) if (!since.has(test)) since.set(test, at);
  }
  for (const [test, start] of since) ended.push({ test, minutes: minutesBetween(start, now) });
  return ended.length > 0 ? ended.reduce((longest, one) => (one.minutes > longest.minutes ? one : longest)) : null;
}

const PER_PAGE = 100;

async function allRuns(request, since) {
  const runs = [];
  for (let page = 1; ; page++) {
    const { workflow_runs: found } = await request('GET', `actions/workflows/browser-tests.yml/runs?branch=dev&event=push&created=${encodeURIComponent(`>=${since}`)}&per_page=${PER_PAGE}&page=${page}`);
    runs.push(...found);
    if (found.length < PER_PAGE) return runs;
  }
}

/** The measures of the full runs on dev from `since` to `now`, both ISO times. `request` is dev-gate.mjs's. */
export async function measureTestRuns(request, since, now) {
  const runs = await allRuns(request, since);
  const answers = [];
  // One after the other: a week has a few hundred merges, and GitHub turns away many requests at once.
  for (const sha of new Set(runs.map(({ head_sha }) => head_sha))) {
    const { statuses } = await request('GET', `commits/${sha}/status?per_page=${PER_PAGE}`);
    const answer = answerOf(statuses);
    if (answer) answers.push(answer);
  }
  return { ...passing(runs), minutesToResult: minutesToResult(runs), longestFailure: longestFailure(answers, now) };
}
