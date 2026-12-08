/** Vertical Japanese (desktop size), right-to-left Arabic (phone size) and the sizes between the phone and the desktop. */
import assert from 'node:assert/strict';

const DESKTOP = { width: 1000, height: 700, mobile: false };

/** Story V4: the open book read down the columns (on) or across (off), chosen in the Text sheet's Direction row. */
async function setDirection(page, on) {
  await page.openDesk();
  await page.clickButton('Text', { within: '#desk' });
  await page.waitFor(() => document.querySelector('.text-sheet.open .direction-choice'), { message: 'the Direction row' });
  const value = on ? 'down' : 'across';
  await page.evaluate((v) => document.querySelector(`.direction-choice input[value="${v}"]`).click(), value);
  await page.waitFor((v) => Object.values(JSON.parse(localStorage.getItem('hilight-book-directions') ?? '{}')).includes(v), { message: `the book read ${value}` }, value);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.text-sheet.open'), { message: 'the Text sheet closed' });
}

/** The Japanese book, read down its columns as it was made (story V4). The analyser question is answered "no" beforehand, so the browser splits the words. */
async function verticalBook(ctx, size = DESKTOP) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  // The bottom bar shows how much is known only when turned on (story PG1).
  await page.evaluate(() => localStorage.setItem('hilight-bottom-bar-known', 'show'));
  await page.reload();
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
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

  // Paging forward (Space; the arrow that points the way the text runs opens the first word since seam fix Q5) moves
  // the view to the left.
  const before = await scrollLeft(page);
  const firstBefore = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[0]).x);
  await page.key(' ');
  const after = await page.waitFor((b) => window.__e2e.scroller().scrollLeft < b - 100 && window.__e2e.scroller().scrollLeft, { message: 'scrolled to the left' }, before);
  const firstAfter = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[0]).x);
  assert.ok(firstAfter > firstBefore, 'the text moved right, so the view moved left');
  const width = await page.evaluate(() => window.__e2e.scroller().clientWidth);
  assert.ok(Math.abs(before - after - (width - 40)) < 5, `one screen less 40 px (moved ${before - after}, screen ${width})`);

  // A long press on a word shows its popup.
  const target = await page.evaluate(() => {
    const h = window.__e2e;
    // A word with a box of its own: one broken across two columns has an empty box, and a press at its middle lands between them.
    const span = h.words().find((s) => h.inView(s) && s.textContent.length >= 2 && s.getClientRects().length === 1 && h.rect(s).height > 0);
    return { ...h.rect(span), word: span.dataset.word };
  });
  await page.longPress(target.x, target.y);
  const popup = await page.waitFor(() => {
    const p = window.__e2e.popup();
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return { label: window.__e2e.labelOf(p), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
  }, { message: 'the popup for a pressed word' });
  assert.equal(popup.label, `Definition of ${target.word}`);
  assert.ok(popup.inside, 'the popup is inside the viewport');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });

  // Choosing Across for the book keeps the first word on screen in view: the first word at least half on screen, as the
  // reader takes it (a sliver of the column before, left by paging's 40 px overlap, is not the place).
  const anchor = await page.evaluate(() => {
    const h = window.__e2e;
    const right = h.rect(h.scroller()).right;
    const first = h.words().find((s) => {
      const r = h.rect(s);
      return r.width > 0 && r.left + r.width / 2 < right && h.inView(s, true);
    });
    return { index: h.words().indexOf(first), text: first.textContent };
  });
  await setDirection(page, false);
  const kept = await page.waitFor((i) => {
    const h = window.__e2e;
    if (getComputedStyle(h.scroller()).writingMode !== 'horizontal-tb') return null;
    const span = h.words()[i];
    return { inView: h.inView(span, true), scrollTop: h.scroller().scrollTop };
  }, { message: 'horizontal again' }, anchor.index);
  assert.ok(kept.inView, `the first word on screen, "${anchor.text}" (#${anchor.index}), is still in view (scrollTop ${kept.scrollTop})`);
}

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };

/** Where a word's box and the panel's stand, and what the footline's button says. */
const besideState = (page, index) =>
  page.evaluate((i) => {
    const h = window.__e2e;
    const panel = document.querySelector('.hl-popup[role="dialog"]');
    const r = (el) => el && el.getBoundingClientRect().toJSON();
    return { word: r(h.words()[i]), panel: r(panel), side: panel?.classList.contains('hl-popup-side') ?? false, footline: document.querySelector('#btn-desk')?.getAttribute('aria-label'), scrollLeft: h.scroller().scrollLeft };
  }, index);

