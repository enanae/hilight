/**
 * Grammar patterns (src/phrases/grammar-patterns.ts). Ane, 12 Dec 2026: a pattern such as 〜なければならない ("must")
 * is one phrase in any of its forms, with the word it is built around tappable on its own. With E2E_SHOTS=<dir>, it
 * leaves pictures of the panel and the phrase's sheet, for a before-and-after.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

async function openWithAnalyser(ctx, book, language, options = {}) {
  const page = await ctx.newPage({ newReaderDefaults: true, ...options });
  await page.goto(ctx.appUrl);
  await page.evaluate((lang) => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
    localStorage.setItem('hilight-analysers', JSON.stringify({ [lang]: 'yes' }));
  }, language);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book, { timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress') === null, { timeout: 120_000, message: 'the language pack ready' });
  await page.waitForBook();
  return page;
}

async function closePanel(page) {
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => !window.__e2e.popup(), { message: 'the panel closed', timeout: 5_000 });
}

const panelText = (page) => page.evaluate(() => window.__e2e.popup()?.textContent ?? '');

export async function phoneAPatternsOwnWordShowsThePatternAndSavesItAsOnePhrase(ctx) {
  const page = await openWithAnalyser(ctx, ctx.books.japanesePattern, 'ja');
  // The verb the pattern is built around keeps its own meaning.
  const verb = await page.wordRect('行かなければ', 0, { scroll: true });
  await page.click(verb.x, verb.y);
  await page.waitFor(() => (window.__e2e.popup()?.textContent ?? '').length > 0, { message: 'the verb panel', timeout: 10_000 });
  assert.doesNotMatch(await panelText(page), /〜なければならない/, 'the verb shows its own word, not the pattern');
  await closePanel(page);
  const rect = await page.wordRect('ならない', 0, { scroll: true });
  assert.ok(rect, 'ならない is a word of its own, after 行かなければ');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /〜なければならない/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the panel names the pattern', timeout: 10_000 });
  assert.match(await panelText(page), /must, have to/, 'with its definition');
  await page.clickButton('Show the whole phrase', { within: '.hl-popup' });
  await page.waitFor(() => /〜なければならない/.test(window.__e2e.popup()?.textContent ?? '') && !!window.__e2e.button('Unknown', '.hl-popup'), { message: 'the sheet for the pattern', timeout: 10_000 });
  // How many times it is in the book, before it is saved (Ane, 14 Dec: a suggested pattern showed no count).
  await page.waitFor(() => /×\d/.test(document.querySelector('.hl-popup .word-panel-low-times')?.textContent ?? ''), { message: 'the count of the pattern in the book', timeout: 10_000 });
  assert.equal(await page.evaluate(() => document.querySelector('.hl-popup .word-panel-low-times')?.textContent), '×2', 'both of its forms counted');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/ja-pattern-panel.png`);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/ja-pattern-sheet.png`);
  await page.clickButton('Unknown', { within: '.hl-popup' });
  const saved = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const open = indexedDB.open('hilight-phrases');
          open.onsuccess = () => {
            const db = open.result;
            const store = db.transaction(db.objectStoreNames[0]).objectStore(db.objectStoreNames[0]);
            const all = store.getAll();
            all.onsuccess = () => resolve(all.result.map((row) => [row.text, row.id]));
          };
          open.onerror = () => resolve([]);
        }),
    );
  let rows = [];
  for (let tries = 0; tries < 20 && rows.length === 0; tries++) {
    rows = await saved();
    if (rows.length === 0) await new Promise((r) => setTimeout(r, 200));
  }
  assert.deepEqual(rows, [['〜なければならない', '〜なければ なる']], 'saved once, under the pattern');
  // Its other form in the next sentence is the same phrase, with the level just picked.
  await closePanel(page);
  const second = await page.wordRect('なりませんでした', 0, { scroll: true });
  assert.ok(second, 'なりませんでした is a word of its own');
  await page.click(second.x, second.y);
  await page.waitFor(() => /〜なければならない/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the other form names the pattern', timeout: 10_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/ja-pattern-drawn.png`);
  // Saved, it is drawn on the page as a phrase is, with its level, in both of its forms.
  const drawn = await page.evaluate(() => [...window.__e2e.words('ならない'), ...window.__e2e.words('なりませんでした')].map((w) => w.closest('.hl-chunk')?.dataset.level ?? null));
  assert.deepEqual(drawn, ['0', '0'], 'both forms are drawn with the level picked');
}

export async function phoneAChinesePatternAroundAVerbShowsThePattern(ctx) {
  const page = await openWithAnalyser(ctx, ctx.books.chinesePattern, 'zh');
  const rect = await page.wordRect('了', 0, { scroll: true });
  assert.ok(rect, '了 is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /要……了/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the panel names 要……了', timeout: 10_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/zh-pattern-panel.png`);
}

export async function phoneALongPatternStaysInViewWithItsWordsOnRowsOfTheirOwn(ctx) {
  // Ane, 17 Dec 2026: 趁……的時候 low on the page. The panel hid most of the phrase, and its words' rows ran together
  // ("hippopotamus從 from"), with Show the whole phrase on top of the last one.
  const page = await openWithAnalyser(ctx, ctx.books.chineseWhile, 'zh');
  const rect = await page.wordRect('趁', 0, { scroll: true });
  assert.ok(rect, '趁 is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /趁……的時候/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the panel names 趁……的時候', timeout: 10_000 });
  await page.waitFor(() => !/Looking up/.test(document.querySelector('.hl-popup')?.textContent ?? ''), { message: 'every word looked up', timeout: 15_000 });
  await new Promise((resolve) => setTimeout(resolve, 800));
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/zh-while-panel.png`);
  const layout = await page.evaluate(() => {
    const popup = document.querySelector('.hl-popup');
    const top = popup.getBoundingClientRect().top;
    const words = ['趁', '的', '時候'].map((w) => window.__e2e.words(w).find((span) => span.closest('.hl-chunk')) ?? window.__e2e.words(w)[0]);
    const phraseBottom = Math.max(...window.__e2e.words('時候').map((span) => span.getBoundingClientRect().bottom).filter((b) => b > 0 && b < innerHeight + 400));
    const box = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, text: el.textContent }; };
    const list = popup.querySelector('.word-panel-low-slots');
    // The rows in sight in their box, then what comes under the box.
    const inSight = [...popup.querySelectorAll('.word-panel-low-slot')].map(box).filter((r) => r.bottom > list.getBoundingClientRect().top + 1 && r.top < list.getBoundingClientRect().bottom - 1);
    const rows = [...inSight, { ...box(list), text: 'the rows\' box' }, box(popup.querySelector('.word-panel-low-phrase-button'))].slice(0);
    return { top, phraseTop: words[0]?.getBoundingClientRect().top, phraseBottom, rows };
  });
  const [boxRow, button] = layout.rows.slice(-2);
  assert.ok(button.top >= boxRow.bottom - 1, `Show the whole phrase is under the rows (${JSON.stringify(layout.rows)})`);
  for (let k = 1; k < layout.rows.length - 2; k++) {
    assert.ok(layout.rows[k].top >= layout.rows[k - 1].bottom - 1, `"${layout.rows[k].text}" starts under "${layout.rows[k - 1].text}" (${JSON.stringify(layout.rows)})`);
  }
  assert.ok(layout.phraseTop >= 0 && layout.phraseBottom <= layout.top, `the whole phrase is above the panel (${JSON.stringify(layout)})`);
}

export async function phoneAPatternsSheetGivesTheDefinitionOfTheWordItIsBuiltAround(ctx) {
  await slotWordDefined(ctx, 'phone');
}

export async function laptopAPatternsCardGivesTheDefinitionOfTheWordItIsBuiltAround(ctx) {
  await slotWordDefined(ctx, 'laptop');
}

async function slotWordDefined(ctx, device) {
  // Ane, 13 Dec: "tratar de + infinitive, try to" did not say what "mantener" in "tratando de mantener" means.
  const page = await openWithAnalyser(ctx, ctx.books.spanishTratarDe, 'es', { formTables: 'real', ...(device === 'laptop' && { width: 1280, height: 800, mobile: false }) });
  const rect = await page.wordRect('tratando', 0, { scroll: true });
  // A laptop click marks the word; a long press opens its card, as a tap opens the phone's panel.
  if (device === 'laptop') await page.longPress(rect.x, rect.y);
  else await page.click(rect.x, rect.y);
  await page.waitFor(() => /tratar de \+ infinitive/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the panel names the pattern', timeout: 10_000 });
  await page.clickButton('Show the whole phrase', { within: '.hl-popup' });
  await page.waitFor(() => !!document.querySelector('.hl-popup .word-panel-low-slot'), { message: 'the sheet for the pattern, with its word', timeout: 10_000 });
  await page.waitFor(() => !/Looking up/.test(document.querySelector('.hl-popup .word-panel-low-slot')?.textContent ?? 'Looking up'), { message: 'the word looked up', timeout: 10_000 });
  const slot = await page.evaluate(() => document.querySelector('.hl-popup .word-panel-low-slot')?.textContent ?? '');
  assert.match(slot, /^pasar/, 'the word the pattern is built around, by its dictionary form');
  assert.match(slot, /pass/, 'with its own definition');
  assert.match(await panelText(page), /try to/, 'under the pattern and its definition');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/es-pattern-${device}.png`);
}

export async function phoneAWordOfAPatternGivesTheDefinitionOfTheWordItIsBuiltAround(ctx) {
  // Ane, 13 Dec: "comenzó" in "comenzó a empujar" was named "empezar a + infinitive", and "empujar" was not defined.
  const page = await openWithAnalyser(ctx, ctx.books.spanishVolverA, 'es', { formTables: 'real' });
  const rect = await page.wordRect('comenzó', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => /comenzar a \+ infinitive/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the panel names the verb read', timeout: 10_000 });
  await page.waitFor(() => !/Looking up/.test(document.querySelector('.hl-popup .word-panel-low-slot')?.textContent ?? 'Looking up'), { message: 'the word it is built around, looked up', timeout: 10_000 });
  const slot = await page.evaluate(() => document.querySelector('.hl-popup .word-panel-low-slot')?.textContent ?? '');
  assert.match(slot, /^pasar/, 'the word the pattern is built around, by its dictionary form');
  assert.match(slot, /pass/, 'with its own definition');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/es-pattern-word-phone.png`);
}

export async function laptopWordsPickedInsideAPatternAreThePatternWithAllItsWords(ctx) {
  // Ane, 13 Dec: "vuelto a perder", picked by a drag, was a phrase of its own ("lost again"), and "he" was left out.
  const page = await openWithAnalyser(ctx, ctx.books.spanishVolverA, 'es', { formTables: 'real', width: 1280, height: 800, mobile: false });
  // A word looked up first, so that the book's form tables have arrived, as they have long before a reader's drag.
  const tapped = await page.wordRect('comenzó', 0, { scroll: true });
  await page.longPress(tapped.x, tapped.y);
  await page.waitFor(() => /comenzar a \+ infinitive/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the card names the pattern', timeout: 10_000 });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the card closed', timeout: 5_000 });
  const from = await page.wordRect('vuelto', 0, { scroll: true });
  const to = await page.wordRect('perder', 0);
  await page.mouse('mouseMoved', from.x, from.y);
  await page.mouse('mousePressed', from.x, from.y, { button: 'left', buttons: 1, clickCount: 1 });
  for (let k = 1; k <= 12; k++) {
    await new Promise((done) => setTimeout(done, 16));
    await page.mouse('mouseMoved', from.x + ((to.x - from.x) * k) / 12, from.y + ((to.y - from.y) * k) / 12, { button: 'left', buttons: 1 });
  }
  await page.mouse('mouseReleased', to.x, to.y, { button: 'left', buttons: 0, clickCount: 1 });
  await page.waitFor(() => /volver a \+ infinitive/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the sheet names the pattern', timeout: 10_000 });
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), 'Phrase: volver a + infinitive');
  const picked = await page.evaluate(() => {
    const roots = [document, ...[...document.querySelectorAll('*')].map((element) => element.shadowRoot).filter(Boolean)];
    return roots.flatMap((root) => [...root.querySelectorAll('.hl-phrase')].map((span) => span.textContent)).join(' ');
  });
  assert.equal(picked, 'he vuelto a perder', 'all of the pattern\'s words, haber of the compound tense too');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/es-pattern-picked-laptop.png`);
}
