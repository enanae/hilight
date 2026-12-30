/**
 * Lookups on a slow or missing network (sprint 23, stories 23.8 and 23.9):
 * the network cut while a lookup runs, fetch-ahead filling the cache with
 * no more than two lookups at once, and how fast a definition shows for a
 * word that has been on screen for more than five seconds on a slowed phone.
 * The canned dictionary has entries for "casa", "hablaba" and "hablar" (and "mostraba", "mostraban", "mostrar" for phrases-chunks) only;
 * every other word is answered "not found".
 */
import assert from 'node:assert/strict';
import { BUDGETS } from './speed-budget.e2e.mjs';

export const knownDefects = {};
/** Timed against fixed budgets: run alone, not beside other runs (run.mjs, --jobs). */
export const runsAlone = true;

/**
 * A stand-in for the page's Wiktionary requests: counts them and how many run
 * at once, can hold them until the test cuts the connection, can delay them,
 * and can fail them as a dropped connection does.
 */
const FETCH_SCRIPT = `(() => {
  const orig = window.fetch.bind(window);
  const s = (window.__dict = { count: 0, words: new Set(), asked: [], running: 0, peak: 0, hold: false, fail: false, delayMs: 0, held: [] });
  window.fetch = (input, init) => {
    const url = String(input && input.url ? input.url : input);
    if (!url.includes('wiktionary.org')) return orig(input, init);
    s.count++;
    const at = url.indexOf('/page/definition/');
    if (at >= 0) s.words.add(decodeURIComponent(url.slice(at + 17).split('?')[0]));
    if (at >= 0) s.asked.push(decodeURIComponent(url.slice(at + 17).split('?')[0]));
    s.running++;
    s.peak = Math.max(s.peak, s.running);
    const done = (p) => p.finally(() => s.running--);
    if (s.fail) return done(Promise.reject(new TypeError('Failed to fetch')));
    if (s.hold) return done(new Promise((resolve, reject) => s.held.push(reject)));
    return done(new Promise((r) => setTimeout(r, s.delayMs)).then(() => orig(input, init)));
  };
  window.__cut = () => {
    s.fail = true;
    for (const reject of s.held.splice(0)) reject(new TypeError('Failed to fetch'));
  };
})();`;

/** Every notice shown, counted as it appears (a toast can come and go between two looks). */
const NOTICE_COUNTER = `(() => {
  window.__notices = [];
  new MutationObserver(() => {
    for (const el of document.querySelectorAll('.notice-toast')) {
      if (el.__counted) continue;
      el.__counted = true;
      window.__notices.push(el.textContent);
    }
  }).observe(document, { childList: true, subtree: true });
})();`;

async function openPage(ctx, size = {}) {
  const page = await ctx.newPage(size);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: FETCH_SCRIPT });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: NOTICE_COUNTER });
  await page.goto(ctx.appUrl);
  return page;
}

const popupText = (page) => page.evaluate(() => window.__e2e.popup()?.textContent.replace(/\s+/g, ' ').trim() ?? null);
const offlineNotices = (page) => page.evaluate(() => window.__notices.filter((t) => /offline/i.test(t)).length);

