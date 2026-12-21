/**
 * Story 16.2: a section of about 30,000 words at phone size. Times are
 * measured in the page, from the input event (seen before the app's handlers)
 * to the frame after the change, checked on every frame,
 * and printed; each only has to stay under a generous ceiling.
 */
import assert from 'node:assert/strict';
import { LARGE_WORDS } from './fixtures/books.mjs';

/** Timed against fixed budgets: run alone, not beside other runs (run.mjs, --jobs). */
export const runsAlone = true;

const CEILING_MS = 3000;

/**
 * Start watching in the page, before the input is sent: at the next event of
 * this type (capture phase, before the app's handlers) a clock starts, and the
 * condition is checked on every frame from then on. Returns a function that
 * waits for the result: ms from the event to the frame after the condition first held.
 */
async function watch(page, type, condition, timeout = 15_000) {
  await page.evaluate(
    (t, source, limit) => {
      const check = new Function(`return (${source})();`);
      window.__measure = { done: null, error: null };
      addEventListener(
        t,
        () => {
          const start = performance.now();
          const step = () => {
            if (check()) requestAnimationFrame(() => (window.__measure.done = performance.now() - start));
            else if (performance.now() - start > limit) window.__measure.error = `not reached within ${limit} ms: ${source}`;
            else requestAnimationFrame(step);
          };
          step();
        },
        { capture: true, once: true },
      );
    },
    type,
    condition.toString(),
    timeout,
  );
  return async () => {
    const result = await page.waitFor(() => (window.__measure.done !== null || window.__measure.error !== null) && window.__measure, { timeout: timeout + 2000 });
    if (result.error) throw new Error(result.error);
    return result.done;
  };
}

export async function largeSectionTimings(ctx) {
  // "A tap on a word: Marks it": the tap measured below marks the word (a new reader's tap opens its panel).
  const page = await ctx.newPage({ gestures: 'ring' });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.large);

  // For comparison, a long press in the short first section.
  const small = await page.wordRect('casa', 0, { scroll: true });
  const smallResult = await watch(page, 'pointerdown', () => window.__e2e.popup() !== null);
  await page.longPress(small.x, small.y, { ms: 700 });
  const smallPress = await smallResult();
  const smallWords = await page.evaluate(() => window.__e2e.words().length);
  ctx.measure(`long press to popup, less the 500 ms hold, ${smallWords}-word section`, smallPress - 500);
  await page.tapOutsidePopup();

  // Choosing the big section in the contents, to its words being shown.
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  const entry = await page.buttonCenter('La parte larga', { within: '#toc-panel' });
  const showResult = await watch(page, 'click', () => window.__e2e.root().querySelector('#larga') !== null && !window.__e2e.busy() && window.__e2e.words().length > 25_000);
  await page.click(entry.x, entry.y);
  const show = await showResult();
  const words = await page.evaluate(() => window.__e2e.words().length);
  ctx.measure(`show a ${words.toLocaleString('en-US')}-word section`, show);

  const memory = await page.memory();
  ctx.measure('JS heap in use after showing it', memory.usedSize / 2 ** 20, 'MB');
  ctx.measure('DOM nodes after showing it', memory.nodes, 'nodes');

  // A long press (500 ms by design) to the popup being shown.
  const casa = await page.wordRect('casa', 3, { scroll: true });
  const pressResult = await watch(page, 'pointerdown', () => window.__e2e.popup() !== null);
  await page.longPress(casa.x, casa.y, { ms: 700 });
  const press = await pressResult();
  ctx.measure(`long press to popup, less the 500 ms hold, ${words.toLocaleString('en-US')}-word section`, press - 500);
  await page.tapOutsidePopup();

  // A tap: every "casa" in the section repainted and the counts updated.
  const occurrences = await page.evaluate(() => window.__e2e.levelsOf('casa').length);
  const tapResult = await watch(page, 'click', () => window.__e2e.levelsOf('casa').every((l) => l === '1'));
  // Measured again: the popup's sheet scrolled the word up.
  const casaNow = await page.wordRect('casa', 3);
  await page.click(casaNow.x, casaNow.y);
  const tap = await tapResult();
  ctx.measure(`tap to repaint (${occurrences} occurrences)`, tap);

  // Opening the first word on screen with Tab.
  await page.evaluate(() => document.querySelector('.epub-scroller')?.focus({ preventScroll: true }));
  const startResult = await watch(page, 'keydown', () => window.__e2e.root().querySelector('.hl-pressed') !== null && window.__e2e.popup() !== null);
  await page.key('Tab');
  const start = await startResult();
  ctx.measure('open the first word with Tab', start);

  // The same with the CPU slowed down four times, a rough stand-in for a mid-range phone (not asserted).
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.openPlace('Contents');
  await page.clickButton('Introducción', { within: '#toc-panel' });
  await page.waitFor(() => window.__e2e.root().querySelector('#larga') === null && !window.__e2e.busy(), { timeout: 15_000, message: 'back in the first section' });
  await page.openPlace('Contents');
  const slowEntry = await page.waitFor(() => window.__e2e.button('La parte larga', '#toc-panel') && window.__e2e.rect(window.__e2e.button('La parte larga', '#toc-panel')), { message: 'the contents entry' });
  const slowShowResult = await watch(page, 'click', () => window.__e2e.root().querySelector('#larga') !== null && !window.__e2e.busy() && window.__e2e.words().length > 25_000, 30_000);
  await page.click(slowEntry.x, slowEntry.y);
  ctx.measure('show it, CPU slowed 4×', await slowShowResult());
  const slowCasa = await page.wordRect('casa', 3, { scroll: true });
  const slowTapResult = await watch(page, 'click', () => window.__e2e.levelsOf('casa').every((l) => l === '2'), 30_000);
  await page.click(slowCasa.x, slowCasa.y);
  ctx.measure('tap to repaint, CPU slowed 4×', await slowTapResult());
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  assert.ok(words > LARGE_WORDS * 0.9, `the section has about ${LARGE_WORDS} words (${words})`);
  for (const [what, ms] of Object.entries({ show, press: press - 500, tap, start })) {
    assert.ok(ms < CEILING_MS, `${what} took ${Math.round(ms)} ms, over the ${CEILING_MS} ms ceiling`);
  }
}

