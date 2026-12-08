/**
 * Recorded answers from Wiktionary, for tools that check many words against the real dictionary
 * (e2e/first-page.e2e.mjs): every Wiktionary request a page makes is answered from a file of recorded
 * answers. With `fetchMissing` (on a computer Wiktionary does not refuse), a request not recorded yet is
 * sent to Wiktionary, one at a time and spaced out, and its answer recorded; without it, a request not
 * recorded is answered "not found" and listed in `missing`, so the run says which answers it lacked.
 *
 * The file is gzipped JSON: { "<url>": [status, body] }.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const SPACING_MS = 250;
const RETRY_WAITS_MS = [5_000, 15_000, 45_000, 90_000];
const USER_AGENT = 'HiLight-first-page-check/1.0 (https://github.com/enanae/hilight/issues)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class RecordedDictionary {
  constructor(path, { fetchMissing = false } = {}) {
    this.path = path;
    this.fetchMissing = fetchMissing;
    this.answers = existsSync(path) ? JSON.parse(gunzipSync(readFileSync(path)).toString('utf8')) : {};
    this.missing = new Set();
    this.fetched = 0;
    this.pending = 0;
    this.queue = Promise.resolve();
    this.changed = false;
  }

  /** The answerer for Page.answerOutside. */
  answerer() {
    return async (request) => {
      const url = new URL(request.url);
      if (url.hostname !== 'en.wiktionary.org') return null;
      if (request.method === 'OPTIONS') return [204, ''];
      this.pending++;
      try {
        return await this.answer(url.href);
      } finally {
        this.pending--;
      }
    };
  }

  async answer(url) {
    const known = this.answers[url];
    if (known) return known;
    if (!this.fetchMissing) {
      this.missing.add(url);
      return [404, JSON.stringify({ title: 'Not recorded' })];
    }
    const slot = this.queue;
    let release;
    this.queue = new Promise((r) => (release = r));
    await slot;
    try {
      if (this.answers[url]) return this.answers[url];
      for (const wait of [0, ...RETRY_WAITS_MS]) {
        if (wait) await sleep(wait);
        const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT } }).catch(() => null);
        if (!res || res.status === 429 || res.status >= 500) continue;
        const answer = [res.status, await res.text()];
        this.answers[url] = answer;
        this.fetched++;
        this.changed = true;
        return answer;
      }
      this.missing.add(url);
      return [503, ''];
    } finally {
      await sleep(SPACING_MS);
      release();
    }
  }

  /** Wait until no request has been open for `quietMs`. */
  async quiet(quietMs = 400, timeoutMs = 120_000) {
    const end = Date.now() + timeoutMs;
    let calm = 0;
    while (Date.now() < end) {
      if (this.pending === 0) calm += 50;
      else calm = 0;
      if (calm >= quietMs) return;
      await sleep(50);
    }
  }

  save() {
    if (!this.changed) return;
    writeFileSync(this.path, gzipSync(JSON.stringify(this.answers)));
    this.changed = false;
  }
}