export async function networkCutMidLookup(ctx) {
  const page = await openPage(ctx);
  await page.openBook(ctx.books.spanish);
  await page.evaluate(() => (window.__dict.hold = true));
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the sheet' });
  // Waiting: the line has no definition yet, and no "could not reach the dictionary".
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss') !== null, { message: 'the line, waiting' });
  assert.doesNotMatch(await popupText(page), /Could not reach the dictionary|house/);
  assert.equal(await offlineNotices(page), 0);

  await page.setOffline(true);
  await page.evaluate(() => window.__cut());
  await page.waitFor(() => /Could not reach the dictionary/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the popup says it could not connect' });
  assert.ok(await page.evaluate(() => window.__e2e.button('Try again', '.hl-popup') !== null), 'Try again is offered');
  await page.waitFor(() => window.__notices.some((t) => /offline/i.test(t)), { message: 'the offline notice' });

  // A second lookup while offline: its own quiet line, no second notice.
  await page.tapOutsidePopup();
  const hablaba = await page.wordRect('hablaba', 0, { scroll: true });
  await page.longPress(hablaba.x, hablaba.y);
  await page.waitFor(() => /Could not reach the dictionary/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the second popup says it could not connect' });
  await page.settled({ atLeast: 300 });
  assert.equal(await offlineNotices(page), 1, 'offline is said once');

  // Back online: the notice goes, and Try again finds the definition.
  await page.evaluate(() => Object.assign(window.__dict, { fail: false, hold: false }));
  await page.setOffline(false);
  await page.waitFor(() => !document.querySelector('.notice-toast') || !/offline/i.test(document.querySelector('.notice-toast').textContent), {
    message: 'the offline notice is taken away',
  });
  // hablaba's low panel says what failed, with Try again on its line.
  await page.clickButton('Try again', { within: '.hl-popup' });
  await page.waitFor(() => /speak|hablar/i.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the definition after Try again' });
  assert.equal(await offlineNotices(page), 1);
}

export async function fetchAheadFillsTheCache(ctx) {
  const page = await openPage(ctx);
  await page.evaluate(() => (window.__dict.delayMs = 300));
  await page.openBook(ctx.books.spanish);
  const casa = await page.wordRect('casa', 0, { scroll: true });
  assert.ok(casa, '"casa" is on the first screen');
  // Still for 1.5 s, then two at a time; a dozen lookups at most on this page.
  await page.settled({ atLeast: 1200 });
  assert.equal(await page.evaluate(() => window.__dict.count), 0, 'nothing before the page has been still for 1.5 s');
  await page.waitFor(() => window.__dict.count > 0, { timeout: 5000, message: 'fetch-ahead starts' });
  await page.settled({ atLeast: 6000 });
  // A word is counted once however it was spelled: a name at a sentence's start ("Marta") with no entry of its own
  // is asked for again in small letters ("marta"), one word and two requests.
  const stats = await page.evaluate(() => ({ count: window.__dict.count, words: new Set([...window.__dict.words].map((w) => w.toLowerCase())).size, peak: window.__dict.peak }));
  ctx.measure('fetch-ahead | words looked up on the first page (Spanish test book, phone)', stats.words, 'words');
  ctx.measure('fetch-ahead | dictionary requests for them (a word with no entry costs two)', stats.count, 'requests');
  ctx.measure('fetch-ahead | most requests at once', stats.peak, '');
  assert.ok(stats.peak <= 2, `at most two at once (was ${stats.peak})`);
  assert.ok(stats.words <= 12, `at most 12 words on a page (was ${stats.words})`);

  // From the cache: with the network failing, the definition still shows, without placeholders.
  await page.evaluate(() => (window.__dict.fail = true));
  await page.longPress(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the popup' });
  assert.equal(await page.evaluate(() => window.__e2e.popup().querySelector('.hl-ph-line')), null, 'no placeholders for a cached word');
  assert.match(await popupText(page), /house/);
}

/** The site's switch file turns fetch-ahead off for every reader (safety epic, S16); a word the reader asks for is still looked up. */
export async function theSiteCanTurnFetchAheadOff(ctx) {
  const page = await ctx.newPage({});
  page.answerWith('/hilight/switches.json', { fetchAhead: false });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: FETCH_SCRIPT });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 4000 });
  assert.equal(await page.evaluate(() => window.__dict.count), 0, 'nothing fetched ahead after the page was still for 4 s');
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the popup' });
  await page.waitFor(() => /house/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the definition, looked up when asked for' });
}

export async function fetchAheadTargetOnASlowedPhone(ctx) {
  const page = await openPage(ctx);
  // Chrome reports the emulated slow 4G as effectiveType "3g", which "On Wi-Fi" treats as slow: the setting is Always here.
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'always'));
  await page.reload();
  await page.openBook(ctx.books.spanish);
  // "casa" is among the first words on the first screen (the chapter's title), so it is among the first looked up.
  const casa = await page.wordRect('casa', 0);
  assert.ok(casa, '"casa" is on the first screen');
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.session.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: (1.6 * 1e6) / 8, uploadThroughput: (750 * 1e3) / 8 });
  await page.evaluate(() => (window.__dict.delayMs = 800));
  // On screen, untouched, for more than five seconds; then until fetch-ahead has asked for it and the answer is in.
  await page.settled({ atLeast: 6000 });
  const askedBy6s = await page.evaluate(() => window.__dict.words.has('casa'));
  const order = await page.evaluate(() => [...window.__dict.words]);
  ctx.measure('fetch-ahead target | words asked for in the first 6 s on the slowed phone, in order', order.join(' '), '');
  ctx.measure('fetch-ahead target | "casa" asked for within 6 s', String(askedBy6s), '');
  await page.waitFor(() => window.__dict.words.has('casa'), { timeout: 30_000, message: 'fetch-ahead asks for "casa"' });
  await page.settled({ atLeast: 4000 });
  // Three presses, judged by their median as the speed budget judges every step: one press on a busy, 4x slowed
  // machine varied from 190 to 470 ms with the same work to do (a garbage collection or a late layout lands in it).
  const presses = [];
  for (let round = 0; round < 3; round++) {
    presses.push(await pressShowsCachedDefinition(page, casa));
    await closePopup(page);
    await page.settled({ atLeast: 500 });
  }
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const lifts = presses.map((press) => press.fromLift).sort((a, b) => a - b);
  const lift = lifts[1];
  ctx.measure('fetch-ahead target | long press to definition shown, slowed phone, word on screen 6 s (includes the long-press hold of 1,200 ms)', Math.round(presses[0].fromPress), 'ms');
  presses.forEach((press, i) => ctx.measure(`fetch-ahead target | the same, from the finger lifting, press ${i + 1} of 3`, press.fromLift, 'ms'));
  // What fetch-ahead decides: the definition was already on the device, so no lift asks the dictionary for it and
  // the panel never shows its waiting lines.
  for (const press of presses) {
    assert.equal(press.askedAgain, false, 'the dictionary is not asked for "casa" after the finger lifts');
    assert.equal(press.waited, false, 'the panel never waits for the definition');
  }
  // What is left is drawing the panel, which the speed budget judges for every tap on a word (on its own budget, at
  // the same 4x slower processor). The old fixed 100 ms here measured that drawing, not fetch-ahead: it held on a
  // fast Mac and failed on every cloud machine (145-363 ms) with the definition already cached.
  const budget = BUDGETS['tap a word'].frame;
  assert.ok(lift < budget, `the definition shows within the speed budget's ${budget} ms for opening a word after the finger lifts (median of ${lifts.join(', ')} ms)`);
}