/**
 * Story V1: in vertical text on a phone the word panel stands on the right, from below the book's name to above the
 * footline, over the columns already read; a word under it is scrolled back just clear of it, and the footline's
 * button reads Close and closes it without opening the desk.
 */
export async function phoneVerticalPanelBesideTheColumns(ctx) {
  const page = await verticalBook(ctx, PHONE);
  await page.waitFor(() => window.__e2e.scroller().scrollWidth > window.__e2e.scroller().clientWidth * 2, { message: 'columns laid out' });
  // Story V2: the footline's bar fills from the right, the way the book goes (drawn once the book is scanned).
  await page.waitFor(() => document.querySelector('.footline-bar'), { timeout: 30_000, message: 'the book scanned' });
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.footline-bar')).direction), 'rtl');
  // Story V3: an unknown word's line is 2 px wide, on the left of the column.
  const line = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => s.dataset.level === '0' && s.dataset.name === undefined && s.dataset.grammar === undefined);
    const style = getComputedStyle(span);
    return { size: style.backgroundSize.split(',')[0].trim(), at: style.backgroundPosition.split(',')[0].trim() };
  });
  assert.ok(line.size.startsWith('2px'), `the line is 2 px wide (${line.size})`);
  assert.ok(line.at.startsWith('0px') || line.at.startsWith('0%'), `on the column's left (${line.at})`);
  // Forward far enough that a column at the page's right edge can go back clear of a 190 px panel; with less room
  // the panel goes on the left instead (revealBeside in DefinitionPopup.tsx).
  await page.evaluate(() => (window.__e2e.scroller().scrollLeft = -300));
  // A word on the right, which the panel would cover, inside the page: the page has a margin on each side, and a
  // word past it is clipped and cannot be pressed.
  const index = await page.evaluate(() => {
    const h = window.__e2e;
    const page = h.scroller().getBoundingClientRect();
    const words = h.words();
    return words.findIndex((s) => {
      const r = s.getBoundingClientRect();
      return r.left > 220 && r.right < page.right && r.top > 120 && r.bottom < 600 && s.dataset.word;
    });
  });
  assert.ok(index >= 0, 'a word on the right of the screen');
  const word = await besideState(page, index);
  // A hold opens the panel (a tap may mark the word, by the tests' settings).
  await page.longPress(word.word.left + word.word.width / 2, word.word.top + word.word.height / 2);
  await page.waitFor(() => document.querySelector('.hl-popup-side'), { message: 'the panel beside the columns' });
  await page.waitFor((i) => {
    const w = window.__e2e.words()[i].getBoundingClientRect();
    return w.right <= document.querySelector('.hl-popup-side').getBoundingClientRect().left;
  }, { message: 'the word moved clear of the panel' }, index);
  const open = await besideState(page, index);
  assert.equal(Math.round(open.panel.right), 375, 'on the right edge');
  assert.equal(Math.round(open.panel.width), 190, '190 px wide');
  const head = await page.evaluate(() => document.querySelector('.running-head-title').getBoundingClientRect().bottom);
  const foot = await page.evaluate(() => document.querySelector('#footline .footline-row').getBoundingClientRect().top);
  assert.ok(Math.abs(open.panel.top - head) <= 1 && Math.abs(open.panel.bottom - foot) <= 1, `between the bars (${open.panel.top}-${open.panel.bottom}, bars ${head} and ${foot})`);
  // The least scroll (design rule 1): the column ends 8 px before the panel.
  assert.ok(open.panel.left - open.word.right <= 9, `moved no more than needed (gap ${open.panel.left - open.word.right})`);
  assert.equal(open.footline, 'Close');
  // The arrows point the way the text runs: next on the left.
  const arrows = await page.evaluate(() => [...document.querySelectorAll('.hl-popup-side .panel-nav-arrow')].map((b) => b.getAttribute('aria-label')));
  assert.deepEqual(arrows, ['Next word', 'Previous word']);
  // Every tab's word whole, in the narrow panel too (finished edges): the tabs wrap rather than cut "Co…".
  const cut = await page.evaluate(() => [...document.querySelectorAll('.hl-popup-side .place-tab-label')].filter((l) => l.scrollWidth > l.clientWidth + 1).map((l) => l.textContent));
  assert.deepEqual(cut, [], `no tab name cut (${cut.join(', ')})`);
  await page.clickButton('Close', { within: '#footline' });
  await page.waitFor(() => !document.querySelector('.hl-popup[role="dialog"]'), { message: 'the panel closed' });
  await page.waitFor(() => document.querySelector('#btn-desk').getAttribute('aria-label') === 'Menu' && !document.querySelector('#desk'), { message: 'the desk stays shut' });
}

