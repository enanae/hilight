/**
 * Answers for every request a tab makes (Fetch domain, request stage).
 * The app's own origin goes to the preview server, except its tables of word
 * forms (/hilight/forms/): by `formTables`, answered with a list of no tables
 * ('none', the default, so tests run as without tables), sent to the small test table that run.mjs
 * writes into the build as e2e-forms/ ('small'), or let through ('real'). Wiktionary is answered from
 * e2e/fixtures/wiktionary.json, Google Fonts with an empty answer. Anything
 * else is failed and recorded, so that a test that would use the network fails.
 * Only what the page itself asks for comes here. Some seconds after the start the service worker answers for the page,
 * and it gets the real files of forms/: a test that lasts that long and reads what comes from them (a noun's article)
 * asks for 'real', or its answer depends on how fast the computer is (30 Dec 2026).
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
    // Own entries only: a word such as "constructor" (a Spanish word too) would find Object's own function.
    const entry = Object.hasOwn(fixtures.definitions, word) ? fixtures.definitions[word] : undefined;
    // A number stands for an error answer with that status ("too many requests", 429).
    if (typeof entry === 'number') return [entry, fixtures.notFound];
    return entry ? [200, entry] : [404, fixtures.notFound];
  }
  // The page and search API (inflection tables, see wiktionary-page.ts): no page exists.
  if (url.pathname === '/w/api.php') return [200, fixtures.missingPage];
  return [404, fixtures.notFound];
}

/** What an answerer gives (see Page.answerOutside) to fail a request as a blocked address does. */
export const UNREACHABLE = 'unreachable';

/** The Action API's HTML for the canned entries of a word, under a heading per language and per part of speech. */
function pageHtml(entry) {
  const heading = (level, text) => `<div class="mw-heading mw-heading${level}"><h${level}>${text}</h${level}></div>`;
  const sections = Object.values(entry).flat();
  const languages = [...new Set(sections.map((s) => s.language))];
  return languages
    .map((language) =>
      [
        heading(2, language),
        ...sections
          .filter((s) => s.language === language)
          .map((s) => `${heading(3, s.partOfSpeech)}<ol>${s.definitions.map((d) => `<li>${d.definition}</li>`).join('')}</ol>`),
      ].join(''),
    )
    .join('');
}

/**
 * The Action API's answer for a word's page (see src/dictionary/wiktionary-page.ts), made from the word's canned
 * definition answer, so that the page says what the definition endpoint would: its section list, then a section's
 * HTML. A number stands for an error answer with that status, as for the definition endpoint; a word without canned
 * definitions has no page. [status, body].
 */
export function pageAnswer(url, fixtures) {
  const params = url.searchParams;
  const entry = fixtures.definitions[params.get('page') ?? ''];
  if (typeof entry === 'number') return [entry, fixtures.notFound];
  if (params.get('action') !== 'parse' || !entry) return [200, fixtures.missingPage];
  const languages = [...new Set(Object.values(entry).flat().map((s) => s.language))];
  const index = (language) => String(languages.indexOf(language) + 1);
  if (params.get('prop') === 'sections') {
    const sections = languages.map((line) => ({ toclevel: 1, level: '2', line, number: index(line), index: index(line), anchor: line }));
    return [200, { parse: { title: params.get('page'), pageid: 1, sections } }];
  }
  const language = languages[Number(params.get('section')) - 1];
  const html = language ? pageHtml({ [language]: Object.values(entry).flat().filter((s) => s.language === language) }) : '';
  return [200, { parse: { title: params.get('page'), pageid: 1, text: { '*': `<div class="mw-parser-output">${html}</div>` } } }];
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
    if (url.pathname.endsWith('/tables.json')) return fulfill(session, requestId, 200, { format: 1, built: '', notice: 'NOTICE.txt', languages: {} });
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

/** Fail requests for `part` with "the internet went away" while `cut.on` is true; let them through after. */
export function cutRequests(page, part) {
  const cut = { on: true, count: 0 };
  // Held, so that the runner's own answer waits until this one has failed the request (or let it be).
  const release = page.holdRequests(part);
  page.session.on('Fetch.requestPaused', (event) => {
    if (!event.request.url.includes(part)) return;
    if (cut.on) {
      cut.count += 1;
      page.session.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'InternetDisconnected' }).catch(() => {});
    }
  });
  cut.restore = () => {
    cut.on = false;
    release();
  };
  return cut;
}