/** Long-press `at` ("casa") and time, from the events themselves, how long its cached definition takes to show. */
async function pressShowsCachedDefinition(page, at) {
  await page.evaluate(() => {
    window.__shown = null;
    window.__lifted = null;
    window.__waited = false;
    // Timed from the events themselves: the test's own messages to the browser take some milliseconds each, so the
    // finger lifts a little later than the hold it was asked for.
    window.addEventListener(
      'pointerup',
      (event) => {
        window.__lifted = event.timeStamp;
        window.__askedAtLift = window.__dict.asked.length;
      },
      { capture: true, once: true },
    );
    window.addEventListener(
      'pointerdown',
      (event) => {
        const pressed = event.timeStamp;
        const step = () => {
          const p = window.__e2e.popup();
          if (p?.querySelector('.hl-popup-loading')) window.__waited = true;
          if (p && !p.querySelector('.hl-popup-loading') && /house/.test(p.textContent)) window.__shown = { fromPress: performance.now() - pressed, fromLift: performance.now() - window.__lifted };
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      },
      { capture: true, once: true },
    );
  });
  // The press itself takes the long-press time (gestures.ts, 500 ms) before the popup can open. On touch the
  // definition opens when the finger lifts (a hold that then slides opens the level ring), so the time that is the
  // app's own starts at the lift.
  await page.longPress(at.x, at.y, { ms: 1200 });
  const shown = await page.waitFor(() => window.__shown, { timeout: 20_000, message: 'the definition' });
  // Fetch-ahead goes on asking for other words on screen while the panel opens; only a request for "casa" counts.
  const { askedAgain, waited } = await page.evaluate(() => ({ askedAgain: window.__dict.asked.slice(window.__askedAtLift).includes('casa'), waited: window.__waited === true }));
  return { fromPress: Math.round(shown.fromPress), fromLift: Math.round(shown.fromLift), askedAgain, waited };
}

async function closePopup(page) {
  const close = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.panel-nav-close, .hl-popup-close')));
  await page.click(close.x, close.y);
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
}

/**
 * Learned ahead (RC4 gap, 9 Dec): once fetch-ahead has the entry of "fängt", its clause is looked at as when its panel
 * opens, so "fängt … an" wears anfangen's key and level before the reader opens it; "wartet … auf den Bus" stays.
 */
export async function separableVerbIsJoinedBeforeItIsOpened(ctx) {
  const page = await openPage(ctx);
  await page.openBook(ctx.books.german);
  const keyOf = (text) => page.evaluate((t) => window.__e2e.words(t).map((s) => s.dataset.word), text);
  assert.ok(await page.wordRect('fängt', 0, { scroll: true }), '"fängt" is on the first screen');
  await page.waitFor(() => window.__e2e.words('fängt')[0]?.dataset.word === 'anfangen', { timeout: 15000, message: 'fängt saved under anfangen without being opened' });
  assert.deepEqual(await keyOf('an'), ['anfangen'], 'its particle is part of it');
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no panel was opened');
  assert.deepEqual(await keyOf('wartet'), ['wartet'], 'wartet keeps its own key');
  assert.equal(await page.evaluate(() => window.__dict.words.has('aufwarten')), false, 'aufwarten is never asked for');
}

/**
 * A verb whose particle stands apart (RC4): "fängt" in "Die Schule fängt morgen an" opens as anfangen, its level is
 * anfangen's, and the particle shows as part of it; "wartet" in "Lena wartet auf den Bus" stays warten (no aufwarten).
 */
export async function separableVerbOpensAsTheJoinedVerb(ctx) {
  const page = await openPage(ctx);
  await page.openBook(ctx.books.german);
  const keyOf = (text) => page.evaluate((t) => window.__e2e.words(t).map((s) => s.dataset.word), text);
  const fängt = await page.wordRect('fängt', 0, { scroll: true });
  assert.ok(fängt, '"fängt" is on the first screen');
  await page.longPress(fängt.x, fängt.y);
  await page.waitFor(() => window.__e2e.words('fängt')[0]?.dataset.word === 'anfangen', { message: 'fängt saved under anfangen' });
  assert.deepEqual(await keyOf('an'), ['anfangen'], 'its particle is part of it');
  await page.waitFor(() => /to begin/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the definition of anfangen' });
  await page.waitFor(() => /fängt … an/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the verb shown with its particle' });

  // Both words show anfangen's level, which the panel's levels set.
  const levels = await page.evaluate(() => window.__e2e.levelsOf('anfangen'));
  assert.equal(levels.length, 2, 'both words carry anfangen’s level');

  const wartet = await page.wordRect('wartet', 0);
  await page.longPress(wartet.x, wartet.y);
  await page.waitFor(() => /to wait/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the definition of wartet' });
  await page.settled({ atLeast: 500 });
  assert.deepEqual(await keyOf('wartet'), ['wartet'], 'wartet keeps its own key: "auf den Bus" is a preposition with its noun');
  assert.equal(await page.evaluate(() => window.__dict.words.has('aufwarten')), false, 'aufwarten is never asked for');
}

/**
 * Waiting (motion round 8): a slow definition's "Looking up…" shows only after 0.4 s, so a quick answer flashes nothing,
 * and the definition that ends a wait the reader saw comes in with .hl-arrived (a fade, off with reduced motion).
 */
export async function aSlowDefinitionSaysLookingUpOnlyAfterAMoment(ctx) {
  const page = await openPage(ctx);
  await page.openBook(ctx.books.spanish);
  await page.evaluate(() => (window.__dict.delayMs = 1500));
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(casa.x, casa.y);
  const early = await page.waitFor(
    () => {
      const words = window.__e2e.popup()?.querySelector('.word-panel-low-gloss .hl-wait-words');
      return words && { text: words.textContent, opacity: getComputedStyle(words).opacity, delay: getComputedStyle(words).animationDelay };
    },
    { message: 'the low line' },
  );
  assert.equal(early.text, 'Looking up…');
  assert.equal(early.opacity, '0', 'not shown at first');
  assert.equal(early.delay, '0.4s', 'it waits --wait-shown before it shows');
  await page.waitFor(() => getComputedStyle(window.__e2e.popup().querySelector('.word-panel-low-gloss .hl-wait-words')).opacity === '1', { message: '"Looking up…" shows after a moment' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss')?.textContent !== 'Looking up…', { message: 'the definition', timeout: 10_000 });
  assert.ok(await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-gloss').classList.contains('hl-arrived')), 'the definition ends the seen wait with a fade');
  await page.close();
}

/**
 * Look-ahead never stands in front of the word the reader taps (red-team lag list, 21 Dec 2026): with the look-ahead
 * lookups stuck on a slow network (their answers never come), a word tapped is asked for at once, not after them.
 */
export async function aTappedWordIsNotQueuedBehindLookAhead(ctx) {
  const page = await openPage(ctx);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'always'));
  await page.reload();
  await page.openBook(ctx.books.spanish);
  await page.evaluate(() => (window.__dict.hold = true));
  await page.waitFor(() => window.__dict.running >= 2, { timeout: 20_000, message: 'look-ahead lookups on their way' });
  const stuck = await page.evaluate(() => window.__dict.running);
  // A word on screen that look-ahead has not asked for.
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.textContent.length > 3 && !window.__dict.words.has(s.textContent.toLowerCase()) && !window.__dict.words.has(s.textContent));
    return span ? { ...h.rect(span), text: span.textContent } : null;
  });
  assert.ok(word, 'a word on screen not yet looked up');
  await page.evaluate(() => (window.__tappedAt = window.__dict.asked.length));
  const tapped = Date.now();
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the panel' });
  const asked = await page.waitFor(() => window.__dict.asked.slice(window.__tappedAt).length > 0 || null, { timeout: 5000, message: 'the tapped word asked for' }).catch(() => null);
  const waited = Date.now() - tapped;
  ctx.measure('look-ahead | tapped word asked for, with look-ahead lookups stuck', waited, 'ms');
  assert.ok(asked, `"${word.text}" was not asked for while ${stuck} look-ahead lookups were stuck`);
  assert.ok(waited < 1500, `"${word.text}" was asked for ${waited} ms after the tap`);
  await page.evaluate(() => window.__cut());
}