/**
 * Sprint 23: on a phone-like processor (4× slower) the old chapter stays on
 * screen, with "Opening the chapter…" in the footline, while the 30,000-word section is read; the section then
 * shows with the words on screen marked while the rest are still being
 * marked; frames keep coming; and a reload in the middle of it comes back to
 * the same place.
 */
export async function largeSectionShowsInSlices(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.large);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.openPlace('Contents');
  const entry = await page.waitFor(() => window.__e2e.button('La parte larga', '#toc-panel') && window.__e2e.rect(window.__e2e.button('La parte larga', '#toc-panel')), { message: 'the contents entry' });
  await page.evaluate(() => {
    const seen = { frames: 0, blank: 0, waitSaidBeforeShown: false, firstShown: null, markedOnScreen: null, wordsWhenShown: null, partialSeen: false, maxGap: 0, done: false };
    window.__slices = seen;
    addEventListener('click', () => {
      let last = performance.now();
      const start = last;
      const step = () => {
        const now = performance.now();
        seen.maxGap = Math.max(seen.maxGap, now - last);
        last = now;
        seen.frames++;
        const h = window.__e2e;
        const content = h.content();
        if (!content?.textContent.trim()) seen.blank++;
        const large = h.root()?.querySelector('#larga');
        if (!large && document.querySelector('.footline-wait')?.textContent === 'Opening the chapter…') seen.waitSaidBeforeShown = true;
        if (large && seen.firstShown === null) {
          seen.firstShown = now - start;
          const word = h.root().querySelector('.hl-word');
          seen.markedOnScreen = !!word && h.inView(word, true);
          seen.wordsWhenShown = h.words().length;
        }
        if (large && h.busy() && h.words().length < 25_000) seen.partialSeen = true;
        if (large && !h.busy() && h.words().length > 25_000) seen.done = true;
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { capture: true, once: true });
  });
  await page.click(entry.x, entry.y);
  const seen = await page.waitFor(() => window.__slices.done && window.__slices, { timeout: 60_000, message: 'the large section marked' });
  ctx.measure('CPU slowed 4×: first screen of the 30,000-word section', seen.firstShown);
  ctx.measure('CPU slowed 4×: words marked when it was first shown', seen.wordsWhenShown, 'words');
  ctx.measure('CPU slowed 4×: longest gap between frames until all were marked', seen.maxGap);
  assert.equal(seen.blank, 0, 'the page was never blank: the old chapter stayed until the new one was shown');
  // The page is not dimmed (motion round 8, 1C): the footline says the chapter is opening.
  assert.ok(seen.waitSaidBeforeShown, 'the footline said the chapter was opening while it was read');
  assert.ok(seen.markedOnScreen, 'the first word on screen was marked when the section was first shown');
  assert.ok(seen.partialSeen && seen.wordsWhenShown < 25_000, `the rest was marked after the section was shown (${seen.wordsWhenShown} words at first)`);
  // Loose: about twice what it is now, so that a slow machine does not fail the run. Until 6 Dec the reading diary
  // finished the marking in one piece at its first note, a gap of 1.6 to 2.4 s; it is about 0.4 to 0.5 s since.
  assert.ok(seen.maxGap < 1000, `frames kept coming (longest gap ${Math.round(seen.maxGap)} ms)`);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  // The first screens are drawn before the rest is laid out; by the end of the marking every paragraph is.
  const unlaid = await page.evaluate(() => [...window.__e2e.content().querySelectorAll('p')].filter((p) => p.getClientRects().length === 0).length);
  assert.equal(unlaid, 0, `every paragraph is laid out once the section is marked (${unlaid} are not)`);

  // Half-way down, then a reload: the same place, though the section is marked screen first.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = (s.scrollHeight - s.clientHeight) / 2;
  });
  await page.waitFor(() => window.__e2e.firstVisible() !== null, { message: 'a word on screen' });
  await new Promise((resolve) => setTimeout(resolve, 1500));
  // The place is its first word on screen and where that word sits, not a scroll offset in pixels: pixels change when
  // the browser lays out far paragraphs later (content-visibility), the words do not.
  const place = () =>
    page.evaluate(() => {
      // The first word as the app keeps it: one more than half hidden at the top counts as above the screen.
      const words = window.__e2e.words();
      const top = window.__e2e.scroller().getBoundingClientRect().top;
      let index = words.indexOf(window.__e2e.firstVisible());
      while (index < words.length - 1) {
        const r = words[index].getBoundingClientRect();
        if (r.top + r.height / 2 > top) break;
        index++;
      }
      const word = words[index];
      return { index, text: word?.textContent, top: Math.round(word.getBoundingClientRect().top - top) };
    });
  const before = await place();
  await page.reload();
  await page.waitFor(() => window.__e2e.root()?.querySelector('#larga') && !window.__e2e.busy() && window.__e2e.words().length > 25_000, { timeout: 60_000, message: 'the large section again' });
  const after = await place();
  assert.ok(after.index === before.index && Math.abs(after.top - before.top) < 30, `the place is kept (${JSON.stringify(before)} before, ${JSON.stringify(after)} after)`);
}

