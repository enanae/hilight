/**
 * The app's own lines in a book page take the app's direction, alignment and language, not the book's (language
 * check of 8 Dec, RC3 and RC5): "Opened at …" in an Arabic book with no direction of its own reads left to right with
 * its full stop at the end, and in a justified Chinese book it is not spread letter by letter.
 */
import assert from 'node:assert/strict';

const DESKTOP = { width: 1000, height: 700, mobile: false };

/**
 * The line "Opened at …" under the chapter's heading: its direction, whether it reads as English, where its last full
 * stop is on its line, and how wide the gaps between its letters are. Null while it is not shown.
 */
const openedLine = () => {
  const root = window.__e2e.root().querySelector('.hl-chapter-start-row')?.shadowRoot;
  const text = root?.querySelector('.hl-assumed-text');
  if (!text || text.closest('[hidden]') || text.getBoundingClientRect().height === 0) return null;
  const nodes = [];
  const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent.trim()) nodes.push(n);
  const last = nodes.at(-1);
  const end = last.textContent.trimEnd().length;
  const range = document.createRange();
  range.setStart(last, end - 1);
  range.setEnd(last, end);
  const stop = range.getBoundingClientRect();
  const whole = document.createRange();
  whole.selectNodeContents(text);
  const line = [...whole.getClientRects()].filter((r) => r.width > 0 && Math.abs(r.top - stop.top) < 4);
  const style = getComputedStyle(text);
  return {
    text: text.textContent.trim(),
    direction: style.direction,
    english: text.matches(':lang(en)'),
    textAlign: style.textAlign,
    letterSpacing: style.letterSpacing,
    lastChar: last.textContent.trimEnd().at(-1),
    stopFromLineEnd: Math.max(...line.map((r) => r.right)) - stop.right,
    stopFromLineStart: stop.left - Math.min(...line.map((r) => r.left)),
    // Book words in the line keep their own direction.
    bookWords: [...text.querySelectorAll('bdi')].map((b) => getComputedStyle(b).direction),
  };
};

export async function arabicWithNoDirectionReadsRightToLeftAndTheAppLineLeftToRight(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabicPlain);
  const line = await page.waitFor(openedLine, {
    message: 'the line "Opened at …" in the book',
  });
  // APP_LINES_SHOT=<file.png>: a picture of the line, for a review.
  if (process.env.APP_LINES_SHOT)
    await page.screenshot(process.env.APP_LINES_SHOT, {
      clip: { x: 0, y: 0, width: 375, height: 360 },
    });
  assert.match(line.text, /^Opened the book at الفصل الأول\. Skipped the 2 pages before it\.$/u, `the line says where the book opened (${line.text})`);
  assert.equal(line.direction, 'ltr', "the app's line reads left to right");
  assert.ok(line.english, "the app's line is in English");
  assert.equal(line.lastChar, '.');
  assert.ok(line.stopFromLineEnd < 1, `its full stop is at the end of its line, on the right (${line.stopFromLineEnd.toFixed(1)} px from it)`);
  assert.deepEqual(line.bookWords, ['rtl'], "the chapter's name in it reads right to left");

  const text = await page.evaluate(() => {
    const h = window.__e2e;
    const p = [...h.content().querySelectorAll('p')].find((el) => h.words().some((s) => el.contains(s)));
    const first = h
      .words()
      .find((s) => p.contains(s))
      .getBoundingClientRect();
    return {
      direction: getComputedStyle(p).direction,
      fromRight: p.getBoundingClientRect().right - first.right,
    };
  });
  assert.equal(text.direction, 'rtl', "the book's text runs right to left with no dir in the file");
  assert.ok(text.fromRight < 3, `its first word is at the right edge (${text.fromRight.toFixed(1)} px from it)`);

  // The page arrows: Previous is on the right and points right, Next on the left and points left.
  const arrows = await page.evaluate(() => {
    const root = window.__e2e.root();
    const label = (selector) => {
      const b = root.querySelector(selector);
      return b && !b.hidden ? { text: `${b.textContent} ${b.dataset.arrow}`, x: b.getBoundingClientRect().left } : null;
    };
    return {
      previous: label('.hl-start-banner'),
      next: label('.hl-start-next'),
      end: label('.hl-end-banner'),
      width: innerWidth,
    };
  });
  assert.match(arrows.previous?.text ?? '', /^Previous chapter right$/, `Previous points right (${arrows.previous?.text})`);
  assert.ok(arrows.previous.x > arrows.width / 2, `Previous is on the right (${arrows.previous.x})`);
  assert.ok(arrows.next.x < arrows.width / 4, `Next is on the left (${arrows.next.x})`);
  assert.match(arrows.next?.text ?? '', /^Next chapter left$/, `Next points left, the way the book goes (${arrows.next?.text})`);
  assert.match(arrows.end?.text ?? '', /left$/, `"Go on to …" points left (${arrows.end?.text})`);

  // A tap in the left margin pages forward, one in the right margin does not.
  const box = await page.evaluate(() => window.__e2e.rect(window.__e2e.scroller()));
  const top = () => page.evaluate(() => window.__e2e.scroller().scrollTop);
  const start = await top();
  await page.click(box.right - 4, box.top + box.height / 2);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  assert.equal(await top(), start, 'a tap in the right margin does not page forward');
  await page.click(box.left + 4, box.top + box.height / 2);
  await page.waitFor((s) => window.__e2e.scroller().scrollTop > s + 100, { message: 'a tap in the left margin paged forward' }, start);
}