/** Story V5 (Ane's 5B): on a computer one block of about 16 columns in the middle of the window; Contents steps it left. */
export async function desktopVerticalTextIsOneBlockInTheMiddle(ctx) {
  const page = await verticalBook(ctx, { width: 1280, height: 800, mobile: false });
  const block = () =>
    page.evaluate(() => {
      const scroller = window.__e2e.scroller();
      const box = scroller.getBoundingClientRect();
      const column = parseFloat(getComputedStyle(window.__e2e.content()).lineHeight);
      return { left: box.left, right: box.right, window: document.documentElement.clientWidth, columns: box.width / column };
    });
  const shut = await block();
  assert.ok(Math.abs(shut.left - (shut.window - shut.right)) <= 1, `the block is in the middle (${shut.left} px left, ${shut.window - shut.right} px right)`);
  assert.ok(Math.abs(shut.columns - 16) < 0.5, `the block is 16 columns wide (${shut.columns.toFixed(1)})`);

  await page.key('t');
  await page.waitFor(() => document.querySelector('.toc-panel.open'), { message: 'Contents open' });
  const open = await page.waitFor(
    () => {
      const box = window.__e2e.scroller().getBoundingClientRect();
      const column = document.querySelector('.toc-panel.open').getBoundingClientRect();
      return box.right <= column.left && !window.__e2e.scroller().getAnimations().length && { right: box.right, column: column.left };
    },
    { message: 'the block stepped left of the column' },
  );
  assert.ok(open.right <= open.column, `the block ends at ${open.right}, the column starts at ${open.column}`);
  const host = await page.evaluate(() => getComputedStyle(window.__e2e.scroller().querySelector('.book-host')).translate);
  assert.equal(host, 'none', 'the page in the block does not move as well');

  await page.key('Escape');
  await page.waitFor((left) => Math.abs(window.__e2e.scroller().getBoundingClientRect().left - left) < 1, { message: 'the block back in the middle' }, shut.left);
}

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

// ─── Sizes between the phone and the desktop (story 23.7) ──────────────

const SIX_LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 4, name: 'Almost there', color: 'blue', style: 'highlight' },
  { id: 5, name: 'Tricky', color: 'red', style: 'underline' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

/**
 * In the page: whether a bar's controls stay inside its row. A bar must not scroll sideways, none of its buttons may
 * stand beyond the window's edges, and no two may overlap. Returns the complaints, empty when all is well.
 */
function barProblems(selector, controls) {
  const bar = document.querySelector(selector);
  const problems = [];
  if (bar.scrollWidth > bar.clientWidth + 1) problems.push(`scrolls sideways by ${bar.scrollWidth - bar.clientWidth} px`);
  const boxes = [...bar.querySelectorAll(controls)].map((el) => ({ name: (el.getAttribute('aria-label') || el.textContent || el.className).trim().slice(0, 24), r: el.getBoundingClientRect() })).filter((b) => b.r.width > 0 && b.r.height > 0);
  for (const b of boxes) if (b.r.left < -1 || b.r.right > innerWidth + 1) problems.push(`"${b.name}" reaches past the window (${Math.round(b.r.left)} to ${Math.round(b.r.right)} of ${innerWidth})`);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].r;
      const b = boxes[j].r;
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) problems.push(`"${boxes[i].name}" and "${boxes[j].name}" overlap`);
    }
  }
  return problems;
}
const HEAD_PARTS = '.running-head-name';
const FOOT_PARTS = '.footline-place, .footline-bar, .footline-end';

async function assertBars(page, where) {
  const head = await page.evaluate(barProblems, '.running-head', HEAD_PARTS);
  assert.deepEqual(head, [], `${where}: the book's name fits its line`);
  const foot = await page.evaluate(barProblems, '#footline .footline-row', FOOT_PARTS);
  assert.deepEqual(foot, [], `${where}: the footline fits its line`);
}

