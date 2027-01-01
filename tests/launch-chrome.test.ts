/**
 * Starting the browser of the tests (e2e/lib/chrome.mjs), with a script in Chrome's place.
 * @vitest-environment node
 */
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error a plain module of the browser tests
import { launchChrome } from '../e2e/lib/chrome.mjs';

let folder: string;
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), 'hilight-launch-'))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

function scriptInChromesPlace(lines: string): string {
  const path = join(folder, 'chrome.sh');
  writeFileSync(path, `#!/bin/sh\necho $$ > ${join(folder, 'pid')}\n${lines}\nexec sleep 30\n`);
  chmodSync(path, 0o755);
  return path;
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

describe('launchChrome', () => {
  it('waits for a browser that is slow to start', async () => {
    const chrome = await launchChrome(scriptInChromesPlace('sleep 0.3\necho "DevTools listening on ws://127.0.0.1:1/x" >&2'));
    expect(chrome.url).toBe('ws://127.0.0.1:1/x');
    await chrome.stop();
    expect(existsSync(chrome.profile)).toBe(false);
  });

  it('stops a browser that never gets ready, and says so', async () => {
    await expect(launchChrome(scriptInChromesPlace(''), { timeout: 500 })).rejects.toThrow('did not report a DevTools port within 500 ms');
    const pid = Number(readFileSync(join(folder, 'pid'), 'utf8'));
    await vi.waitFor(() => expect(isRunning(pid)).toBe(false));
  });
});