export async function justifiedChineseDoesNotSpreadTheAppLine(ctx) {
  const page = await ctx.newPage(DESKTOP);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ zh: 'no' })));
  await page.reload();
  await page.openBook(ctx.books.chineseFront);
  const line = await page.waitFor(openedLine, {
    message: 'the line "Opened at …" in the book',
  });
  assert.equal(line.textAlign, 'start', "the app's line is not justified with the book");
  assert.equal(line.letterSpacing, 'normal');
  assert.ok(line.english, "the app's line is in English");
  assert.ok(line.stopFromLineEnd < 1, `its full stop ends its line (${line.stopFromLineEnd.toFixed(1)} px)`);
}

/**
 * A book whose language field names no language (the tool that made it wrote "undefined") and that starts with a
 * dedication: the line says where it opened and that the book did not say its language, never "The book said
 * undefined." (found 10 Dec).
 */
export async function aBookWithNoLanguageNeverSaysUndefined(ctx) {
  const { epub, paragraphs, SPANISH_CHAPTER_ONE } = await import('./fixtures/books.mjs');
  const { writeFileSync, mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const file = join(mkdtempSync(join(tmpdir(), 'no-language-')), 'sin-idioma.epub');
  writeFileSync(
    file,
    epub({
      id: 'e2e-no-language',
      title: 'Un libro sin idioma',
      author: 'Prueba E2E',
      lang: 'undefined',
      sections: [
        { file: 'd.xhtml', title: 'Dedicatoria', body: '<p>Para mi hermana, que me enseñó a leer.</p>' },
        { file: 'c1.xhtml', title: 'Capítulo uno', body: `<h2 id="cap1">Capítulo uno</h2>\n${paragraphs(SPANISH_CHAPTER_ONE)}` },
      ],
      toc: [
        { label: 'Dedicatoria', href: 'd.xhtml' },
        { label: 'Capítulo uno', href: 'c1.xhtml' },
      ],
    }),
  );
  const page = await ctx.newPage({ width: 390, height: 844, mobile: true });
  await page.goto(ctx.appUrl);
  await page.openBook(file);
  const line = await page.waitFor(openedLine, { message: 'the line "Opened …" in the book' });
  if (process.env.APP_LINES_SHOT) await page.screenshot(process.env.APP_LINES_SHOT.replace(/\.png$/, '-no-language.png'), { clip: { x: 0, y: 0, width: 390, height: 360 } });
  assert.doesNotMatch(line.text, /undefined|null/i, `no missing value in the line (${line.text})`);
  // Worded as "HiLight could not tell …" since PR 1121 (who could not tell).
  assert.match(line.text, /HiLight could not tell from the file which language the book is in, so [^.]+\.$/, `the line says the file named no language (${line.text})`);
  await page.close();
}