/** The book's name and the footline fit, a dialog's close button is on screen, and the definition leaves a third of the page. */
export async function sizesBetweenPhoneAndDesktop(ctx) {
  for (const size of [{ width: 667, height: 375, mobile: true }, { width: 768, height: 1024, mobile: true }]) {
    for (const levels of [3, 6]) {
      const where = `${size.width} × ${size.height}, ${levels} levels`;
      const page = await ctx.newPage(size);
      await page.goto(ctx.appUrl);
      if (levels === 6) {
        await page.evaluate((json) => localStorage.setItem('hilight-levels', json), JSON.stringify(SIX_LEVELS));
        await page.reload();
      }
      await page.waitFor(() => window.__e2e.button('Open an epub'), { message: 'the start screen' });
      await page.openBook(ctx.books.spanish);
      await assertBars(page, `${where}, reading`);

      // The word-by-word mode, started from Review: the bars are as when reading, and the popup's moves fit it.
      await page.startStepping();
      await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-moves'), { message: 'the mode on, with its moves' });
      await assertBars(page, `${where}, word by word`);
      const moves = await page.evaluate(() => {
        const popup = window.__e2e.popup().getBoundingClientRect();
        return [...document.querySelectorAll('.hl-popup-moves button')].filter((b) => {
          const r = b.getBoundingClientRect();
          return r.left < popup.left - 1 || r.right > popup.right + 1 || r.width === 0;
        }).map((b) => b.textContent);
      });
      assert.deepEqual(moves, [], `${where}: the popup's moves are inside it`);
      await page.clickButton('Close', { within: '.hl-popup' });
      if (levels === 6) {
        await page.evaluate(() => localStorage.removeItem('hilight-levels'));
        await page.close();
        continue;
      }

      // A dialog's close button, and the dialog itself, are inside the window.
      for (const name of ['Settings', 'Help']) {
        await page.openPlace(name);
        const dialog = await page.waitFor(() => {
          const modal = document.querySelector('.modal[open]');
          if (!modal) return null;
          // Its Close: in the frame's last row, or in the column on a wider screen the footline's (round E).
          const own = modal.querySelector('.frame-last .frame-close');
          const close = own && own.getBoundingClientRect().width > 0 ? own : document.querySelector('#footline [aria-label="Close"]');
          if (!close) return null;
          const c = close.getBoundingClientRect();
          const m = modal.getBoundingClientRect();
          return { close: [c.left, c.top, c.right, c.bottom], modal: [m.left, m.top, m.right, m.bottom], width: innerWidth, height: innerHeight };
        }, { message: `${name} open` });
        assert.ok(dialog.close[0] >= 0 && dialog.close[1] >= 0 && dialog.close[2] <= dialog.width && dialog.close[3] <= dialog.height, `${where}: the close button of ${name} is inside the window (${dialog.close.map(Math.round)})`);
        assert.ok(dialog.modal[1] >= 0 && dialog.modal[3] <= dialog.height + 1, `${where}: ${name} is no taller than the window (${dialog.modal.map(Math.round)})`);
        await page.key('Escape');
        await page.waitFor(() => document.querySelector('.modal[open]') === null, { message: `${name} closed` });
      }

      // The definition (a card from 600 px wide, capped at 60 % of the height) leaves at least a third of the page.
      const target = await page.evaluate(() => {
        const h = window.__e2e;
        const span = h.words().find((s) => h.inView(s) && s.textContent.length >= 4);
        return h.rect(span);
      });
      await page.longPress(target.x, target.y);
      await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the definition popup' });
      await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));
      const popup = await page.evaluate(() => {
        const r = window.__e2e.popup().getBoundingClientRect();
        return { height: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right, window: innerHeight };
      });
      // A phone on its side (fix story S5) has too little room above and below the word: the card stands beside it
      // and may take the full height, leaving the word and the text on its other side in view.
      const beside = target.x < popup.left || target.x > popup.right;
      assert.ok(beside || popup.height <= popup.window * (2 / 3), `${where}: the popup is ${Math.round(popup.height)} of ${popup.window} px tall: a third of the page stays free`);
      assert.ok(popup.top >= 0 && popup.bottom <= popup.window, `${where}: the popup is inside the window`);
      await page.close();
    }
  }
}
