#!/usr/bin/env node
/**
 * Whether a pull request changes the app in the same way as when it last passed the Speed budget. Tests, documents and
 * the newest dev are pushed to an open pull request all day, and each push used to measure the same change again and
 * send the pull request to the back of the line: on 25 Dec 2026 ten of them waited over 40 minutes. A change that
 * passed within the last day is not measured twice. When anything here fails or is unclear, it is measured.
 *
 *   node tools/same-app-change.mjs --branch <the pull request's branch> --base <its base branch>
 *
 * Run in a checkout of the pull request's head with the whole history. Prints passed=true or passed=false for
 * $GITHUB_OUTPUT, and why on the error output.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { requestOf } from './dev-gate.mjs';

const WORKFLOW = 'speed-budget.yml';
const DAY_MS = 24 * 60 * 60 * 1000;
/** The runs looked at, newest first: a change goes back to an older form at times. */
const RUNS = 5;

const git = (args, options = {}) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...options }).trim();

/** The files that start the Speed budget, as git names them, read from the workflow: its `paths` are their one home. */
export function appPaths(workflow) {
  const list = workflow.match(/^ {4}paths: \[(.*)\]$/m)?.[1];
  if (!list) throw new Error(`No paths found in ${WORKFLOW}`);
  return [...list.matchAll(/'([^']+)'/g)].map(([, path]) => `:(glob)${path}`);
}

/**
 * A name for what `head` changes in `paths` since it left `base`: the same wherever the changed lines have moved to, and
 * another as soon as a changed line, or one beside it, differs.
 */
export function changeId(head, base, paths, options = {}) {
  const from = git(['merge-base', base, head], options);
  const diff = git(['diff', '--binary', '--full-index', from, head, '--', ...paths], options);
  return git(['patch-id', '--verbatim'], { ...options, input: `${diff}\n` }).split('\n').map((line) => line.split(' ')[0]).join(' ');
}

/** The run in which the same change passed within the last day, or null. `idOf` gives a commit's change, and throws when it cannot. */
export function passedBefore(runs, idNow, idOf, now) {
  const same = ({ head_sha, updated_at }) => {
    if (now - Date.parse(updated_at) > DAY_MS) return false;
    try {
      return idOf(head_sha) === idNow;
    } catch {
      return false;
    }
  };
  return idNow === '' ? null : (runs.find(same) ?? null);
}

async function findPassed(branch, base) {
  const paths = appPaths(readFileSync(new URL(`../.github/workflows/${WORKFLOW}`, import.meta.url), 'utf8'));
  const { workflow_runs: runs } = await requestOf(process.env)('GET', `actions/workflows/${WORKFLOW}/runs?event=pull_request&status=success&per_page=${RUNS}&branch=${encodeURIComponent(branch)}`);
  const onBase = `origin/${base}`;
  const idOf = (commit) => {
    // A commit that a later force-push took off the branch is not in the checkout.
    git(['fetch', '--quiet', 'origin', commit], { timeout: 60_000 });
    return changeId(commit, onBase, paths);
  };
  return passedBefore(runs, changeId('HEAD', onBase, paths), idOf, Date.now());
}

async function main(args) {
  const value = (name) => args[args.indexOf(name) + 1];
  const run = await findPassed(value('--branch'), value('--base')).catch((error) => {
    console.error(`Could not compare with earlier runs, so the change is measured: ${error.message}`);
    return null;
  });
  console.error(run ? `The same change to the app passed at ${run.head_sha.slice(0, 7)}: ${run.html_url}` : 'This change to the app has not passed yet.');
  console.log(`passed=${run !== null}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
