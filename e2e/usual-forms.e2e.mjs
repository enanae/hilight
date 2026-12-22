/**
 * A spelling that is also a rarer word of its own follows the word it usually is (src/forms/usual.ts, Ane 10 Dec:
 * "van" stayed New while "iba" was green, though the panel showed ir's definition for both). Loads the real Spanish
 * table. With E2E_SHOTS=<dir>, it leaves a picture of the page after "iba" is marked, for a before-and-after.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

/** Ane, 10 Dec: van stayed New after iba was marked. */
export async function phoneMarkingIbaMarksVanToo(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishGoes);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  await page.markWord('iba');
  await page.waitFor(() => window.__e2e.levelsOf('iba')[0] === '1', { message: 'iba learning' });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/iba-marked.png`);
  // van is ir; vino stays the noun "wine" here, as it usually is.
  await page.waitFor(() => window.__e2e.levelsOf('van')[0] === '1', { message: 'van follows ir' });
  assert.deepEqual(await page.evaluate(() => [...window.__e2e.levelsOf('Vino'), ...window.__e2e.levelsOf('vino')]), ['0', '0']);
}

export async function phoneMarkingPegarMarksPegadoToo(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishGoes);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  await page.markWord('pegar');
  await page.waitFor(() => window.__e2e.levelsOf('pegar')[0] === '1', { message: 'pegar learning' });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/pegar-marked.png`);
  // The participle, used here as an adjective, is a form of pegar.
  await page.waitFor(() => window.__e2e.levelsOf('pegado')[0] === '1', { message: 'pegado follows pegar' });
}

/**
 * Ane, 10 Dec: "rió" (an older spelling of rio, a form of reír) wore New on the page while the panel showed the level
 * she had just set. It is two steps from reír, and only the forms one step away were repainted.
 */
export async function phoneALevelSetOnRioShowsOnThePageAtOnce(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishGoes);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  const rect = await page.wordRect('rió', 0, { scroll: true });
  assert.ok(rect, '"rió" is on the page');
  // A tap opens the panel and looks the word up (rió: rio, a form of reír); then Learning is pressed there.
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /reír/.test(document.querySelector('.hl-popup')?.textContent ?? ''), { message: 'the panel names reír', timeout: 10_000 });
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  if (process.env.E2E_SHOTS) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await page.screenshot(`${process.env.E2E_SHOTS}/rio-marked.png`);
  }
  await page.waitFor(() => window.__e2e.levelsOf('rió')[0] === '1', { message: 'rió learning on the page' });
}

/**
 * Ane, 10 Dec ("what's happening to the marking?"): "aguanta" is a headword of its own in the table (a rare noun), so
 * its level is its own; the panel showed aguantar's meaning for it, so in focus it wore and set aguantar's level, and
 * the mark she gave it went the moment the panel moved on. A level given there now sticks to the spelling: it follows
 * aguantar on the page, after the panel leaves and after a reload.
 */
export async function phoneAMarkSetWhileAWordFollowsAnotherStaysOnItAfterThePanelMovesOn(ctx) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishAguanta);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  const rect = await page.wordRect('aguanta', 0, { scroll: true });
  assert.ok(rect, '"aguanta" is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.words('aguanta')[0]?.dataset.follows === 'aguantar', { message: 'aguanta follows aguantar while in focus', timeout: 10_000 });
  const learning = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('Learning', '.hl-popup')));
  await page.click(learning.x, learning.y);
  // The panel moves on to the next word: aguanta is no longer in focus.
  await page.waitFor(() => window.__e2e.words('aguanta')[0]?.dataset.follows === undefined, { message: 'the panel left aguanta' });
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('aguanta')[0]), '1', 'aguanta keeps the Learning just given');
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.levelsOf('aguanta')[0] === '1', { message: 'and after a reload', timeout: 10_000 });
}

/**
 * Ane, 10 Dec: "una mata" (a shrub; here a mop of hair) was marked, the level went to the verb matar, and Practice
 * asked the word as "to kill". The spelling read as matar (as a table's usual word does too); where the panel shows a
 * meaning of mata's own, the word in focus now follows mata itself, and a level set there makes it a word of its own.
 */
