/** The finger in the simulator is started again while Xcode gives up before it is ready (tools/ios-probe/finger/start.sh). */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'finger-'));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** Starts the finger with a stand-in for Xcode, in which it is ready at that try: how often Xcode was asked, and how it ended. */
function start({ readyAt }: { readyAt: number }) {
  const tries = join(folder, 'tries');
  const xcode = `#!/bin/sh\necho try >> "${tries}"\n[ $(wc -l < "${tries}") -ge ${readyAt} ] && touch "$TEST_RUNNER_FINGER_FOLDER/ready"\nexit 1\n`;
  writeFileSync(join(folder, 'xcodebuild'), xcode, { mode: 0o755 });
  const { status } = spawnSync('sh', ['tools/ios-probe/finger/start.sh', 'a-simulator', folder], {
    env: { ...process.env, PATH: `${folder}${delimiter}${process.env.PATH}` },
  });
  return { asked: readFileSync(tries, 'utf8').trim().split('\n').length, status };
}

it('is not started again once it was ready, also when its work ended with a fault', () => {
  expect(start({ readyAt: 1 })).toEqual({ asked: 1, status: 0 });
});

it('is started again when Xcode gave up before it was ready', () => {
  expect(start({ readyAt: 2 })).toEqual({ asked: 2, status: 0 });
});

it('is given up after three tries', () => {
  expect(start({ readyAt: 4 })).toEqual({ asked: 3, status: 1 });
});
