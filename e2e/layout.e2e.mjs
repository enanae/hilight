/** Vertical Japanese (desktop size) and right-to-left Arabic (phone size). */
import assert from 'node:assert/strict';

const DESKTOP = { width: 1000, height: 700, mobile: false };

/** Turn the "Show books set top to bottom that way" setting on or off through the Settings dialog. */
async function setVerticalSetting(page, on) {
  // The header's button on the start screen; with a book open, the one under More.
  if (await page.buttonCenter('Settings', { within: '.app-header' })) await page.clickButton('Settings', { within: '.app-header' });
  else {
    await page.clickButton('More', { within: '.reader-toolbar' });
    await page.clickButton('Settings', { within: '#overflow-menu', partial: true });
  }
  const row = await page.waitFor(() => {
    const label = [...document.querySelectorAll('.modal label')].find((l) => l.textContent.includes('top to bottom'));
    // Below the reading settings: scrolled into the dialog's view before it is tapped.
    label?.scrollIntoView({ block: 'center' });
    return label ? { ...window.__e2e.rect(label), checked: label.querySelector('input').checked } : null;
  }, { message: 'the vertical text setting in Settings' });
  if (row.checked !== on) await page.click(row.x, row.y);
  await page.waitFor((want) => [...document.querySelectorAll('.modal label')].find((l) => l.textContent.includes('top to bottom')).querySelector('input').checked === want, { message: `the setting ${on ? 'on' : 'off'}` }, on);
  await page.clickButton('Close', { within: '.modal' });
  await page.waitFor(() => document.querySelector('.modal') === null, { message: 'Settings closed' });
}

/** The Japanese book with the setting on. The analyser question is answered "no" beforehand, so the browser splits the words. */
async function verticalBook(ctx) {
  const page = await ctx.newPage(DESKTOP);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  await setVerticalSetting(page, true);
  await page.openBook(ctx.books.japanese);
  await page.waitFor(() => getComputedStyle(window.__e2e.scroller()).writingMode === 'vertical-rl', { message: 'the scroller set vertical-rl' });
  return page;
}

const scrollLeft = (page) => page.evaluate(() => window.__e2e.scroller().scrollLeft);

export async function verticalJapanese(ctx) {
  const page = await verticalBook(ctx);
  const layout = await page.evaluate(() => {
    const h = window.__e2e;
    const box = h.rect(h.scroller());
    const first = h.firstVisible();
    const words = h.words();
    // The first paragraph's words: one column runs downwards, the next column is to the left.
    const p = h.content().querySelector('p');
    const inP = words.filter((s) => p.contains(s)).map((s) => h.rect(s));
    const xs = new Set(inP.map((r) => Math.round(r.x)));
    return { box, first: h.rect(first), firstText: first.textContent, columns: xs.size, down: inP[1].top > inP[0].top, wide: h.scroller().scrollWidth > box.width * 2 };
  });
  assert.ok(layout.wide, 'the text runs sideways over several screens');
  assert.ok(layout.down, 'words of a line run downwards');
  assert.ok(layout.columns >= 2, `the first paragraph spans ${layout.columns} columns`);
  assert.ok(layout.box.right - layout.first.right < 150, `the first word "${layout.firstText}" is near the right edge (${Math.round(layout.box.right - layout.first.right)} px from it)`);

  // Paging forward (the arrow that points the way the text runs) moves the view to the left.
  const before = await scrollLeft(page);
  const firstBefore = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[0]).x);
  await page.key('ArrowLeft');
  const after = await page.waitFor((b) => window.__e2e.scroller().scrollLeft < b - 100 && window.__e2e.scroller().scrollLeft, { message: 'scrolled to the left' }, before);
  const firstAfter = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[0]).x);
  assert.ok(firstAfter > firstBefore, 'the text moved right, so the view moved left');
  const width = await page.evaluate(() => window.__e2e.scroller().clientWidth);
  assert.ok(Math.abs(before - after - (width - 40)) < 5, `one screen less 40 px (moved ${before - after}, screen ${width})`);

  // A long press on a word shows its popup.
  const target = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.textContent.length >= 2);
    return { ...h.rect(span), word: span.dataset.word };
  });
  await page.longPress(target.x, target.y);
  const popup = await page.waitFor(() => {
    const p = window.__e2e.popup();
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return { label: p.getAttribute('aria-label'), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
  }, { message: 'the popup for a pressed word' });
  assert.equal(popup.label, `Definition of ${target.word}`);
  assert.ok(popup.inside, 'the popup is inside the viewport');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });

  // Switching the setting off keeps the first word on screen in view.
  const anchor = await page.evaluate(() => {
    const h = window.__e2e;
    const first = h.firstVisible();
    return { index: h.words().indexOf(first), text: first.textContent };
  });
  await setVerticalSetting(page, false);
  const kept = await page.waitFor((i) => {
    const h = window.__e2e;
    if (getComputedStyle(h.scroller()).writingMode !== 'horizontal-tb') return null;
    const span = h.words()[i];
    return { inView: h.inView(span, true), scrollTop: h.scroller().scrollTop };
  }, { message: 'horizontal again' }, anchor.index);
  assert.ok(kept.inView, `the first word on screen, "${anchor.text}" (#${anchor.index}), is still in view (scrollTop ${kept.scrollTop})`);
}

