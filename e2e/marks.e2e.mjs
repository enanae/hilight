/** Word marks take no room, and the book's lines are measured: Spanish and Arabic at phone size, Japanese horizontally, Spanish on a desktop. */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

const DESKTOP = { width: 1280, height: 800, mobile: false };

/**
 * In the page: the first paragraph with at least `min` words, laid out with
 * every word span in each of the given states. For each state, every word
 * piece's box (rounded to 1/100 px) and the width of the paragraph's text:
 * the summed widths of its text's boxes, line by line.
 */
export function layoutsByState(states, min) {
  const content = window.__e2e.content();
  const p = [...content.querySelectorAll('p')].find((el) => el.querySelectorAll('.hl-word').length >= min);
  const spans = [...content.querySelectorAll('.hl-word')];
  const texts = [];
  const walker = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) texts.push(walker.currentNode);
  const round = (n) => Math.round(n * 100) / 100;
  const measure = () => {
    const range = p.ownerDocument.createRange();
    let width = 0;
    for (const text of texts) {
      range.selectNodeContents(text);
      for (const r of range.getClientRects()) width += r.width;
    }
    // Per word piece and line, the left and right ends: a background joins a hyphen's box to the word's.
    const boxes = [...p.querySelectorAll('.hl-word')].map((s) => {
      const lines = new Map();
      for (const r of s.getClientRects()) {
        const line = lines.get(round(r.top)) ?? [r.left, r.right];
        lines.set(round(r.top), [Math.min(line[0], r.left), Math.max(line[1], r.right)]);
      }
      return [...lines].map(([top, [left, right]]) => [top, round(left), round(right)]);
    });
    return { width: round(width), boxes: JSON.stringify(boxes), height: round(p.getBoundingClientRect().height) };
  };
  const result = {};
  for (const state of states) {
    for (const span of spans) {
      span.dataset.level = state.level ?? '0';
      if (state.name) span.dataset.name = '';
      else delete span.dataset.name;
      span.classList.toggle('hl-pressed', state.pressed === true);
    }
    result[state.label] = measure();
  }
  return { result, words: p.querySelectorAll('.hl-word').length };
}

const STATES = [
  { label: 'known', level: '2' },
  { label: 'unknown', level: '0' },
  { label: 'learning', level: '1' },
  { label: 'name', level: '0', name: true },
  { label: 'pressed', level: '0', pressed: true },
];

export function assertNoMovement(measured, script, states = STATES) {
  const { result } = measured;
  for (const state of states.slice(1)) {
    assert.equal(result[state.label].width, result.known.width, `${script}: the paragraph's text is as wide with every word ${state.label} as with every word known`);
    assert.equal(result[state.label].height, result.known.height, `${script}: the paragraph is as tall with every word ${state.label}`);
    assert.equal(result[state.label].boxes, result.known.boxes, `${script}: no word moves when every word is ${state.label}`);
  }
}

/** In the page: how far each comma, full stop, semicolon or colon right after a word stands from it (px). */
function punctuationGaps() {
  const content = window.__e2e.content();
  const gaps = [];
  const range = content.ownerDocument.createRange();
  for (const span of content.querySelectorAll('.hl-word')) {
    const next = span.nextSibling;
    if (next?.nodeType !== Node.TEXT_NODE || !/^[,.;:]/.test(next.data)) continue;
    range.setStart(next, 0);
    range.setEnd(next, 1);
    const mark = range.getBoundingClientRect();
    const word = [...span.getClientRects()].at(-1);
    if (Math.abs(mark.top - word.top) < 2) gaps.push(mark.left - word.right);
  }
  return gaps;
}

/**
 * In the page: characters per line of the book's longest paragraphs, from
 * the position of each character; the last line of a paragraph, usually
 * short, is left out. Also the column's width and the text's font size.
 */
function charactersPerLine() {
  const content = window.__e2e.content();
  const paragraphs = [...content.querySelectorAll('p')].sort((a, b) => b.textContent.length - a.textContent.length).slice(0, 4);
  const range = content.ownerDocument.createRange();
  const lines = [];
  for (const p of paragraphs) {
    const tops = [];
    const walker = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      for (let i = 0; i < node.data.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getClientRects()[0];
        if (r) tops.push(Math.round(r.top));
      }
    }
    const counts = new Map();
    for (const top of tops) counts.set(top, (counts.get(top) ?? 0) + 1);
    lines.push(...[...counts.values()].slice(0, -1));
  }
  const style = getComputedStyle(content);
  return {
    average: lines.reduce((a, b) => a + b, 0) / lines.length,
    lines: lines.length,
    column: content.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    fontSize: parseFloat(style.fontSize),
  };
}

