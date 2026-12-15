/**
 * Answers for every request a tab makes (Fetch domain, request stage).
 * The app's own origin goes to the preview server, except its tables of word
 * forms (/hilight/forms/): by `formTables`, answered with a list of no tables
 * ('none', the default, so tests run as without tables), sent to the small test table that run.mjs
 * writes into the build as e2e-forms/ ('small'), or let through ('real'). Wiktionary is answered from
 * e2e/fixtures/wiktionary.json, Google Fonts with an empty answer. Anything
 * else is failed and recorded, so that a test that would use the network fails.
 * The screenshot tool (screens.mjs) can let fonts and Wiktionary through: see `live`.
 */

export const JSON_HEADERS = [
  { name: 'Content-Type', value: 'application/json; charset=utf-8' },
  { name: 'Access-Control-Allow-Origin', value: '*' },
];

export function fulfill(session, requestId, status, body, headers = JSON_HEADERS) {
  return session.send('Fetch.fulfillRequest', {
    requestId,
    responseCode: status,
    responseHeaders: headers,
    body: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)).toString('base64'),
  });
}

const DEFINITION_PATH = '/api/rest_v1/page/definition/';
const FORMS_PATH = '/hilight/forms/';
const SMALL_FORMS_PATH = '/hilight/e2e-forms/';

/** The canned answer for a Wiktionary URL: [status, body]. */
export function wiktionaryAnswer(url, fixtures) {
  if (url.pathname.startsWith(DEFINITION_PATH)) {
    const word = decodeURIComponent(url.pathname.slice(DEFINITION_PATH.length));
    const entry = fixtures.definitions[word];
    // A number stands for an error answer with that status ("too many requests", 429).
    if (typeof entry === 'number') return [entry, fixtures.notFound];
    return entry ? [200, entry] : [404, fixtures.notFound];
  }
  // The page and search API (inflection tables, see wiktionary-page.ts): no page exists.
  if (url.pathname === '/w/api.php') return [200, fixtures.missingPage];
  return [404, fixtures.notFound];
}

/** Live Wiktionary requests go out one at a time, this far apart (see `live` below). */
const LIVE_SPACING_MS = 500;
let liveQueue = Promise.resolve();
function nextLiveSlot() {
  const slot = liveQueue;
  liveQueue = liveQueue.then(() => new Promise((r) => setTimeout(r, LIVE_SPACING_MS)));
  return slot;
}

/**
 * Answer one paused request.
 * `live.fonts` lets Google Fonts through to the network, `live.wiktionary` lets
 * en.wiktionary.org through (spaced out, one at a time); each such URL is added
 * to `liveLog`. The tests leave both off.
 * @param {{ origin: string, fixtures: object, unexpected: string[], live?: { fonts?: boolean, wiktionary?: boolean }, liveLog?: string[] }} context
 */
export async function answerRequest(session, event, { origin, fixtures, unexpected, live = {}, liveLog = [], formTables = 'none' }) {
  const { requestId, request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return session.send('Fetch.continueRequest', { requestId });
  }
  if (url.origin === origin && url.pathname.startsWith(FORMS_PATH) && formTables !== 'real') {
    if (formTables === 'small') return session.send('Fetch.continueRequest', { requestId, url: url.href.replace(FORMS_PATH, SMALL_FORMS_PATH) });
    // A list with no tables, so that nothing is fetched and nothing is logged as a failed load.
    if (url.pathname.endsWith('/index.json')) return fulfill(session, requestId, 200, { format: 1, built: '', notice: 'NOTICE.txt', languages: {} });
    return fulfill(session, requestId, 404, 'Not found', [{ name: 'Content-Type', value: 'text/plain' }]);
  }
  if (url.origin === origin || url.protocol === 'data:' || url.protocol === 'blob:') {
    return session.send('Fetch.continueRequest', { requestId });
  }
  if (url.hostname === 'en.wiktionary.org' && live.wiktionary) {
    await nextLiveSlot();
    liveLog.push(`${request.method} ${request.url}`);
    return session.send('Fetch.continueRequest', { requestId });
  }
  if ((url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') && live.fonts) {
    liveLog.push(`${request.method} ${request.url}`);
    return session.send('Fetch.continueRequest', { requestId });
  }
  if (url.hostname === 'en.wiktionary.org') {
    if (request.method === 'OPTIONS') return fulfill(session, requestId, 204, '', [...JSON_HEADERS, { name: 'Access-Control-Allow-Headers', value: '*' }]);
    const [status, body] = wiktionaryAnswer(url, fixtures);
    return fulfill(session, requestId, status, body);
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    return fulfill(session, requestId, 200, '', [
      { name: 'Content-Type', value: url.hostname === 'fonts.googleapis.com' ? 'text/css' : 'font/woff2' },
      { name: 'Access-Control-Allow-Origin', value: '*' },
    ]);
  }
  unexpected.push(`${request.method} ${request.url}`);
  return session.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
}
