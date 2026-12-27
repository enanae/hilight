/**
 * Book words inside a line of English (style guide 6; Ane, 11 Dec, on "Voksbarna"): a compound with no entry of its
 * own shows its parts with their meanings, "voks wax + barn child". The Norwegian parts are drawn in the book's face
 * and the English in the interface's, so the reader can tell them apart; before, the whole line was in one face.
 * The same rule (.book-lang, BookPieces) holds in the Define list under it. With E2E_SHOTS=<dir>, it leaves pictures
 * in dark mode, for a before-and-after.
 */
import assert from 'node:assert/strict';

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

const entry = (definition, partOfSpeech = 'Noun') => ({ nb: [{ partOfSpeech, language: 'Norwegian Bokmål', definitions: [{ definition, examples: [] }] }] });

/** The faces Chrome would pick first for each piece of the line: the book's words and the rest. */
const faces = (page, within) =>
  page.evaluate((selector) => {
    const line = document.querySelector(selector);
    if (!line) return null;
    const book = [...line.querySelectorAll('.book-lang')].map((el) => ({ text: el.textContent, family: getComputedStyle(el).fontFamily }));
    return { text: line.textContent, family: getComputedStyle(line).fontFamily, book };
  }, within);

export async function aCompoundsPartsAreInTheBooksFaceAndTheirMeaningsInTheAppsFace(ctx) {
  const definitions = ctx.fixtures.definitions;
  const added = { voks: entry('wax'), barn: entry('child'), barnet: entry('child') };
  Object.assign(definitions, added);
  try {
    const page = await ctx.newPage({ width: 320, height: 700, formTables: 'real' });
    await page.goto(ctx.appUrl);
    await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
    await page.reload();
    await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
    await page.openBook(ctx.books.norwegianCompound);
    const rect = await page.wordRect('Voksbarnet', 0, { scroll: true });
    assert.ok(rect, 'Voksbarnet is on the page');
    await page.longPress(rect.x, rect.y);
    const line = '.hl-popup .word-panel-low-row > .word-panel-low-gloss';
    await page.waitFor((selector) => document.querySelector(selector)?.textContent.includes('+') || null, { timeout: 15_000, message: 'the parts on the line' }, line);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.settled();
    await shot(page, 'voksbarnet-low-320');
    const low = await faces(page, line);
    assert.equal(low.text, 'voks wax + barn child');
    assert.deepEqual(
      low.book.map((piece) => piece.text),
      ['voks', 'barn'],
      'the Norwegian parts are marked as the book’s',
    );
    for (const piece of low.book) assert.match(piece.family, /Literata/, `${piece.text} in the book's face (${piece.family})`);
    assert.doesNotMatch(low.family, /^"?Literata/, `the English in the app's face (${low.family})`);

    // The Define list: the parts side by side, then each part's own definitions ("voks: wax"), and the
    // line above them naming the word.
    // Fix › Definition opens the list (the low panel has no tabs of its own).
    await page.clickButton('Fix', { within: '.hl-popup' });
    await page.waitFor(() => document.querySelector('.hl-popup .fix-row') || null, { message: 'Fix' });
    await page.clickButton('Definition', { within: '.hl-popup', partial: true });
    await page.waitFor(() => document.querySelector('.hl-popup .meanings-list .meanings-pick') || null, { timeout: 10_000, message: 'the Define list' });
    await page.settled();
    await shot(page, 'voksbarnet-define-320');
    const list = await page.evaluate(() =>
      [...document.querySelectorAll('.hl-popup .meanings-pick')].map((pick) => ({
        text: [...pick.childNodes].filter((node) => !node.classList?.contains('visually-hidden')).map((node) => node.textContent).join('').trim(),
        book: [...pick.querySelectorAll('.book-lang')].map((el) => el.textContent),
      })),
    );
    assert.deepEqual(list[0], { text: 'voks wax + barn child', book: ['voks', 'barn'] });
    assert.ok(
      list.slice(1).every((pick) => pick.book.length === 1 && pick.text.endsWith(`${pick.book[0]}: ${pick.book[0] === "voks" ? "wax" : "child"}`)),
      `each part's own definitions name the part in the book's face (${JSON.stringify(list)})`,
    );
    const note = await faces(page, '.hl-popup .meanings-view > .panel-small-line');
    assert.deepEqual(note.book.map((piece) => piece.text), ['Voksbarnet'], `the note names the word in the book's face (${note.text})`);
    await page.close();
  } finally {
    for (const word of Object.keys(added)) delete definitions[word];
  }
}