export async function marksTakeNoRoom(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const spanish = await page.evaluate(layoutsByState, STATES, 20);
  assertNoMovement(spanish, 'Spanish');
  ctx.measure('Spanish paragraph text width, all known / all unknown', `${spanish.result.known.width} / ${spanish.result.unknown.width}`, 'px');

  const gaps = await page.evaluate(punctuationGaps);
  assert.ok(gaps.length > 5, `commas and stops after words found (${gaps.length})`);
  const widest = Math.max(...gaps);
  assert.ok(widest < 0.5, `no gap before punctuation: the widest is ${widest.toFixed(2)} px`);

  const arabic = await ctx.newPage();
  await arabic.goto(ctx.appUrl);
  await arabic.openBook(ctx.books.arabic);
  assertNoMovement(await arabic.evaluate(layoutsByState, STATES, 8), 'Arabic');
}

export async function japaneseLinesHaveNoGaps(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  // The browser's own word splitting.
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  await page.openBook(ctx.books.japanese);
  // The test book is made in vertical text and opens that way (story V4): it is read across here, chosen in the Text sheet.
  await page.openDesk();
  await page.clickButton('Text', { within: '#desk' });
  await page.waitFor(() => document.querySelector('.text-sheet.open .direction-choice'), { message: 'the Direction row' });
  await page.evaluate(() => document.querySelector('.direction-choice input[value="across"]').click());
  await page.waitFor(() => getComputedStyle(window.__e2e.scroller()).writingMode === 'horizontal-tb', { message: 'the book read across' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.text-sheet.open'), { message: 'the Text sheet closed' });
  assertNoMovement(await page.evaluate(layoutsByState, STATES, 10), 'Japanese');
  const found = await page.evaluate(() => {
    const content = window.__e2e.content();
    const spans = [...content.querySelectorAll('.hl-word')];
    let pairs = 0;
    let widest = 0;
    for (let i = 0; i + 1 < spans.length; i++) {
      if (spans[i].nextSibling !== spans[i + 1]) continue;
      const a = [...spans[i].getClientRects()].at(-1);
      const b = spans[i + 1].getClientRects()[0];
      if (!a || !b || Math.abs(a.top - b.top) > 1) continue;
      pairs++;
      widest = Math.max(widest, Math.abs(b.left - a.right));
    }
    // Characters a line must not start with (line-break: strict), at the start of a line other than a paragraph's first.
    const banned = /[、。，．」』）〕ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ]/;
    const range = content.ownerDocument.createRange();
    const badStarts = [];
    let lineStarts = 0;
    for (const p of content.querySelectorAll('p')) {
      let top = null;
      const walker = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('rt') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
      while (walker.nextNode()) {
        const node = walker.currentNode;
        for (let i = 0; i < node.data.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const r = range.getClientRects()[0];
          if (!r) continue;
          if (top !== null && r.top > top + 5) {
            lineStarts++;
            if (banned.test(node.data[i])) badStarts.push(node.data.slice(i, i + 4));
          }
          top = r.top;
        }
      }
    }
    return { pairs, widest, lineStarts, badStarts };
  });
  assert.ok(found.pairs > 20, `neighbouring words on one line found (${found.pairs})`);
  assert.ok(found.widest < 0.5, `no space between Japanese words: the widest gap is ${found.widest.toFixed(2)} px`);
  assert.ok(found.lineStarts > 20, `lines wrapped inside paragraphs (${found.lineStarts})`);
  assert.deepEqual(found.badStarts, [], 'no line starts with a small kana, ー or closing punctuation');
}

export async function charactersPerLineOnPhoneAndDesktop(ctx) {
  for (const [name, size] of [['phone', {}], ['desktop', DESKTOP]]) {
    const page = await ctx.newPage(size);
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    const m = await page.evaluate(charactersPerLine);
    ctx.measure(`Spanish characters per line, ${name} (${m.fontSize} px text, ${Math.round(m.column)} px column, ${m.lines} lines)`, m.average.toFixed(1), 'chars');
    if (name === 'desktop') {
      assert.equal(m.fontSize, 21, 'the text is three pixels larger than the setting on a wide screen');
      assert.ok(m.average > 55 && m.average < 80, `about 66 characters per line on a desktop (${m.average.toFixed(1)})`);
    } else {
      assert.equal(m.fontSize, 18, 'the default size is 18 px');
    }
  }
}