export async function phoneANounWhoseUsualWordIsAVerbKeepsItsOwnLevel(ctx) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
    // Ane's device: a level given to mata while the panel showed matar's "to kill" made the spelling read as matar.
    localStorage.setItem('hilight-read-as', JSON.stringify({ es: { mata: 'matar' } }));
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishMata);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  const rect = await page.wordRect('mata', 0, { scroll: true });
  assert.ok(rect, '"mata" is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /shrub/.test(document.querySelector('.hl-popup')?.textContent ?? ''), { message: 'the panel shows the noun', timeout: 10_000 });
  await page.waitFor(() => window.__e2e.words('mata')[0]?.dataset.follows === 'mata', { message: 'mata follows its own word while in focus' });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/mata-panel.png`);
  const learning = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('Learning', '.hl-popup')));
  await page.click(learning.x, learning.y);
  await page.waitFor(() => window.__e2e.words('mata')[0]?.dataset.follows === undefined, { message: 'the panel left mata' });
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('mata')[0]), '1', 'mata keeps the Learning just given');
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('matar')[0]), '0', 'the verb matar is not marked');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/mata-marked.png`);
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.levelsOf('mata')[0] === '1', { message: 'and after a reload', timeout: 10_000 });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('matar')[0]), '0');
}

/**
 * Ane, 10 Dec ("what happened to the mark? and why stopping on the word if it's known?"): "fuera", which she had marked,
 * showed the Known of "ser" while the panel was on it, because the panel read it as a form of ser there; Next word had
 * stopped on it as the marked word it is, and moving on it showed its own mark again. A spelling the reader has marked
 * keeps its own mark in focus too, and a level set there stays on it.
 */
export async function phoneAMarkedWordKeepsItsOwnMarkWhileThePanelShowsAnotherWord(ctx) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishAguanta);
  await page.waitForBook();
  // aguanta is marked with a level of its own (3); aguantar, whose meaning the panel shows for it, is Known.
  await page.evaluate(
    (rows) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('words', 'readwrite');
          for (const row of rows) tx.objectStore('words').put(row);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [
      { language: 'es', word: 'aguanta', level: 3 },
      { language: 'es', word: 'aguantar', level: 2 },
    ],
  );
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  await page.waitFor(() => window.__e2e.levelsOf('aguanta')[0] === '3', { message: 'aguanta wears its own mark' });
  const rect = await page.wordRect('aguanta', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /tolerate/.test(window.__e2e.popup()?.textContent ?? ''), { message: "the panel shows aguantar's meaning", timeout: 10_000 });
  await page.settled({ atLeast: 300 });
  const inFocus = await page.evaluate(() => ({ follows: window.__e2e.words('aguanta')[0].dataset.follows ?? null, level: window.__e2e.levelsOf('aguanta')[0] }));
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/marked-word-in-focus.png`);
  assert.deepEqual(inFocus, { follows: null, level: '3' }, 'in focus, aguanta keeps its own mark, not Known');
  await page.clickButton('Next word', { within: '.hl-popup' });
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('aguanta')[0]), '3', 'and after Next word');
}

/**
 * Ane, 10 Dec: "una voz baja y sibilante" was read as the verb bajar, "to go down", and the definitions offered no
 * adjective to switch to: the lookup asked only for bajar, the first form baja's page names. It now asks for both, the
 * one the table takes baja for (bajo) first, and the panel names bajo.
 */
export async function phoneAFormOfTwoWordsOffersBothTheUsualOneFirst(ctx) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishBaja);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  const rect = await page.wordRect('baja', 0, { scroll: true });
  assert.ok(rect, '"baja" is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /bajo/.test(document.querySelector('.hl-popup')?.textContent ?? ''), { message: 'the panel names bajo', timeout: 10_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/baja-panel.png`);
  assert.doesNotMatch(await page.evaluate(() => document.querySelector('.hl-popup')?.textContent ?? ''), /to go down/);
  const learning = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('Learning', '.hl-popup')));
  await page.click(learning.x, learning.y);
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('baja')[0]), '1');
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('bajar')[0]), '0', 'the verb bajar is not marked');
}

/**
 * Ane, 10 Dec: "contra las rocas" was looked up as the adjective roco, "old": rocas' page names the adjective before
 * the noun (Wiktionary puts adjectives first). The dictionary form the table of forms knows, roca, now comes first.
 */
