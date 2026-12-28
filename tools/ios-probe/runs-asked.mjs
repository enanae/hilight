/**
 * The iPhone probe runs asked for, for .github/workflows/iphone-probe.yml: prints `runs=<JSON list of {probe, pack, app, from, device, mac}>`,
 * and `android=` with the runs that ask for an Android device, which take another kind of machine.
 *
 * For the check of every night and every version (EVENT standing), the runs are those of standing-runs.json.
 * Started by hand, the run is the one its inputs name. Started by a push, the runs are those that
 * tools/ios-probe/request.json lists, only when that push changed the file and the file names the branch pushed: so a
 * merge that brings in another branch's request, or a new branch made from one that had a request, starts nothing. Nor does
 * a request that is in dev already: its runs are done, and it comes back when its branch is started again from dev.
 * See docs/iphone-probe.md.
 *
 * Reads EVENT, BEFORE, BRANCH, PROBE and PACK from the environment.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

export const REQUEST = 'tools/ios-probe/request.json';
export const DEV = 'origin/dev';
/** The runs of every night and of every version (iphone-standing-check.yml). */
export const STANDING = 'tools/ios-probe/standing-runs.json';
/** Each run takes a hosted Mac for 15 to 40 minutes; eight is enough to compare two versions four times each. */
export const MOST_RUNS = 8;
const PROBE_NAME = /^[\w-]+\.js$/;
const PACK_NAME = /^[a-z]{2}(-[a-z]+)*$/;
const NO_COMMIT = /^0*$/;
/** `app`, a commit to build instead of the branch (the version measured), and `from`, the version a reader has before it; either may be empty. */
const APP_COMMIT = /^([0-9a-f]{40})?$/;
/** The simulator booted; an iPhone when the request names none. */
const DEVICES = ['iPhone', 'iPhoneSmall', 'iPhoneLarge', 'iPad', 'AndroidPhone', 'AndroidTablet'];
/** The hosted Mac: the first has iOS 26, xcode-27 has iOS 27, whose blur at the top of a Home Screen app iOS 26.2 does not have. */
const MACS = ['macos-15-intel', 'xcode-27'];
export const onAndroid = (run) => run.device.startsWith('Android');

export function runsAsked({ event, before, branch, probe, pack }, { changed, request, standing, probeExists }) {
  if (event === 'standing') return checked(standing(), probeExists);
  if (event === 'workflow_dispatch') return checked([{ probe: probe || 'probe.js', pack: pack || 'ko' }], probeExists);
  if (NO_COMMIT.test(before ?? '') || !changed(before) || !changed(DEV)) return [];
  const asked = request();
  if (asked?.branch !== branch) return [];
  return checked(asked.runs ?? [], probeExists).slice(0, MOST_RUNS);
}

/** Only names that are safe to put in a command line, of probes that exist. */
function checked(runs, probeExists) {
  return runs
    .map((run) => ({ probe: String(run.probe ?? ''), pack: String(run.pack ?? 'ko'), app: String(run.app ?? ''), from: String(run.from ?? ''), device: String(run.device ?? 'iPhone'), mac: String(run.mac ?? MACS[0]) }))
    .filter((run) => PROBE_NAME.test(run.probe) && PACK_NAME.test(run.pack) && APP_COMMIT.test(run.app) && APP_COMMIT.test(run.from) && DEVICES.includes(run.device) && MACS.includes(run.mac) && probeExists(run.probe));
}

function changedSince(before) {
  try {
    execFileSync('git', ['diff', '--quiet', before, 'HEAD', '--', REQUEST]);
    return false;
  } catch {
    return true;
  }
}

function readRequest() {
  return existsSync(REQUEST) ? JSON.parse(readFileSync(REQUEST, 'utf8')) : null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { EVENT, BEFORE, BRANCH, PROBE, PACK } = process.env;
  const runs = runsAsked(
    { event: EVENT, before: BEFORE, branch: BRANCH, probe: PROBE, pack: PACK },
    { changed: changedSince, request: readRequest, standing: () => JSON.parse(readFileSync(STANDING, 'utf8')), probeExists: (name) => existsSync(`tools/ios-probe/${name}`) },
  );
  console.log(`runs=${JSON.stringify(runs.filter((run) => !onAndroid(run)))}`);
  console.log(`android=${JSON.stringify(runs.filter(onAndroid))}`);
}
