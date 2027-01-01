/**
 * Phrases with no translation (stories PD1 to PD7), at phone size with no browser translator, so that translating
 * here needs the one-time download (the build names the on-device models): the small panel says why there is no
 * translation, with Download and Add a definition; a phrase the dictionary has gets its entry, labelled Dictionary; a
 * definition written in the box is kept as Yours when a level is picked; the word list shows what is missing with
 * Get it and "All | No translation"; Practice gives a phrase with none the sentence with a gap.
 */
import assert from 'node:assert/strict';
import { frames } from './lib/drawn-frames.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);
const NO_BROWSER_TRANSLATOR = `Object.defineProperty(globalThis, 'Translator', { value: undefined, configurable: true });`;

/** The phrase that ends with the word `last`, `count` words long, chosen with a finger drawn across it. */
async function selectPhrase(page, last, count) {
  const words = await page.evaluate(
    (f, n) => {
      const h = window.__e2e;
      const all = h.words();
      const at = all.indexOf(all.find((s) => s.textContent === f)) - n + 1;
      all[at].scrollIntoView({ block: 'center' });
      return all.slice(at, at + n).map((s) => h.rect(s));
    },
    last,
    count,
  );
  const [a, b] = [words[0], words.at(-1)];
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
  await page.touch('touchStart', [{ x: a.x, y: a.y }]);
  for (let i = 1; i <= steps; i++) {
    await wait(page, 16);
    await page.touch('touchMove', [{ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }]);
  }
  await wait(page, 16);
  await page.touch('touchEnd', []);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase sheet' });
}

/** The low line's second line, once it no longer says it is looking. */
const lowLine = (page) =>
  page.waitFor(
    () => {
      const gloss = window.__e2e.popup()?.querySelector('.word-panel-low-gloss');
      const text = gloss?.textContent ?? '';
      return text && !text.startsWith('Looking up') ? text : null;
    },
    { message: 'the low line' },
  );

/** The saved phrases of Spanish, as stored. */
const stored = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('hilight-phrases');
        open.onsuccess = () => {
          const all = open.result.transaction('phrases').objectStore('phrases').getAll();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result);
          };
        };
      }),
  );

async function openSpanish(ctx, options = {}) {
  const page = await ctx.newPage(options);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: NO_BROWSER_TRANSLATOR });
  await page.goto(ctx.appUrl);
  return page;
}

/** With "Go to the next word" turned off, a phrase's card stays after a level, so that what it says then can be read. */
async function stayAfterALevel(page) {
  await page.evaluate(() => localStorage.setItem('hilight-word-mode-move-on', 'off'));
  await page.reload();
}

async function pickLevel(page, name) {
  await page.clickButton(name, { within: '.hl-popup .level-band', partial: true });
}

/** A press aimed at Translate the sentence began a download, since Download took its place a moment later. */
export async function phoneButtonsOfAPhraseAreNotExchanged(ctx) {
  const page = await openSpanish(ctx);
  await page.openBook(ctx.books.spanish);
  const first = () => [...(window.__e2e.popup()?.querySelectorAll('.word-panel-low-actions .panel-button') ?? [])].find((button) => getComputedStyle(button).visibility !== 'hidden' && !button.closest('.word-panel-low-round'))?.textContent ?? null;
  const { seen } = await frames(page, first, () => selectPhrase(page, 'veces', 2));
  assert.deepEqual([...new Set(seen.filter(Boolean))], ['Download'], 'the first button of the row is Download from the start');
}