export const knownDefects = {};

export async function verticalMarginTapPagesForward(ctx) {
  const page = await verticalBook(ctx);
  const before = await scrollLeft(page);
  // Vertical columns run to the screen's edges: in the outer 8 % of the reader a tap that is not on a word pages,
  // also beside a column. A point on the left (the side the text runs towards), 4 px or more from every word and
  // within 12 px of one, between the columns.
  const found = await page.evaluate(() => {
    const h = window.__e2e;
    const box = h.scroller().getBoundingClientRect();
    const words = h.words().filter((s) => h.inView(s, true)).flatMap((s) => [...s.getClientRects()]);
    const within = (x, y, d) => words.some((r) => x > r.left - d && x < r.right + d && y > r.top - d && y < r.bottom + d);
    for (let x = box.left + 4; x < box.left + box.width * 0.08; x += 2) {
      for (let y = box.top + 20; y < box.bottom - 20; y += 4) {
        if (!within(x, y, 4) && within(x, y, 12)) return { x, y, at: (x - box.left) / box.width };
      }
    }
    return null;
  });
  assert.ok(found, 'a point in the left 8 % of the reader beside a column and off the words');
  await page.click(found.x, found.y);
  await page.waitFor((b) => window.__e2e.scroller().scrollLeft < b - 100, { timeout: 2000, message: `a tap at (${found.x.toFixed(0)}, ${found.y.toFixed(0)}), ${(found.at * 100).toFixed(1)} % from the reader's left edge, paged forward` }, before);
}

export async function rightToLeftArabic(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  const layout = await page.evaluate(() => {
    const h = window.__e2e;
    const ps = [...h.content().querySelectorAll('p')].slice(0, 4);
    return ps.map((p) => {
      const words = h.words().filter((s) => p.contains(s));
      const first = words[0].getBoundingClientRect();
      const box = p.getBoundingClientRect();
      const style = getComputedStyle(p);
      return { direction: style.direction, textAlign: style.textAlign, firstRight: first.right, pRight: box.right, firstLeft: first.left, pLeft: box.left };
    });
  });
  for (const [i, p] of layout.entries()) {
    assert.equal(p.direction, 'rtl', `paragraph ${i + 1} runs right to left`);
    assert.ok(p.pRight - p.firstRight < 3, `paragraph ${i + 1} starts at its right edge (${(p.pRight - p.firstRight).toFixed(1)} px from it)`);
  }

  const scrollTop = () => page.evaluate(() => window.__e2e.scroller().scrollTop);
  const box = await page.evaluate(() => window.__e2e.rect(window.__e2e.scroller()));
  const start = await scrollTop();
  // The right margin is the back margin here: at the top of the only chapter it does nothing.
  await page.click(box.right - 4, box.top + box.height / 2);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  assert.equal(await scrollTop(), start, 'a tap in the right margin does not page forward');
  await page.click(box.left + 4, box.top + box.height / 2);
  const after = await page.waitFor((s) => window.__e2e.scroller().scrollTop > s + 100 && window.__e2e.scroller().scrollTop, { message: 'a tap in the left margin paged forward' }, start);
  assert.ok(after > start);
}
