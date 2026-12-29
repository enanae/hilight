/**
 * Targeted Practice (stories TP1 to TP9): a word goes on two of the reader's lists from the low word panel's Lists
 * button (icon only, beside Fix and Open in Vocabulary), a list is practised from Practice's start screen, a session
 * is made and kept, and the built-in "Most frequent Learning words" shows its first words in their highlight.
 */
import assert from 'node:assert/strict';

/**
 * The word's page has Add to a list at the end of the word's line (Ane, 14 Dec: alone on its own row under the head it
 * looked out of place). The lists open under the head, and the button stays under the finger; once the word is on a
 * list, the button says which.
 */
export async function theWordPageHasAddToAListOnTheWordsLine(ctx) {
  const page = await ctx.newPage({ width: 390, height: 812 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openWord(page, 'casa');
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-lists-button'), { message: "the word page's Lists button" });
  const head = await page.evaluate(() => {
    const button = document.querySelector('#vocab-panel .vt-word-lists-button');
    const word = document.querySelector('#vocab-panel .vt-word-word');
    const b = button.getBoundingClientRect();
    const w = word.getBoundingClientRect();
    return { text: button.textContent.trim(), sameLine: b.top < w.bottom && b.bottom > w.top, after: b.left >= w.right - 0.5 };
  });
  assert.equal(head.text, 'Add to a list');
  assert.ok(head.sameLine && head.after, 'the button sits at the end of the word\'s line');
  const before = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vt-word-lists-button')));
  await page.click(before.x, before.y);
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-head .lists-picker'), { message: 'the lists under the head' });
  const after = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vt-word-lists-button')));
  assert.ok(Math.abs(after.y - before.y) < 2 && Math.abs(after.x - before.x) < 2, `the button stays where it was pressed (${before.y} → ${after.y})`);
  await newList(page, 'Travel', '#vocab-panel');
  const named = await page.evaluate(() => {
    const button = document.querySelector('#vocab-panel .vt-word-lists-button');
    const row = document.querySelector('#vocab-panel .lists-picker-row');
    return { button: button.textContent.trim(), words: [...row.querySelectorAll('.list-words .level-mark')].map((el) => [el.textContent, el.dataset.level]) };
  });
  assert.equal(named.button, 'Travel', 'the button names the list the word is on');
  assert.deepEqual(named.words, [['casa', '0']], 'the list shows its word, in the mark of its level');
  await page.close();
}

export const knownDefects = {};

const DAY = 24 * 60 * 60 * 1000;

const putWords = (page, rows) =>
  page.evaluate(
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
    rows,
  );

async function openWord(page, text) {
  const word = await page.wordRect(text, 0, { scroll: true });
  assert.ok(word, `"${text}" is in the chapter`);
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-lists'), { message: 'the Lists button' });
}

async function newList(page, name, within = '.hl-popup') {
  await page.clickButton('+ New list', { within });
  await page.waitFor(() => document.activeElement?.classList.contains('lists-picker-field') || null, { message: 'the name field' });
  for (const key of name) await page.key(key);
  await page.clickButton('Add', { within: `${within} .lists-picker` });
  await page.waitFor(([n, place]) => [...document.querySelectorAll(`${place} .lists-picker-name`)].some((el) => el.textContent === n) || null, { message: `the list ${name}` }, [name, within]);
}

const listsHolding = (page, word) =>
  page.evaluate((w) => (JSON.parse(localStorage.getItem('hilight-word-lists') ?? '{}').es ?? []).filter((list) => list.items.includes(w)).map((list) => list.name), word);

async function openPractice(page) {
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
}

const rowNames = (page) => page.evaluate(() => [...document.querySelectorAll('.practice-sources .practice-source-name')].map((el) => el.textContent));

export async function aWordGoesOnTwoListsFromTheLowPanel(ctx) {
  for (const width of [390, 375, 320]) {
    const page = await ctx.newPage({ width, height: width === 320 ? 568 : 812 });
    await page.goto(ctx.appUrl);
    if (process.env.E2E_THEME) {
      await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
      await page.reload();
    }
    await page.openBook(ctx.books.spanish);
    await openWord(page, 'casa');
    // A round button with no word, between Fix and Open in Vocabulary (Ane, 13 Dec), inside the panel at this width.
    const row = await page.evaluate(() => {
      const popup = window.__e2e.popup();
      const box = popup.getBoundingClientRect();
      const buttons = [...popup.querySelectorAll('.word-panel-low-actions button')];
      return {
        order: buttons.map((b) => [...b.classList].find((c) => c.startsWith('word-panel-low-') && c !== 'word-panel-low-working')),
        listsText: popup.querySelector('.word-panel-low-lists').textContent.trim(),
        // Translate the sentence on one line: its words never wrap (a label that wraps is a rough edge).
        translateLines: (() => {
          const span = popup.querySelector('.word-panel-low-translate-words > span');
          const range = document.createRange();
          range.selectNodeContents(span);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        })(),
        oneRow: new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().top))).size === 1,
        inside: buttons.every((b) => {
          const r = b.getBoundingClientRect();
          return r.left >= box.left - 0.5 && r.right <= box.right + 0.5;
        }),
      };
    });
    assert.deepEqual(row.order.slice(-3), ['word-panel-low-fix', 'word-panel-low-lists', 'word-panel-low-open'], `${width} px: Fix, Lists, Open in Vocabulary`);
    assert.equal(row.listsText, '', `${width} px: Lists has no word label`);
    assert.ok(row.inside, `${width} px: the row fits in the panel`);
    assert.equal(row.translateLines, 1, `${width} px: Translate the sentence on one line`);
    if (width >= 375) assert.ok(row.oneRow, `${width} px: Translate the sentence and the three round buttons share one row`);
    const before = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.word-panel-low-lists')));
    await page.click(before.x, before.y);
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.lists-picker'), { message: 'Add to your lists' });
    // The picker opens above the row: the button stays under the finger.
    const after = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.word-panel-low-lists')));
    assert.ok(Math.abs(after.y - before.y) < 2 && Math.abs(after.x - before.x) < 2, `${width} px: Lists stays where it was pressed (${before.y} → ${after.y})`);
    await newList(page, 'Market words');
    await newList(page, 'Trip');
    assert.deepEqual(await listsHolding(page, 'casa'), ['Market words', 'Trip'], 'a new list holds the word at once');
    if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/${process.env.E2E_THEME ?? 'light'}-${width}-lists-picker.png`);
    // A tick saves at once, with no Done button.
    await page.evaluate(() => [...document.querySelectorAll('.hl-popup .lists-picker-row')].find((b) => b.textContent.includes('Trip')).click());
    assert.deepEqual(await listsHolding(page, 'casa'), ['Market words']);
    await page.evaluate(() => [...document.querySelectorAll('.hl-popup .lists-picker-row')].find((b) => b.textContent.includes('Trip')).click());
    assert.deepEqual(await listsHolding(page, 'casa'), ['Market words', 'Trip']);
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.hl-popup button')].some((b) => b.textContent.trim() === 'Done')), false, 'no Done button');
    await page.close();
  }
}

export async function aListAndAKeptSessionArePractisedFromTheStartScreen(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await putWords(page, [
    { language: 'es', word: 'casa', level: 1 },
    { language: 'es', word: 'perro', level: 1 },
    { language: 'es', word: 'mesa', level: 1 },
    { language: 'es', word: 'gato', level: 1 },
    { language: 'es', word: 'silla', level: 1 },
  ]);
  await page.evaluate((day) => {
    localStorage.setItem('hilight-word-lists', JSON.stringify({ es: [{ id: 'l1', name: 'Market words', items: ['perro', 'mesa', 'ventana'], at: 1 }] }));
    return window.__e2e.givePractice({ es: { perro: { box: 1, due: Date.now() - day } } });
  }, DAY);
  await page.reload();
  await page.waitForBook();
  await openPractice(page);
  const names = await rowNames(page);
  assert.ok(names.includes('Most frequent Learning words'), `the built-in session (${names})`);
  assert.equal(names.at(-1), 'Market words', 'each list as its own row, last');
  assert.equal(await page.evaluate(() => document.querySelector('.practice-due')), null, 'no due count on the start screen');
  // The first four words due in the Learning highlight (TP5); not again under the built-in session, which begins with the same ones.
  const samples = await page.evaluate(() => [...document.querySelectorAll('.practice-source[aria-pressed="true"] .practice-source-samples .level-mark')].map((el) => el.dataset.level));
  assert.deepEqual(samples, ['1', '1', '1', '1']);
  assert.equal(await page.evaluate(() => document.querySelector('.practice-source-own-first .practice-source-samples')), null, 'the same words are not shown twice');
  // A list shows its words in the marks of their levels, the last one added first, and gives all of them: ventana is Unknown.
  const listed = await page.evaluate(() => [...document.querySelectorAll('.practice-sources .list-words .level-mark')].map((el) => [el.textContent, el.dataset.level]));
  assert.deepEqual(listed, [['ventana', '0'], ['mesa', '1'], ['perro', '1']]);
  await page.clickButton('Market words', { within: '.practice-sources', partial: true });
  await page.clickButton('Start with 3 words', { within: '.practice' });
  await page.waitFor(() => document.querySelectorAll('.practice-dots .practice-dot').length === 3 || null, { message: 'a round of the three words on the list' });
  await page.clickButton('Practice', { within: 'dialog.modal[open], .practice-column', partial: true });
  await page.waitFor(() => document.querySelector('.practice-sources'), { message: 'back at the start screen' });
  // Words chosen on their page, kept on the start screen.
  await page.clickButton('Choose words to practise', { within: '.practice-content' });
  await page.waitFor(() => document.querySelector('.practice-make-sentence'), { message: 'the page for choosing words' });
  await page.clickButton('Newest', { within: '.practice-make-first' });
  const sentence = await page.evaluate(() => document.querySelector('.practice-make-sentence').textContent);
  assert.match(sentence, /^Practise (5|12|20|all) /);
  assert.match(sentence, /newest/);
  await page.clickButton('Save and start', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-dots .practice-dot'), { message: 'the kept session runs' });
  await page.clickButton('Practice', { within: 'dialog.modal[open], .practice-column', partial: true });
  await page.waitFor(() => document.querySelector('.practice-sources'), { message: 'back at the start screen' });
  assert.ok((await rowNames(page)).includes('Newest Learning words'), 'the session kept as a row');
  await page.close();
}