export async function phoneLowLineSaysWhyThereIsNoTranslation(ctx) {
  const page = await openSpanish(ctx);
  await stayAfterALevel(page);
  await page.openBook(ctx.books.spanish);
  await selectPhrase(page, 'veces', 2);
  const line = await lowLine(page);
  assert.match(line, /^Offline translation, \d+ MB$/, 'the line names what is downloaded, with the real size');
  // Whole on one line beside Ignore, on the narrowest phone (375 px), also for the other reasons and a long language
  // name: the panel keeps its height and nothing is cut.
  const fits = await page.evaluate(() => {
    const gloss = window.__e2e.popup().querySelector('.word-panel-low-gloss');
    // The app's own text node is put back after, so that the app goes on updating the line it drew.
    const nodes = [...gloss.childNodes];
    const out = {};
    for (const text of [gloss.textContent, 'Added when you are online', 'No translator for Portuguese', 'Downloading: 99%', 'Download failed. Try again.']) {
      gloss.textContent = text;
      out[text] = gloss.scrollWidth <= gloss.clientWidth;
    }
    gloss.replaceChildren(...nodes);
    return { out, title: gloss.title };
  });
  assert.deepEqual(Object.values(fits.out), [true, true, true, true, true], `each fits: ${JSON.stringify(fits.out)}`);
  assert.match(fits.title, /^There is no definition yet\. To get one, download offline translation for Spanish \(\d+ MB\)\.$/, 'the whole line is kept as its title');
  assert.equal(await page.evaluate(() => document.body.textContent.includes('Tap for the translation')), false, '"Tap for the translation" is gone');
  // Picking a level saves it at once, and the line adds what happens next.
  await pickLevel(page, 'Learning');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss')?.title.endsWith('HiLight adds it after the download.'), {
    message: 'the line after saving',
  });
  const [row] = await stored(page);
  assert.equal(row.translation, null);
  assert.equal(row.definition, undefined);
  // Download starts the download at once: the line already said its size, so nothing asks again (A-009).
  page.holdRequests('hilight-translation-models/');
  const heightBefore = await page.evaluate(() => window.__e2e.popup().getBoundingClientRect().height);
  await page.clickButton('Download', { within: '.hl-popup .phrase-low-actions' });
  // The line that named the download says how the download goes, and no second line comes under it (Ane, 18 Dec).
  await page.waitFor(() => /^Downloading/.test(window.__e2e.popup()?.querySelector('.word-panel-low-gloss')?.textContent ?? ''), {
    message: 'the download under way, in the line',
  });
  const during = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    return { hint: !!popup.querySelector('.phrase-translation .hint'), question: !!popup.querySelector('.phrase-translation .question-main'), height: popup.getBoundingClientRect().height };
  });
  assert.equal(during.question, false, 'no question');
  assert.equal(during.hint, false, 'no second line about the download');
  assert.ok(Math.abs(during.height - heightBefore) <= 1, `the panel keeps its height: ${heightBefore} -> ${during.height}`);
}

/**
 * Ane, 18 Dec (an Arabic phrase): after Download the panel said "Download needed (37 MB)" in its line and
 * "Downloading the translation: 0%" on a line of its own under it; once done, the translation came under the line,
 * which still said "Download needed". Now the line itself says how the download goes, then holds the translation.
 */
