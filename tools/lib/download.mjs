/** The download of a file that a build needs, checked against its SHA-256. */
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

/** How long to wait before each new try: about a minute in all, as a server that does not answer is often back by then. */
const WAITS_MS = [2_000, 10_000, 45_000];

/** An answer that another try would not change, such as a file that is not there. */
class FinalAnswer extends Error {}

async function bytesAt(url) {
  const response = await fetch(url);
  if (response.ok) return Buffer.from(await response.arrayBuffer());
  const message = `Download failed: HTTP ${response.status}`;
  const mayPass = response.status >= 500 || response.status === 429;
  throw mayPass ? new Error(message) : new FinalAnswer(message);
}

/**
 * The bytes at `url`. A download that fails on the way is tried again: a full run of the browser tests stopped before its
 * first test because PyPI did not answer once within 10 seconds (29 Dec 2026).
 */
export async function downloadChecked(url, sha256, { waitsMs = WAITS_MS } = {}) {
  for (let tries = 0; ; tries++) {
    try {
      const bytes = await bytesAt(url);
      const digest = createHash('sha256').update(bytes).digest('hex');
      if (digest !== sha256) throw new FinalAnswer(`Unexpected file at ${url}: SHA-256 ${digest}, wanted ${sha256}`);
      return bytes;
    } catch (error) {
      if (error instanceof FinalAnswer || tries >= waitsMs.length) throw error;
      console.log(`${error.cause?.message ?? error.message}: ${url} is tried again in ${waitsMs[tries] / 1000} s.`);
      await sleep(waitsMs[tries]);
    }
  }
}
