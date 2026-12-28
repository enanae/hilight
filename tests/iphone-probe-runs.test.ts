import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the tools, without types
import { DEV, MOST_RUNS, onAndroid, runsAsked, STANDING } from '../tools/ios-probe/runs-asked.mjs';

const BRANCH = 'claude/project-thread-abc';
const pushed = { event: 'push', before: 'a1b2c3', branch: BRANCH };
const files = (request: unknown, changed = true) => ({ changed: () => changed, request: () => request, probeExists: (name: string) => name !== 'missing.js' });
const asking = (runs: unknown[], branch = BRANCH) => ({ branch, runs });

describe('the iPhone probe runs a push asks for', () => {
  it('are the runs request.json lists for the branch pushed', () => {
    const runs = [
      { probe: 'long-book.js', pack: 'ko', app: '', from: '', device: 'iPhone', mac: 'macos-15-intel' },
      { probe: 'long-book.js', pack: 'ko-fresh', app: '68303e2b3ea97202640c6e216d4390da4e50fcb6', from: '', device: 'iPhone', mac: 'macos-15-intel' },
      { probe: 'update-walk.js', pack: 'ar', app: '', from: '68303e2b3ea97202640c6e216d4390da4e50fcb6', device: 'iPhone', mac: 'macos-15-intel' },
      { probe: 'probe.js', pack: 'es', app: '', from: '', device: 'iPad', mac: 'macos-15-intel' },
    ];
    expect(runsAsked(pushed, files(asking(runs)))).toEqual(runs);
  });

  it('take an Android machine only when they ask for an Android device', () => {
    const runs = runsAsked(pushed, files(asking([{ probe: 'probe.js' }, { probe: 'probe.js', device: 'AndroidTablet' }])));
    expect(runs.map(onAndroid)).toEqual([false, true]);
  });

  it('are none when the push left request.json as it was', () => {
    expect(runsAsked(pushed, files(asking([{ probe: 'probe.js' }]), false))).toEqual([]);
  });

  it('are none when request.json names another branch, as after a merge', () => {
    expect(runsAsked(pushed, files(asking([{ probe: 'probe.js' }], 'claude/someone-else')))).toEqual([]);
  });

  it('are none when the request is in dev already, as when its branch is started again from dev', () => {
    const inDev = { ...files(asking([{ probe: 'probe.js' }])), changed: (since: string) => since !== DEV };
    expect(runsAsked(pushed, inDev)).toEqual([]);
  });

  it('are none on the first push of a new branch', () => {
    expect(runsAsked({ ...pushed, before: '0000000000000000000000000000000000000000' }, files(asking([{ probe: 'probe.js' }])))).toEqual([]);
  });

  it('leave out names that could run anything but a probe', () => {
    const runs = [
      { probe: 'probe.js; rm -rf /', pack: 'ko' },
      { probe: 'probe.js', pack: 'ko$(id)' },
      { probe: '../x.js' },
      { probe: 'missing.js' },
      { probe: 'probe.js', app: 'main; curl x' },
      { probe: 'probe.js', app: '68303e2' },
      { probe: 'probe.js', from: 'main; curl x' },
      { probe: 'probe.js', device: 'iPad; curl x' },
      { probe: 'probe.js', mac: 'ubuntu-latest' },
    ];
    expect(runsAsked(pushed, files(asking(runs)))).toEqual([]);
  });

  it('are at most a few', () => {
    const runs = Array.from({ length: 9 }, () => ({ probe: 'probe.js', pack: 'es' }));
    expect(runsAsked(pushed, files(asking(runs)))).toHaveLength(MOST_RUNS);
  });
});

describe('the iPhone probe run started by hand', () => {
  it('is the one its inputs name, probe.js with Korean when none are given', () => {
    const byHand = { event: 'workflow_dispatch', branch: BRANCH };
    expect(runsAsked({ ...byHand, probe: 'long-book.js', pack: 'ko-fresh' }, files(null))).toEqual([{ probe: 'long-book.js', pack: 'ko-fresh', app: '', from: '', device: 'iPhone', mac: 'macos-15-intel' }]);
    expect(runsAsked(byHand, files(null))).toEqual([{ probe: 'probe.js', pack: 'ko', app: '', from: '', device: 'iPhone', mac: 'macos-15-intel' }]);
  });
});

describe('the iPhone check of every night and every version', () => {
  it('starts every run of standing-runs.json, each of a probe that exists', () => {
    const standing = JSON.parse(readFileSync(STANDING, 'utf8'));
    const runs = runsAsked({ event: 'standing' }, { standing: () => standing, probeExists: (name: string) => existsSync(`tools/ios-probe/${name}`) });
    expect(runs.map(({ probe, pack }: { probe: string; pack: string }) => ({ probe, pack }))).toEqual(standing);
  });
});
