/**
 * A book's own stylesheet must not size or restyle the words HiLight wraps (14 Dec: a Korean book's
 * `span { font-size: 1.6em; font-weight: bold }` made every word 1.6 times the reader's size and bold,
 * because each word is a span). The reader's text size and book face win; headings keep their size
 * relative to the text, and the book's own bold still shows.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { epubBytes } from './edge-books.mjs';
import { PHONE, openApp } from './edge-lib.mjs';

export const knownDefects = {};

const BOOK_CSS = `
body { font-size: 1em; font-family: "Book Face", Arial; }
p { font-size: 22px; margin: 0; }
span { font-size: 1.6em; font-weight: bold; letter-spacing: 0.2em; font-family: Arial, sans-serif; vertical-align: 4px; }
h1 { font-size: 2.4em; }
`;

function bigSpanBook(dir) {
  const path = join(dir, 'big-spans.epub');
  writeFileSync(
    path,
    epubBytes({
      sections: [
        {
          title: 'Uno',
          head: '<link rel="stylesheet" type="text/css" href="big.css"/>',
          body: `<h1>Capítulo uno</h1>
<p>Marta vivía en una casa pequeña junto al río, y cada mañana abría la ventana.</p>
<p>Su hermano <b>Pablo</b> miraba el agua desde el puente viejo.</p>`,
        },
      ],
      extra: [['OEBPS/big.css', BOOK_CSS]],
    }),
  );
  return path;
}

const measure = (page) =>
  page.evaluate(() => {
    const root = window.__e2e.root();
    const content = root.querySelector('#hilight-book');
    const style = (el) => getComputedStyle(el);
    const word = (text) => [...root.querySelectorAll('.hl-word')].find((w) => w.textContent === text);
    const px = (el) => Number.parseFloat(style(el).fontSize);
    const body = word('Marta');
    const heading = word('Capítulo');
    const bold = word('Pablo');
    return {
      reader: px(content),
      body: px(body),
      bodyWeight: Number(style(body).fontWeight),
      bodyFamily: style(body).fontFamily,
      contentFamily: style(content).fontFamily,
      bodySpacing: style(body).letterSpacing,
      bodyAlign: style(body).verticalAlign,
      heading: px(heading),
      boldWeight: Number(style(bold).fontWeight),
    };
  });

/** Words in the text are the reader's size and face, not bold; the heading is 2.4 times bigger; the book's bold stays. */
export async function aBookStyleForEverySpanDoesNotReachTheWords(ctx) {
  const page = await openApp(ctx, PHONE, { book: bigSpanBook(ctx.tempDir()) });
  const m = await measure(page);
  assert.ok(Math.abs(m.body - m.reader) < 0.5, `a word is the reader's size (${m.body} px, reader ${m.reader} px)`);
  assert.ok(m.bodyWeight < 600, `a word in the text is not bold (${m.bodyWeight})`);
  assert.ok(!/^\s*Arial/i.test(m.bodyFamily), `a word does not take the book's span face (${m.bodyFamily})`);
  assert.equal(m.bodySpacing, 'normal', 'no letter spacing from the book');
  assert.equal(m.bodyAlign, 'baseline', 'words sit on the line');
  assert.ok(Math.abs(m.heading / m.reader - 2.4) < 0.1, `the heading keeps its size relative to the text (${m.heading} / ${m.reader})`);
  assert.ok(m.boldWeight >= 600, `the book's own bold still shows (${m.boldWeight})`);
}