export async function phoneAPluralNounIsReadAsTheNounNotARareAdjective(ctx) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishRocas);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  const rect = await page.wordRect('rocas', 0, { scroll: true });
  assert.ok(rect, '"rocas" is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /rock/.test(document.querySelector('.hl-popup')?.textContent ?? ''), { message: 'the panel shows "rock"', timeout: 10_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/rocas-panel.png`);
  const learning = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('Learning', '.hl-popup')));
  await page.click(learning.x, learning.y);
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('roco')[0] ?? '0'), '0', 'the adjective roco is not marked');
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('rocas')[0]), '1');
}

/** Open the book with the "los pedidos" sentence on a phone, once the Spanish table of forms is in use. */
async function openPedidos(ctx, setup = () => {}) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await setup(page);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishPedidos);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  return page;
}

/** The saved words of the device, as [word, level]. */
const savedWords = () =>
  new Promise((resolve) => {
    const open = indexedDB.open('hilight-vocab');
    open.onsuccess = () => {
      const get = open.result.transaction('words').objectStore('words').getAll();
      get.onsuccess = () => {
        open.result.close();
        resolve(get.result.map((row) => [row.word, row.level]).sort());
      };
    };
  });

/**
 * Ane, 10 Dec: "los pedidos" (orders) was practised as the verb pedir. The panel showed the noun pedido, but the
 * spelling pedido alone is usually pedir's participle, so the level could only be kept on pedir. The word in focus now
 * follows the noun, and the mark is saved on it.
 */
export async function phoneAPluralNounAfterAnArticleIsSavedAsTheNounNotTheVerb(ctx) {
  const page = await openPedidos(ctx);
  const rect = await page.wordRect('pedidos', 0, { scroll: true });
  assert.ok(rect, '"pedidos" is on the page');
  await page.click(rect.x, rect.y);
  // Since 11 Dec 2026 pedidos is the noun pedido without the panel's help: a dictionary form reached from another
  // spelling (pedido) is not walked on to the word its own spelling usually is (pedir).
  await page.waitFor(() => /order/.test(document.querySelector('.hl-popup')?.textContent ?? ''), { message: 'the panel shows "order"', timeout: 10_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/pedidos-panel.png`);
  const learning = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('Learning', '.hl-popup')));
  await page.click(learning.x, learning.y);
  await page.settled({ atLeast: 500 });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('pedidos')[0]), '1', 'pedidos shows the Learning just given');
  assert.deepEqual(await page.evaluate(savedWords), [['pedido', 1]], 'saved as the noun pedido, not the verb pedir');
}

/**
 * Words saved as the verb before that fix are moved to the noun once, where the reader looked the word up right after
 * an article; the message says so and offers Undo.
 */
export async function phoneANounSavedAsAVerbBeforeIsMovedToTheNoun(ctx) {
  // First visit: the word is looked up (its sentence and dictionary entry are kept), and nothing is saved.
  const first = await openPedidos(ctx);
  const rect = await first.wordRect('pedidos', 0, { scroll: true });
  await first.click(rect.x, rect.y);
  await first.waitFor(() => /order/.test(document.querySelector('.hl-popup')?.textContent ?? ''), { message: 'the panel shows "order"', timeout: 10_000 });
  await first.escapeOut({ message: 'panel closed' });
  // As saved before the fix: the verb pedir Learning, and the check not yet run.
  await first.evaluate(() =>
    new Promise((resolve) => {
      localStorage.removeItem('hilight-noun-readings');
      const open = indexedDB.open('hilight-vocab');
      open.onsuccess = () => {
        const tx = open.result.transaction('words', 'readwrite');
        tx.objectStore('words').put({ language: 'es', word: 'pedir', level: 1, changed: Date.now() });
        tx.oncomplete = () => {
          open.result.close();
          resolve();
        };
      };
    }),
  );
  await first.reload();
  await first.waitForBook();
  await first.waitFor(() => /now saved as the noun pedido/.test(document.body.textContent ?? ''), { message: 'the message says pedidos moved', timeout: 15_000 });
  if (process.env.E2E_SHOTS) await first.screenshot(`${process.env.E2E_SHOTS}/pedidos-moved.png`);
  assert.deepEqual(await first.evaluate(savedWords), [['pedido', 1]], 'the level moved from pedir to pedido');
  await first.waitFor(() => window.__e2e.levelsOf('pedidos')[0] === '1', { message: 'pedidos keeps its level, now on the noun' });
}

/** Open the "botas" book on a phone, once the Spanish table of forms is in use. */
async function openBotas(ctx) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishBotas);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  return page;
}

/**
 * Ane, 10 Dec: "botas con tacón alto" was read as boto, "blunt", and the definitions offered no bota to switch to. The
 * table listed the adjective boto first; the usual-words list now puts the noun bota first, counted in real text, and
 * the panel asks for all three words botas can be a form of.
 */
export async function phoneAPluralNounIsReadAsItsNounAndOffersTheOtherWords(ctx) {
  const page = await openBotas(ctx);
  const rect = await page.wordRect('botas', 0, { scroll: true });
  assert.ok(rect, '"botas" is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /boot/.test(document.querySelector('.hl-popup')?.textContent ?? ''), { message: 'the panel shows "boot"', timeout: 10_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/botas-panel.png`);
  const learning = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('Learning', '.hl-popup')));
  await page.click(learning.x, learning.y);
  await page.settled({ atLeast: 500 });
  assert.deepEqual(await page.evaluate(savedWords), [['bota', 1]], 'saved as the noun bota');
}