/** Phrases of the test text, many of them common, saved before the section is shown (sprint C.1: chunks). */
const SAVED_PHRASES = [
  'marta vivía en', 'una casa pequeña', 'junto al río', 'cada mañana', 'la ventana', 'su hermano', 'en el taller', 'la carta',
  'de la casa', 'en silencio', 'el viento', 'la caja', 'en la', 'de la', 'y el', 'por la', 'a la', 'con una', 'no mostraba señales', 'el reloj',
];

/**
 * Sprint C.1: with 20 saved phrases, several of them common ("de la", "en la"), the 30,000-word section is
 * shown and its chunks drawn. The times are printed beside those without phrases above; only the ceiling is asserted.
 */
export async function largeSectionWithSavedPhrases(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate(async (phrases) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hilight-phrases', 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('phrases', { keyPath: ['language', 'id'] });
        store.createIndex('by_language', 'language');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('phrases', 'readwrite');
    for (const id of phrases) {
      tx.objectStore('phrases').put({ language: 'es', id, text: id, words: id.split(' '), translation: null, sentence: null, book: null, level: 1, saved: new Date().toISOString() });
    }
    await new Promise((resolve) => (tx.oncomplete = resolve));
    db.close();
  }, SAVED_PHRASES);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.large);
  // The phrases are read with the first section: its "Marta vivía en" is a chunk.
  await page.waitFor(() => window.__e2e.root()?.querySelector('.hl-chunk'), { message: 'a chunk in the first section' });

  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  const entry = await page.buttonCenter('La parte larga', { within: '#toc-panel' });
  const showResult = await watch(page, 'click', () => window.__e2e.root().querySelector('#larga') !== null && !window.__e2e.busy() && window.__e2e.words().length > 25_000);
  await page.click(entry.x, entry.y);
  const show = await showResult();
  const drawn = await page.evaluate(() => new Set([...window.__e2e.root().querySelectorAll('.hl-chunk')].map((c) => c.dataset.chunk)).size);
  ctx.measure(`show the 30,000-word section with ${SAVED_PHRASES.length} saved phrases (${drawn.toLocaleString('en-US')} chunks)`, show);
  assert.ok(drawn > 500, `the common phrases are drawn (${drawn} chunks)`);
  assert.ok(show < CEILING_MS, `showing took ${Math.round(show)} ms, over the ${CEILING_MS} ms ceiling`);

  // The same with the CPU slowed down four times: the first screen with its chunks, and all of it.
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.openPlace('Contents');
  await page.clickButton('Introducción', { within: '#toc-panel' });
  await page.waitFor(() => window.__e2e.root().querySelector('#larga') === null && !window.__e2e.busy(), { timeout: 15_000, message: 'back in the first section' });
  await page.openPlace('Contents');
  const slowEntry = await page.waitFor(() => window.__e2e.button('La parte larga', '#toc-panel') && window.__e2e.rect(window.__e2e.button('La parte larga', '#toc-panel')), { message: 'the contents entry' });
  await page.evaluate(() => {
    window.__first = null;
    addEventListener('click', () => {
      const start = performance.now();
      const step = () => {
        if (window.__e2e.root()?.querySelector('#larga') && window.__e2e.root().querySelector('.hl-chunk')) window.__first = performance.now() - start;
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { capture: true, once: true });
  });
  const slowShowResult = await watch(page, 'click', () => window.__e2e.root().querySelector('#larga') !== null && !window.__e2e.busy() && window.__e2e.words().length > 25_000, 30_000);
  await page.click(slowEntry.x, slowEntry.y);
  const slowShow = await slowShowResult();
  const first = await page.waitFor(() => window.__first !== null && window.__first, { message: 'the first screen with chunks' });
  ctx.measure('CPU slowed 4×, with the saved phrases: first screen of the section, chunks drawn', first);
  ctx.measure('CPU slowed 4×, with the saved phrases: all of it marked', slowShow);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
}

/**
 * Marking the most common word of a long section ("la", about 1,800 times in 30,000 words) at 4x slower (crash red
 * team, 21 Dec 2026). Each span whose mark changes is laid out again, and painting all of them in one go held the
 * page for 0.6 s; the spans near the screen are now painted at once and the rest a slice per frame (level-paint.ts).
 * Judged on the median of three marks (timing tests never trust one sample).
 */
const COMMON_WORD_LONGEST_MS = 350;

export async function markingTheMostCommonWordKeepsFramesComing(ctx) {
  const page = await ctx.newPage({ gestures: 'ring' });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__long = []; new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__long.push(e.duration); }).observe({ type: 'longtask', buffered: true });`,
  });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.large);
  await page.openPlace('Contents');
  await page.clickButton('La parte larga', { within: '#toc-panel' });
  await page.waitFor(() => window.__e2e.root().querySelector('#larga') !== null && !window.__e2e.busy() && window.__e2e.words().length > 25_000, { timeout: 30_000, message: 'the long section' });
  await page.settled({ atLeast: 2000 });
  const occurrences = await page.evaluate(() => window.__e2e.levelsOf('la').length);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const longest = [];
  try {
    // "la" twice (unknown to learning, then on) and "de" (about 1,100 times) once.
    for (const [i, word] of ['la', 'la', 'de'].entries()) {
      const before = await page.evaluate((w) => window.__e2e.levelsOf(w)[0], word);
      await page.evaluate(() => (window.__long = []));
      const at = await page.wordRect(word, 2, { scroll: true });
      await page.click(at.x, at.y);
      // Each tap moves the word on a level: every "la" shows the new one.
      await page.waitFor(
        (w, b) => {
          const all = window.__e2e.levelsOf(w);
          return all[0] !== b && all.every((x) => x === all[0]);
        },
        { timeout: 30_000, message: `every "${word}" marked anew (tap ${i + 1})` },
        word,
        before,
      );
      await page.settled({ atLeast: 1000 });
      longest.push(await page.evaluate(() => Math.max(0, ...window.__long)));
      if (await page.evaluate(() => window.__e2e.popup() !== null)) await page.key('Escape');
      await page.settled({ atLeast: 500 });
    }
  } finally {
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  const median = [...longest].sort((a, b) => a - b)[1];
  ctx.measure(`mark "la" (${occurrences} times) or "de", longest task at 4x slower, median of 3`, median);
  assert.ok(median <= COMMON_WORD_LONGEST_MS, `marking a word met ${occurrences} times holds the page at most ${COMMON_WORD_LONGEST_MS} ms (median ${Math.round(median)} ms of ${longest.map(Math.round)})`);
}
