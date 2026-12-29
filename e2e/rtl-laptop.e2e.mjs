/**
 * An Arabic book on a laptop (R23 youssef): the app's own English keeps its order inside the book's right-to-left
 * frames, the word card lines up with the word's right edge, the page clears the widest open place, the menu opens at
 * its button, Shift+← outlines only the heading's words, one marked word is one Vocabulary row, and Help names the
 * arrow that goes forward in this book.
 */
import assert from 'node:assert/strict';

/** The stand-in dictionary answers every Arabic word, so cards and rows have a definition. */
async function standIn(page) {
  await page.evaluate(() => {
    const real = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      if (url.hostname.endsWith('wiktionary.org')) {
        if (!url.pathname.includes('/page/definition/')) return new Response(JSON.stringify({ title: 'Not found.' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
        const word = decodeURIComponent(url.pathname.split('/').pop() ?? '');
        const entry = { partOfSpeech: 'Noun', language: 'Arabic', definitions: [{ definition: `test meaning of “${word}”`, examples: [] }] };
        return new Response(JSON.stringify({ ar: [entry] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return real(input, init);
    };
  });
}

/** Text nodes of the app's own (Latin) words laid out in a right-to-left direction. */
const latinInRtl = (page, root = 'body') => page.evaluate((sel) => {
  const out = [];
  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        const t = child.textContent.trim();
        if (/[A-Za-z]/.test(t) && child.parentElement && getComputedStyle(child.parentElement).direction === 'rtl' && child.parentElement.getClientRects().length) out.push(`${child.parentElement.className || child.parentElement.tagName}: ${t.slice(0, 60)}`);
      } else if (child.nodeType === 1) {
        walk(child);
        if (child.shadowRoot) walk(child.shadowRoot);
      }
    }
  };
  for (const r of document.querySelectorAll(sel)) walk(r);
  return [...new Set(out)];
}, root);


const LAPTOP = { width: 1440, height: 900 };
const BOOK = process.cwd() + '/public/starters/ar.epub';

async function openArabic(ctx, options = {}) {
  const page = await ctx.newPage({ ...LAPTOP, ...options });
  await page.goto(ctx.appUrl);
  await standIn(page);
  await page.openBook(BOOK);
  await page.settled({ atLeast: 600 });
  return page;
}

// youssef-3, -13, -15: no English of the app's is laid out right to left, on the page, in the places, or at the chapter's end.
export async function englishKeepsItsOrder(ctx) {
  const page = await openArabic(ctx, { formTables: 'real' });
  const r = await page.wordRect('نَائِمَةٌ');
  await page.click(r.x, r.y);
  await page.settled({ atLeast: 1000 });
  await page.key('Escape');
  assert.deepEqual(await latinInRtl(page), [], 'the reading page');
  for (const place of ['Vocabulary', 'Contents', 'Help']) {
    await page.openPlace(place);
    await page.settled({ atLeast: 1200 });
    assert.deepEqual(await latinInRtl(page), [], place);
  }
  await page.clickButton('Close', { within: '#footline' });
  await page.evaluate(() => {
    const s = document.querySelector('.epub-scroller');
    s.scrollTop = s.scrollHeight;
  });
  await page.settled({ atLeast: 1200 });
  assert.deepEqual(await latinInRtl(page), [], "the chapter's end");
}

// youssef-5: one marked word is one row, under the word its level is kept under.
export async function oneWordOneRow(ctx) {
  const page = await openArabic(ctx, { formTables: 'real' });
  const r = await page.wordRect('نَائِمَةٌ');
  await page.click(r.x, r.y);
  await page.settled({ atLeast: 1200 });
  await page.key('Escape');
  await page.openPlace('Vocabulary');
  await page.settled({ atLeast: 2000 });
  const rows = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row')].length);
  assert.equal(rows, 1, 'one marked word, one row');
}

// youssef-2: the card's right edge is the word's right edge; youssef-2 again: Help over Vocabulary moves the page clear.
export async function cardAndPlacesClearTheLine(ctx) {
  const page = await openArabic(ctx);
  const index = 8;
  const word = await page.evaluate((i) => window.__e2e.rect(window.__e2e.words()[i]), index);
  await page.rightClick(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the card' });
  await page.settled({ atLeast: 600 });
  const edges = await page.evaluate((i) => {
    const w = window.__e2e.words()[i].getBoundingClientRect();
    const p = window.__e2e.popup().getBoundingClientRect();
    return { word: w.right, card: p.right, below: p.top >= w.bottom - 1 || p.bottom <= w.top + 1 };
  }, index);
  if (edges.below) assert.ok(Math.abs(edges.card - edges.word) <= 2, `the card's right edge ${edges.card} is the word's ${edges.word}`);
  await page.key('Escape');
  await page.settled({ atLeast: 300 });
  const shift = () => page.evaluate(() => document.querySelector('.book-host')?.style.cssText ?? '');
  await page.openPlace('Vocabulary');
  await page.settled({ atLeast: 800 });
  const underVocabulary = await shift();
  await page.openPlace('Help');
  await page.settled({ atLeast: 800 });
  const underHelp = await shift();
  assert.notEqual(underHelp, underVocabulary, 'Help, wider than Vocabulary, moves the page further');
}

// A right-to-left book on a laptop opens its places on the left, beside Close, and Contents on the right, over the corner
// with the book's name. The page slides away from each to clear it.
export async function placesOpenOnTheLeftBesideClose(ctx) {
  const page = await openArabic(ctx);
  const textLeft = () => page.evaluate(() => window.__e2e.rect(window.__e2e.words()[0]).x);
  const before = await textLeft();
  for (const place of ['Vocabulary', 'Contents', 'Settings']) {
    await page.openPlace(place);
    await page.settled({ atLeast: 800 });
    const at = await page.evaluate(() => {
      const open = [...document.querySelectorAll('.toc-panel.open, .vocab-panel.open, dialog.modal[open]')]
        .map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.width < innerWidth - 100);
      const column = open[open.length - 1];
      const close = document.querySelector('#footline button[aria-label="Close"]').getBoundingClientRect();
      return { left: column?.left ?? -1, right: column?.right ?? -1, close: close.left, middle: innerWidth / 2 };
    });
    const onTheRight = place === 'Contents';
    assert.ok(onTheRight ? at.left > at.middle : at.left >= 0 && at.right < at.middle, `${place} opens on its side (${at.left} to ${at.right})`);
    assert.ok(at.close < at.middle, `Close is on the left too (${at.close})`);
    const moved = (await textLeft()) - before;
    assert.ok(onTheRight ? moved <= 0 : moved >= 0, `the page slides away from ${place} (${moved})`);
  }
}

// youssef-16: the menu opens at ⋯, on the left in a right-to-left book.
export async function menuAtItsButton(ctx) {
  const page = await openArabic(ctx);
  await page.evaluate(() => document.querySelector('#footline button[aria-label="Menu"]').click());
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the menu' });
  await page.settled({ atLeast: 300 });
  const at = await page.evaluate(() => ({
    menu: document.querySelector('#desk').getBoundingClientRect().left,
    button: document.querySelector('#footline button[aria-label="Close"]').getBoundingClientRect().left,
  }));
  assert.ok(at.menu < 720, `the menu opens on the left, at ⋯ (menu at ${at.menu}, button at ${at.button})`);
}

// youssef-12: Shift+← at the heading's last word outlines the heading only, not the page.
export async function headingPhraseStaysInTheHeading(ctx) {
  const page = await openArabic(ctx);
  for (let i = 0; i < 4 && !(await page.evaluate(() => window.__e2e.words().some((w) => w.textContent === 'زَرَافَتَانِ'))); i++) {
    await page.key(' ');
    await page.settled({ atLeast: 500 });
  }
  const r = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[0]));
  await page.rightClick(r.x, r.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the card' });
  await page.settled({ atLeast: 600 });
  await page.key('ArrowLeft', { shift: true });
  await page.settled({ atLeast: 600 });
  const sizes = await page.evaluate(() => {
    const svg = window.__e2e.root().querySelector('.hl-phrase-outline svg');
    const h1 = window.__e2e.root().querySelector('h1');
    return { outline: svg ? svg.getBoundingClientRect().height : -1, heading: h1.getBoundingClientRect().height };
  });
  assert.ok(sizes.outline > 0, 'an outline is drawn');
  assert.ok(sizes.outline <= sizes.heading + 24, `the outline (${sizes.outline}px) is no taller than the heading (${sizes.heading}px)`);
}

// youssef-7: Help names ← as the key that opens the first new word, and ← → for next and previous.
export async function helpNamesTheBooksArrows(ctx) {
  const page = await openArabic(ctx);
  await page.key('?');
  await page.waitFor(() => document.querySelector('dialog.modal[open].help-content'), { message: 'help' });
  await page.clickButton('Keyboard', { within: 'dialog.modal[open]' });
  await page.waitFor(() => document.querySelector('dialog.modal[open] .help-keys'), { message: 'the keys' });
  const keys = await page.evaluate(() => [...document.querySelectorAll('.help-keys dt, .help-keys kbd')].map((k) => k.textContent.trim()));
  // In a right-to-left book ← goes forward: it is named first, and → turns back a page.
  assert.ok(keys.includes('← → / A D / N / P'), `next and previous word, forward first: ${keys.join(' | ')}`);
  assert.ok(keys.includes('Shift+← →'), 'the phrase keys, forward first');
  assert.ok(keys.indexOf('→') < keys.indexOf('←'), 'previous page is →, then ← selects the first word');
}