/** A word saved as boto before is moved to bota once, where the reader looked "botas" up; What's new says so. */
export async function phoneALevelLeftOnAnotherFormMovesToTheUsualWord(ctx) {
  const page = await openBotas(ctx);
  const rect = await page.wordRect('botas', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /boot/.test(document.querySelector('.hl-popup')?.textContent ?? ''), { message: 'the panel shows "boot"', timeout: 10_000 });
  await page.escapeOut({ message: 'panel closed' });
  await page.evaluate(() =>
    new Promise((resolve) => {
      localStorage.removeItem('hilight-left-on-another-form');
      const open = indexedDB.open('hilight-vocab');
      open.onsuccess = () => {
        const tx = open.result.transaction('words', 'readwrite');
        tx.objectStore('words').put({ language: 'es', word: 'boto', level: 1, changed: Date.now() });
        tx.oncomplete = () => {
          open.result.close();
          resolve();
        };
      };
    }),
  );
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => /now saved as bota/.test(document.body.textContent ?? ''), { message: 'the message says botas moved', timeout: 15_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/botas-moved.png`);
  assert.deepEqual(await page.evaluate(savedWords), [['bota', 1]], 'the level moved from boto to bota');
}

/**
 * In Practice the definitions sheet offers the other words the printed form can be: a word saved as boto from
 * "botas" can be put right there as bota (Ane, 10 Dec: the sheet showed only boto's definitions).
 */
export async function phonePracticeOffersTheOtherWordsAPrintedFormCanBe(ctx) {
  const page = await openBotas(ctx);
  const rect = await page.wordRect('botas', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /boot/.test(document.querySelector('.hl-popup')?.textContent ?? ''), { message: 'the panel shows "boot"', timeout: 10_000 });
  await page.escapeOut({ message: 'panel closed' });
  // As saved before: boto Learning, due at Remember; the one-off move already done.
  await page.evaluate(() =>
    new Promise((resolve) => {
      localStorage.setItem('hilight-left-on-another-form', JSON.stringify({ es: 'done' }));
      // The first visit found nothing to keep: the word is there now, as for a reader who updates.
      localStorage.removeItem('hilight-levels-kept-shown');
      void window.__e2e.givePractice({ es: { boto: { box: 1, due: 0, step: 1, level: 1 } } });
      const open = indexedDB.open('hilight-vocab');
      open.onsuccess = () => {
        const tx = open.result.transaction('words', 'readwrite');
        tx.objectStore('words').put({ language: 'es', word: 'boto', level: 1, changed: Date.now() });
        tx.oncomplete = () => {
          open.result.close();
          resolve();
        };
      };
    }),
  );
  await page.reload();
  await page.waitForBook();
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  await page.clickButton('Start with 1 word', { within: '.practice' });
  // One word is a Remember card: its definition shows on Show.
  await page.waitFor(() => document.querySelector('.practice-show:not(:disabled)'), { timeout: 15_000, message: 'the card' });
  await page.evaluate(() => document.querySelector('.practice-show').click());
  await page.clickButton('Check or fix the definition', { within: '.practice' });
  await page.waitFor(() => /Or is botas a form of another word\?/.test(document.querySelector('.practice-definitions-sheet')?.textContent ?? ''), { message: 'the other words offered' });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/botas-practice-sheet.png`);
  await page.clickButton('bota', { within: '.practice-sheet-others' });
  await page.settled({ atLeast: 500 });
  assert.deepEqual(await page.evaluate(savedWords), [['bota', 1]], 'moved from boto to bota');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/botas-practice-moved.png`);
}

const NORWEGIAN = new URL('../public/starters/nb.epub', import.meta.url).pathname;

/** As an earlier version left a Norwegian word whose Learning it had moved: saved on the other word, and the move kept under Recent changes. */
const leaveLevelMoved = (page, from, to) =>
  page.evaluate(
    (word, movedTo) =>
      new Promise((resolve) => {
        const at = Date.now() - 60_000;
        const vocab = indexedDB.open('hilight-vocab');
        vocab.onsuccess = () => {
          const tx = vocab.result.transaction('words', 'readwrite');
          tx.objectStore('words').put({ language: 'nb', word: movedTo, level: 1, changed: at });
          tx.oncomplete = () => {
            vocab.result.close();
            const changes = indexedDB.open('hilight-changes', 1);
            changes.onupgradeneeded = () => changes.result.createObjectStore('changes', { keyPath: 'id' });
            changes.onsuccess = () => {
              const put = changes.result.transaction('changes', 'readwrite');
              put.objectStore('changes').put({ id: 'joined-1', at, language: 'nb', cause: { kind: 'joined', example: { from: word, to: movedTo } }, words: [{ word, before: 1, after: 0 }] });
              put.oncomplete = () => {
                changes.result.close();
                resolve();
              };
            };
          };
        };
      }),
    from,
    to,
  );

/**
 * Ane, 11 Dec 2026: "Your saved word å is now listed under its dictionary form, åe." One-letter words were put after
 * the table's other words, as if they were names of letters, so "å" (to, before a verb) was read as the rare verb åe.
 * The word reads as itself again, and the level an earlier version moved to åe comes back to å, with a message.
 */
export async function phoneAWordWronglyJoinedUnderAnotherGetsItsLevelBack(ctx) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await leaveLevelMoved(page, 'å', 'åe');
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(NORWEGIAN, { timeout: 60_000 });
  await page.waitFor(() => performance.getEntriesByName('hilight forms nb', 'measure').length > 0, { timeout: 60_000, message: 'the Norwegian tables in use' });
  await page.waitFor(() => /“å” is a separate word again/.test(document.body.textContent ?? ''), { message: 'the message says å is back', timeout: 15_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/a-back.png`);
  assert.deepEqual(await page.evaluate(savedWords), [['å', 1]], 'the level moved back from åe to å');
}