export async function phoneLineHoldsTheDownloadThenTheTranslation(ctx) {
  const page = await ctx.newPage();
  // A browser translator that needs a download, held until the test lets it finish.
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      let release;
      const released = new Promise((r) => (release = r));
      let made = false;
      window.__finishDownload = () => release();
      Object.defineProperty(globalThis, 'Translator', {
        configurable: true,
        value: {
          availability: async () => (made ? 'available' : 'downloadable'),
          create: async ({ monitor }) => {
            const target = new EventTarget();
            monitor?.(target);
            target.dispatchEvent(Object.assign(new Event('downloadprogress'), { loaded: 0.4 }));
            await released;
            made = true;
            return { translate: async (text) => 'translated: ' + text, destroy() {} };
          },
        },
      });
    })();`,
  });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await selectPhrase(page, 'veces', 2);
  assert.equal(await lowLine(page), 'Offline translation', 'the line names the download');
  const heightBefore = await page.evaluate(() => window.__e2e.popup().getBoundingClientRect().height);
  await page.clickButton('Download', { within: '.hl-popup .phrase-low-actions' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss')?.textContent === 'Downloading: 40%', { message: 'the progress, in the line' });
  const during = await page.evaluate(() => ({
    hint: !!window.__e2e.popup().querySelector('.phrase-translation .hint'),
    height: window.__e2e.popup().getBoundingClientRect().height,
  }));
  assert.equal(during.hint, false, 'no second line about the download');
  assert.ok(Math.abs(during.height - heightBefore) <= 1, `the panel keeps its height: ${heightBefore} -> ${during.height}`);
  await page.evaluate(() => window.__finishDownload());
  await page.waitFor(() => /^translated: /.test(window.__e2e.popup()?.querySelector('.word-panel-low-definition')?.textContent ?? ''), { message: 'the translation in the line' });
  const after = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    return { text: popup.textContent, under: !!popup.querySelector('.phrase-translation .sentence-translation-text') };
  });
  assert.equal(after.text.includes('Offline translation'), false, 'nothing names a download any more');
  assert.equal(after.under, false, 'the translation is not repeated under the line');
}

export async function phoneDictionaryEntryComesFirst(ctx) {
  const page = await openSpanish(ctx);
  await page.openBook(ctx.books.spanish);
  await selectPhrase(page, 'silencio', 2);
  const line = await lowLine(page);
  // The low line holds the definition only, as a word's does; where it comes from is said on the whole panel (Ane, 10 Dec).
  assert.equal(line, 'in silence, silently', 'the entry');
  await pickLevel(page, 'Unknown');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Unknown', { message: 'saved' });
  await page.settled({ atLeast: 300 });
  const [row] = await stored(page);
  assert.deepEqual(row.definition, { text: 'in silence, silently', from: 'dictionary' });
}

export async function phoneOwnDefinitionIsKeptWhenALevelIsPicked(ctx) {
  const page = await openSpanish(ctx);
  await stayAfterALevel(page);
  await page.openBook(ctx.books.spanish);
  await selectPhrase(page, 'veces', 2);
  await lowLine(page);
  const levelsBefore = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.level-band')));
  await page.clickButton('Add a definition', { within: '.hl-popup' });
  await page.waitFor(() => document.activeElement?.matches('.hl-popup .definition-box input'), { message: 'the box, with the focus' });
  // Typing in the box picks no level and moves to no other word.
  await page.session.send('Input.insertText', { text: 'twice' });
  await page.key('2');
  assert.equal(await page.evaluate(() => document.querySelector('.hl-popup .definition-box input').value), 'twice2');
  await page.evaluate(() => {
    const input = document.querySelector('.hl-popup .definition-box input');
    input.value = 'twice';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.clickButton('Done', { within: '.hl-popup' });
  assert.equal(await lowLine(page), 'twice');
  assert.equal((await stored(page)).length, 0, 'writing it saves nothing');
  const levelsAfter = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.level-band')));
  assert.ok(Math.abs(levelsAfter.y - levelsBefore.y) < 1, 'the levels stay under the finger');
  await pickLevel(page, 'Known');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Known', { message: 'saved' });
  await page.settled({ atLeast: 300 });
  const [row] = await stored(page);
  assert.deepEqual(row.definition, { text: 'twice', from: 'yours' });
}

export async function phoneOfflineSaysSo(ctx) {
  const page = await openSpanish(ctx);
  await page.openBook(ctx.books.spanish);
  await page.waitForOfflineReady();
  await page.setOffline(true);
  // The test's network answers Wiktionary even offline: the app's requests to it fail, as on a phone with no signal.
  await page.evaluate(() => {
    const fetchOnline = window.fetch;
    window.fetch = (url, options) => (String(url).includes('wiktionary.org') ? Promise.reject(new TypeError('Failed to fetch')) : fetchOnline(url, options));
  });
  try {
    await selectPhrase(page, 'carta', 2);
    // Not saved yet, so nothing is kept to be filled in later (promise A-003).
    assert.equal(await lowLine(page), 'You are offline');
    assert.equal(await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.phrase-low-actions button')].map((b) => b.textContent).join('|')), 'Add a definition');
  } finally {
    await page.setOffline(false);
  }
}

/** Saved phrases as in the studies: two with a translation, two with none. */
async function seed(page) {
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-phrases', 1);
        open.onupgradeneeded = () => {
          const store = open.result.createObjectStore('phrases', { keyPath: ['language', 'id'] });
          store.createIndex('by_language', 'language');
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('phrases', 'readwrite');
          const row = (text, translation, sentence, level, saved) => ({ language: 'es', id: text, text, words: text.split(' '), translation, sentence, book: null, level, saved });
          const s = tx.objectStore('phrases');
          s.put(row('la sal del mar', null, 'Y la sal del mar en la piel.', 0, '2026-11-30T09:00:00.000Z'));
          s.put(row('da en el clavo', 'hits the nail on the head', 'Mi abuela siempre da en el clavo.', 2, '2026-11-30T10:00:00.000Z'));
          s.put(row('a menudo', null, 'Miraba a menudo por la ventana.', 1, '2026-11-30T11:00:00.000Z'));
          s.put(row('a pesar de', 'despite, in spite of', 'Salió a pesar de la lluvia.', 1, '2026-11-30T12:00:00.000Z'));
          tx.oncomplete = () => {
            open.result.close();
            resolve(true);
          };
        };
      }),
  );
}

const listRows = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#vocab-panel .vb-item')].map((li) => ({ id: li.dataset.id, line: li.querySelector('.phrase-definition-line')?.textContent ?? li.querySelector('.vb-row-gloss')?.textContent ?? '' })),
  );

export async function wordListShowsWhatIsMissing(ctx) {
  const page = await openSpanish(ctx);
  await seed(page);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases', { within: '#vocab-panel .vt-kind' });
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-item').length === 4, { message: 'four phrases' });
  const rows = await listRows(page);
  // One line per phrase (VT9): its definition, or "No definition yet"; why, and Get it, are in No translation.
  assert.equal(rows.find((r) => r.id === 'a pesar de').line, 'despite, in spite of', 'a filled row: the definition');
  assert.equal(rows.find((r) => r.id === 'la sal del mar').line, 'No definition yet');
  // "All | No definition (2)": only the two with none, each with Get it and Add a definition.
  const filter = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-missing-filter button')].map((b) => `${b.textContent}:${b.getAttribute('aria-pressed')}`));
  assert.deepEqual(filter, ['All:true', 'No definition (2):false']);
  const before = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('No definition (2)', document.querySelector('#vocab-panel'))));
  await page.clickButton('No definition (2)', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-item').length === 2, { message: 'the two with none' });
  const after = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('No definition (2)', document.querySelector('#vocab-panel'))));
  assert.ok(Math.abs(after.x - before.x) < 1 && Math.abs(after.y - before.y) < 1, 'the pressed button stays under the finger');
  assert.match((await listRows(page)).find((r) => r.id === 'a menudo').line, /Get definitionAdd a definition$/);
  // The phrase starts clear of the row's edge, as a word does in Words, and the arrow stands at the other end.
  const margins = await page.evaluate(() =>
    [...document.querySelectorAll('#vocab-panel .vb-item')].map((li) => {
      const row = li.getBoundingClientRect();
      return { start: li.querySelector('.vb-row-word').getBoundingClientRect().left - row.left, end: row.right - li.querySelector('.vb-row-open').getBoundingClientRect().right };
    }),
  );
  for (const { start, end } of margins) assert.ok(start >= 12 && end >= 8 && end <= 24, `the row's own margins: ${start} and ${end}`);
  // Get it on a phrase the dictionary has: its entry, labelled, and the row stays in the view.
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('#vocab-panel .vb-item')].find((li) => li.dataset.id === 'a menudo');
    [...row.querySelectorAll('button')].find((b) => b.textContent === 'Get definition').click();
  });
  await page.waitFor(() => [...document.querySelectorAll('#vocab-panel .vb-item')].find((li) => li.dataset.id === 'a menudo')?.textContent.includes('Dictionary'), {
    message: 'a menudo got its entry',
  });
  assert.equal((await listRows(page)).find((r) => r.id === 'a menudo').line, 'often, frequentlyDictionary');
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel .vb-missing-filter button[aria-pressed="true"]')?.textContent), 'No definition (1)');
  // Add a definition in the row: a box, kept as Yours.
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('#vocab-panel .vb-item')].find((li) => li.dataset.id === 'la sal del mar');
    [...row.querySelectorAll('button')].find((b) => b.textContent === 'Add a definition').click();
  });
  await page.waitFor(() => document.activeElement?.matches('#vocab-panel .definition-box input'), { message: 'the box' });
  // Paste and Done stand whole beside the box: one line each, inside the row.
  const boxButtons = await page.evaluate(() => {
    const row = document.querySelector('#vocab-panel .definition-box').closest('.vb-item').getBoundingClientRect();
    return [...document.querySelectorAll('#vocab-panel .definition-box > button')].map((b) => {
      const words = document.createRange();
      words.selectNodeContents(b);
      return { text: b.textContent, lines: words.getClientRects().length, inside: b.getBoundingClientRect().right <= row.right };
    });
  });
  assert.ok(boxButtons.length > 0 && boxButtons.every((b) => b.lines === 1 && b.inside), JSON.stringify(boxButtons));
  await page.session.send('Input.insertText', { text: 'sea salt' });
  await page.key('Enter');
  await page.waitFor(() => [...document.querySelectorAll('#vocab-panel .vb-item')].find((li) => li.dataset.id === 'la sal del mar')?.textContent.includes('Yours'), {
    message: 'kept as Yours',
  });
  // Search finds a phrase by its definition, whatever its source.
  const saved = await stored(page);
  assert.deepEqual(saved.find((r) => r.id === 'la sal del mar').definition, { text: 'sea salt', from: 'yours' });
  await page.clickButton('All', { within: '#vocab-panel .vb-missing-filter' });
  await page.evaluate(() => {
    const input = document.querySelector('#vocab-panel .vocab-search');
    input.value = 'frequently';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-item').length === 1, { message: 'one found' });
  assert.equal((await listRows(page))[0].id, 'a menudo');
}

export async function practiceGivesAPhraseWithNoneItsSentenceWithAGap(ctx) {
  const page = await openSpanish(ctx);
  await seed(page);
  // Already practised once: at Remember the gap is recalled (at Recognise it comes with three phrases to pick from).
  await page.evaluate(() => window.__e2e.givePractice({ es: { 'a menudo': { box: 1, due: Date.now() - 1000, step: 1, level: 1 } } }, 'phrases'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column)'), { message: 'the practice dialog' });
  await chooseDueOrNew(page);
  await page.clickButton('Phrases', { within: '.practice' });
  await page.clickButton('Start', { within: '.practice', partial: true });
  let gap = null;
  for (let i = 0; i < 4 && !gap; i++) {
    await page.waitFor(() => document.querySelector('.practice-card'), { message: 'a card' });
    const kind = await page.evaluate(() => document.querySelector('.practice-card .practice-kind')?.textContent);
    if (kind === 'Phrase: fill in the gap') {
      // The card, and the band's button that shows the answer (GP4).
      gap = await page.evaluate(() => document.querySelector('.practice-card').textContent + document.querySelector('.practice-show').textContent);
      break;
    }
    // The answer shows first; then Knew it takes its button's place (GP4).
    await page.evaluate(() => document.querySelector('.practice-show')?.click());
    await page.clickButton('Knew it', { within: '.practice', partial: true });
    await page.settled({ atLeast: 300 });
    if (await page.evaluate(() => !!window.__e2e.button('Next', document.querySelector('.practice')))) await page.clickButton('Next', { within: '.practice' });
  }
  assert.ok(gap, 'a phrase with no definition comes up with a gap');
  assert.ok(gap.includes('Show the phrase'));
  assert.equal(await page.evaluate(() => document.querySelector('.practice-card .practice-blank')?.getAttribute('aria-label')), 'hidden phrase');
  await page.clickButton('Show the phrase', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-card')?.textContent.includes('No definition yet'), { message: 'the back' });
  const back = await page.evaluate(() => document.querySelector('.practice-card').textContent);
  assert.ok(back.includes('Get definition') && back.includes('Add a definition'), back);
  assert.ok(!back.includes('No definition was saved'));
}

/** R21 D (priya-7): a gap phrase at Recognise, one step easier than recalling it, offers three phrases for its gap. */
export async function practiceGivesAGapPhraseThreePhrasesAtRecognise(ctx) {
  const page = await openSpanish(ctx);
  await seed(page);
  // Missed last time: back at Recognise.
  await page.evaluate(() => window.__e2e.givePractice({ es: { 'a menudo': { box: 0, due: Date.now() - 1000, missed: true, step: 0, level: 1 } } }, 'phrases'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column)'), { message: 'the practice dialog' });
  await chooseDueOrNew(page);
  await page.clickButton('Phrases', { within: '.practice' });
  await page.clickButton('Start', { within: '.practice', partial: true });
  // The missed phrase comes first.
  await page.waitFor(() => document.querySelector('.practice-card .practice-kind')?.textContent === 'Phrase: fill in the gap', { message: 'the gap card' });
  const card = await page.evaluate(() => ({
    blank: document.querySelector('.practice-card .practice-blank')?.getAttribute('aria-label') ?? null,
    choices: [...document.querySelectorAll('.practice-choice .practice-choice-text')].map((c) => c.textContent),
    task: document.querySelector('.practice-task')?.textContent ?? null,
  }));
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/practice-gap-choices.png`);
  assert.equal(card.blank, 'hidden phrase');
  assert.equal(card.choices.length, 3, JSON.stringify(card));
  assert.ok(card.choices.includes('a menudo'), JSON.stringify(card));
  assert.equal(card.task, 'Pick the phrase');
  await page.clickButton('a menudo', { within: '.practice-choices', partial: true });
  await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the pick shown' });
  assert.equal(await page.evaluate(() => document.querySelector('.practice-card .practice-blank')), null, 'the phrase drops into the gap');
}

// Ane, 10 Dec ("can the saved phrases get shown here as their dictionary forms unless they're fixed expressions?"):
// the list and the phrase's page show "dar en el clavo" for "da en el clavo"; "a pesar de" has no verb and stays; the
// page's sentence keeps the words as read.
export async function savedPhrasesShowTheirDictionaryForm(ctx) {
  const page = await openSpanish(ctx, { formTables: 'real' });
  await seed(page);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases', { within: '#vocab-panel .vt-kind' });
  const shown = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#vocab-panel .vb-item')].map((li) => [li.dataset.id, li.querySelector('.vb-phrase-text')?.textContent])));
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-item[data-id="da en el clavo"] .vb-phrase-text')?.textContent === 'dar en el clavo', { message: 'dar en el clavo in the list', timeout: 15_000 });
  const rows = await shown();
  assert.equal(rows['a pesar de'], 'a pesar de', 'no verb: as read');
  assert.equal(rows['a menudo'], 'a menudo');
  await page.clickButton('dar en el clavo', { within: '#vocab-panel .vb-phrases', partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-sheet-phrase .vt-context'), { message: 'the page, with the sentences found in the book' });
  const page2 = await page.evaluate(() => ({ title: document.querySelector('#vocab-panel .vt-phrase-word').textContent, context: document.querySelector('#vocab-panel .vt-context').textContent }));
  assert.equal(page2.title, 'dar en el clavo');
  assert.match(page2.context, /da en el clavo/, 'the sentence keeps the words as read');
}

/**
 * Ane, 10 Dec: Practice asked "negó con la cabeza" as "Snagged his", a translation cut short, and the card had no way
 * to fix it. A phrase card now has the same round button as a word's after its definition: its sheet shows the
 * definition in use, and Write your own puts the reader's in its place.
 */
export async function practiceLetsTheReaderWriteTheirOwnPhraseDefinition(ctx) {
  const page = await openSpanish(ctx);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column)'), { message: 'the practice dialog' });
  await chooseDueOrNew(page);
  await page.clickButton('Phrases', { within: '.practice' });
  await page.clickButton('Start', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-card .practice-phrase')?.textContent.includes('a menudo'), { message: 'the phrase card' });
  // Before the pick its room is kept and nothing is offered: the definitions would give the answer away.
  assert.equal(await page.evaluate(() => document.querySelector('.practice-card .practice-check-button:not(.practice-check-later)')), null);
  await page.clickButton('often, frequently', { within: '.practice-choices', partial: true });
  await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the pick shown' });
  await page.clickButton('Check or fix the definition', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-definitions-sheet')?.textContent.includes('often, frequently'), { message: 'the sheet with the definition in use' });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/practice-phrase-sheet.png`);
  await page.clickButton('Write your own', { within: '.practice-definitions-sheet' });
  await page.waitFor(() => document.activeElement?.matches('.practice-definitions-sheet .definition-box input'), { message: 'the box, with the focus' });
  await page.evaluate(() => {
    const input = document.querySelector('.practice-definitions-sheet .definition-box input');
    input.value = 'gets it exactly right';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/practice-phrase-write.png`);
  await page.clickButton('Done', { within: '.practice-definitions-sheet' });
  await page.waitFor(() => !document.querySelector('.practice-definitions-sheet'), { message: 'the sheet closed' });
  await page.settled({ atLeast: 300 });
  const row = (await stored(page)).find((r) => r.id === 'a menudo');
  assert.deepEqual(row.definition, { text: 'gets it exactly right', from: 'yours' });
}
