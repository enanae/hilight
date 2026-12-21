/**
 * Recorded answers from Wiktionary, for tools that check many words against the real dictionary
 * (e2e/first-page.e2e.mjs): every Wiktionary request a page makes is answered from a file of recorded
 * answers. With `fetchMissing` (on a computer Wiktionary does not refuse), a request not recorded yet is
 * sent to Wiktionary, one at a time and spaced out, and its answer recorded; without it, a request not
 * recorded is answered "not found" and listed in `missing`, so the run says which answers it lacked.
 *
 * With `fromRenderedPages` (for the cloud, where Wiktionary refuses its APIs but still serves pages), a request not
 * recorded yet is answered from the page as Wiktionary renders it (index.php?action=render): the definition
 * endpoint answers 404, so the app reads the page itself, and the page's section list and each section's HTML are
 * cut from the rendered page. The answers are recorded like fetched ones.
 *
 * The file is gzipped JSON: { "<url>": [status, body] }.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const SPACING_MS = 250;
const RETRY_WAITS_MS = [5_000, 15_000, 45_000, 90_000];
const USER_AGENT = 'HiLight-first-page-check/1.0 (https://github.com/enanae/hilight/issues)';

/** A request's answer from Wiktionary; null when it refused (429) or failed. */
async function fetchAnswer(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT } }).catch(() => null);
  if (!res || res.status === 429 || res.status >= 500) return null;
  return [res.status, await res.text()];
}

/** The headings of a rendered page in order, as the parse API numbers its sections: level, text, id and where each starts. */
function headingsOf(html) {
  const found = [];
  for (const m of html.matchAll(/<div class="mw-heading mw-heading(\d)"[^>]*><h\d id="([^"]*)"[^>]*>(.*?)<\/h\d>/g)) {
    found.push({ level: Number(m[1]), id: m[2], line: m[3].replace(/<[^>]*>/g, ''), at: m.index });
  }
  return found;
}

/** Headings written in HTML on the page, which the parse API lists without a section number. */
function htmlHeadingsOf(html) {
  return [...html.matchAll(/<h(\d) id="([^"]*)" class="[^"]*mw-html-heading[^"]*">(.*?)<\/h\d>/g)].map((m) => ({ level: Number(m[1]), id: m[2], line: m[3].replace(/<[^>]*>/g, '') }));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class RecordedDictionary {
  constructor(path, { fetchMissing = false, fromRenderedPages = false } = {}) {
    this.path = path;
    this.fetchMissing = fetchMissing || fromRenderedPages;
    this.fromRenderedPages = fromRenderedPages;
    this.renderedPages = new Map();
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
        const answer = this.fromRenderedPages ? await this.fromRenderedPage(url) : await fetchAnswer(url);
        if (!answer) continue;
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

  /** An answer cut from the rendered page the request is about; null when Wiktionary did not answer. */
  async fromRenderedPage(url) {
    const href = new URL(url);
    if (href.pathname.startsWith('/api/rest_v1/')) return [404, JSON.stringify({ title: 'Not found (read from the page)' })];
    const params = href.searchParams;
    if (params.get('list') === 'allpages') return this.subpagesFromRenderedPage(params.get('apprefix') ?? '');
    // A search is asked of the API itself, which answers the cloud (20 Dec 2026): answered empty, every Finnish word
    // found only by searching for its lemma ("rakenneta": rakentaa) read as a word with no definition.
    if (params.get('list') === 'search') return this.searched(href);
    if (params.get('action') !== 'parse') return [200, JSON.stringify({ batchcomplete: '', query: { search: [], allpages: [] } })];
    const title = params.get('page') ?? '';
    const html = await this.renderedPage(title);
    if (html === null) return null;
    if (html === '') return [200, JSON.stringify({ error: { code: 'missingtitle', info: "The page you specified doesn't exist." } })];
    const headings = headingsOf(html);
    if (params.get('prop') === 'sections') {
      const sections = headings.map((h, i) => ({ toclevel: h.level - 1, level: String(h.level), line: h.line, anchor: h.id, index: h.fromHtml ? '' : String(i + 1) }));
      // A heading written in HTML (a split page's "More languages") has no section number, as in the parse API.
      for (const h of htmlHeadingsOf(html)) sections.push({ toclevel: h.level - 1, level: String(h.level), line: h.line, anchor: h.id, index: '' });
      return [200, JSON.stringify({ parse: { title, sections } })];
    }
    const i = Number(params.get('section')) - 1;
    const heading = headings[i];
    if (!heading) return [200, JSON.stringify({ error: { code: 'nosuchsection' } })];
    const next = headings.slice(i + 1).find((h) => h.level <= heading.level);
    const text = `<div class="mw-content-ltr mw-parser-output" lang="en" dir="ltr">${html.slice(heading.at, next ? next.at : undefined)}</div>`;
    return [200, JSON.stringify({ parse: { title, text: { '*': text } } })];
  }

  /** A search's answer from the API; null when Wiktionary did not answer. */
  async searched(href) {
    const res = await fetch(href, { headers: { 'User-Agent': USER_AGENT } }).catch(() => null);
    if (!res || !res.ok) return null;
    return [200, await res.text()];
  }

  /** The subpages a split page links to ("i/languages M to Z"), as the allpages list answers them. */
  async subpagesFromRenderedPage(prefix) {
    const word = prefix.replace(/\/languages $/, '');
    const html = await this.renderedPage(word);
    if (html === null) return null;
    const titles = new Set();
    const link = new RegExp(`href="//en\\.wiktionary\\.org/wiki/([^"#]*/languages_[^"#]*)`, 'g');
    for (const m of html.matchAll(link)) {
      const title = decodeURIComponent(m[1]).replaceAll('_', ' ');
      if (title.startsWith(prefix)) titles.add(title);
    }
    const allpages = [...titles].map((title) => ({ ns: 0, title }));
    return [200, JSON.stringify({ batchcomplete: '', query: { allpages } })];
  }

  /** A page's rendered HTML, '' when it does not exist, null when Wiktionary did not answer. */
  async renderedPage(title) {
    if (this.renderedPages.has(title)) return this.renderedPages.get(title);
    const res = await fetch(`https://en.wiktionary.org/w/index.php?${new URLSearchParams({ title, action: 'render' })}`, { headers: { 'User-Agent': USER_AGENT } }).catch(() => null);
    if (!res || res.status === 429 || res.status >= 500) return null;
    const html = res.status === 404 ? '' : await res.text();
    this.renderedPages.set(title, html);
    return html;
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