/**
 * Ane, 22 Dec 2026: a level that HiLight moved to another word by itself when it was opened again is given back, with
 * Undo. "døra", the door, was marked; its level went from dør to dø ("dør" alone is usually "dies"), and døra had none.
 */
export async function phoneALevelMovedOnReopeningIsGivenBack(ctx) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
    localStorage.setItem('hilight-encounters', JSON.stringify({ nb: { døra: { sentence: 'Hun åpner døra.', book: 'Bok', at: Date.now() - 60_000 } } }));
  });
  await leaveLevelMoved(page, 'dør', 'dø');
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(NORWEGIAN, { timeout: 60_000 });
  await page.waitFor(() => /the level you gave “dør” to “dø” by mistake/.test(document.body.textContent ?? ''), { message: 'the message says dør has its level', timeout: 30_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/dor-back.png`);
  // Nothing says whether the reader gave dø a level too, so it keeps the one it has.
  assert.deepEqual(await page.evaluate(savedWords), [['dø', 1], ['dør', 1]]);
  // The card takes no press in its first half second (unasked.ts).
  await page.settled({ atLeast: 1800 });
  await page.clickButton('Undo', { partial: true });
  await page.waitFor(async (read) => JSON.stringify(await new Function(`return (${read})()`)()) === '[["dø",1]]', { message: 'Undo puts the levels back as they were' }, savedWords.toString());
}
