/**
 * Stories Q13 and Q14 (round 6, 2A and 2D): the end of a chapter and the end of the book, in the page under the
 * last line.
 *
 * - A chapter ends with an ornament and "End of <chapter>", then "N words in this chapter are still unknown."
 *   with Mark them Known, the warm-up for the next chapter when it has words to practise, and a full-width
 *   "Go on to <next chapter>". Mark them Known asks in the same card, its answers where the button was.
 * - The book ends with "The end of <title>", how much of it the reader knew at its first opening and now, the
 *   words marked while reading it, its Learning words to practise, and Choose your next book opens the start page.
 *   The footline says Finished.
 */
import assert from 'node:assert/strict';
import { knowMuchOfTheBook } from './lib/known-book.mjs';
import { pointsAlong } from './lib/points.mjs';

export const knownDefects = {};

const PHONE = {};
const DESKTOP = { width: 1280, height: 800, mobile: false };
/** A screenshot for the mockup check, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openSpanish(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  // For the mockup check: the colour scheme to take screenshots in.
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

async function scrollToEnd(page) {
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.settled({ atLeast: 300 });
}

/** Where a button in the book is on screen, by selector, or null. */
const rectOf = (page, selector) =>
  page.evaluate((sel) => {
    const el = window.__e2e.root().querySelector(sel);
    return el ? window.__e2e.rect(el) : null;
  }, selector);

/** The chapter's end as a reader sees it: its parts in order, top to bottom. */
const endParts = (page) =>
  page.evaluate(() => {
    const root = window.__e2e.root();
    const end = root.querySelector('.hl-chapter-end');
    if (!end) return null;
    const go = root.querySelector('.hl-banner-row-end:not([hidden]) .hl-end-banner:not([hidden])');
    return {
      ornament: end.querySelector('.hl-end-ornament')?.textContent.trim() ?? null,
      title: end.querySelector('.hl-end-title')?.textContent ?? null,
      cards: [...end.querySelectorAll('.hl-end-card')].map((c) => c.querySelector('p').textContent),
      buttons: [...end.querySelectorAll('button')].map((b) => b.textContent),
      go: go?.textContent ?? null,
      goWidth: go ? Math.round(go.getBoundingClientRect().width) : null,
      cardWidth: Math.round(end.querySelector('.hl-end-card')?.getBoundingClientRect().width ?? 0),
      goBelow: go ? go.getBoundingClientRect().top >= end.getBoundingClientRect().bottom : null,
      goContrast: go
        ? (() => {
            // A see-through fill is laid over the page's paper first, as the eye sees it.
            const rgb = (c) => c.match(/[\d.]+/g).map(Number);
            const page = rgb(getComputedStyle(document.body).backgroundColor);
            const over = (c) => {
              const [r, g, b, a = 1] = rgb(c);
              return [r, g, b].map((v, i) => v * a + page[i] * (1 - a));
            };
            const lum = (c) => {
              const [r, g, b] = over(c).map((v) => {
                const x = v / 255;
                return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
              });
              return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const [a, b] = [lum(getComputedStyle(go).color), lum(getComputedStyle(go).backgroundColor)].sort((x, y) => y - x);
            return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
          })()
        : null,
    };
  });

async function chapterEndInOrder(ctx, size) {
  const page = await openSpanish(ctx, size);
  await scrollToEnd(page);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end .hl-mark-rest') !== null, { message: 'the chapter end' });
  const parts = await endParts(page);
  await shot(page, `chapter-end-${size === PHONE ? 'phone' : 'desktop'}`);
  assert.equal(parts.ornament, '❦');
  assert.equal(parts.title, 'End of La casa del río');
  assert.equal(parts.cards.length, 1, `Mark the rest alone: no word is marked yet, and nothing in El puente to warm up for (${parts.cards})`);
  assert.match(parts.cards[0], /^\d+ words in this chapter are still unknown\.$/);
  // Mark them Known or Check them one by one, one under the other (Ane, 10 Dec). The first chapter end opens its words without a
  // press; the button under them closes them again (SP5).
  assert.deepEqual(parts.buttons.map((b) => b.trim()), ['Mark them Known', 'Check them one by one']);
  assert.equal(parts.go, 'Go on to El puente');
  assert.ok(parts.goBelow, 'Go on comes after the chapter end');
  assert.ok(Math.abs(parts.goWidth - parts.cardWidth) <= 1, `Go on is as wide as the cards (${parts.goWidth}, ${parts.cardWidth})`);
  // Its words can be read on its fill: it never looks switched off (R19, 7 of 9 readers).
  assert.ok(parts.goContrast >= 4.5, `Go on's words stand out from its fill (contrast ${parts.goContrast})`);
  await page.close();
}

/**
 * Runs in the page: whether the part's only unknown words left look like names (a capital letter), which Mark the rest
 * leaves to the reader (R20 L12, src/reader/unasked.ts). Returns them, or null while other words are still unknown.
 */
function onlyNamesLeft() {
  const left = [...window.__e2e.root().querySelectorAll('.hl-word[data-level="0"]:not([data-name]):not([data-grammar]):not([data-skip]):not([data-cont])')].map((s) => s.textContent);
  return left.every((w) => /^\p{Lu}/u.test(w)) ? left : null;
}

export async function phoneChapterEndsWithItsTitleMarkTheRestAndGoOn(ctx) {
  await chapterEndInOrder(ctx, PHONE);
}

export async function desktopChapterEndsWithItsTitleMarkTheRestAndGoOn(ctx) {
  await chapterEndInOrder(ctx, DESKTOP);
}

/** Until the card "Words in this book" is seen: it keeps its room, unseen, with made-up shares while the book is counted. */
const wordsInBookCounted = (page) =>
  page.waitFor(() => window.__e2e.root().querySelector('.hl-words-in-book')?.checkVisibility({ visibilityProperty: true }), { message: 'the words of the book counted in the card "Words in this book"' });

/** Once words are marked, how much of the book is known comes first at a chapter's end, and its shares add up to 100. */
export async function chapterEndSaysHowMuchOfTheBookIsKnown(ctx) {
  const page = await openSpanish(ctx, PHONE);
  await knowMuchOfTheBook(page);
  await scrollToEnd(page);
  await wordsInBookCounted(page);
  assert.equal((await endParts(page)).cards[0], 'Words in this book');
  const shares = await page.evaluate(() => [...window.__e2e.root().querySelectorAll('.hl-words-in-book .level-shares b')].map((b) => parseInt(b.textContent, 10)));
  assert.ok(shares[0] >= 50, `half of the book or more is Known (${shares})`);
  assert.equal(shares.reduce((sum, share) => sum + share, 0), 100, `the shares add up (${shares})`);
  await page.close();
}

/** A reader's first marked word is said, though it is far less than 1% of the book: never "0% Known, 100% Unknown" after it. */
export async function chapterEndSaysTheFirstWordMarked(ctx) {
  const page = await openSpanish(ctx, PHONE);
  await knowMuchOfTheBook(page, { share: 0.0001, rareFirst: true });
  await scrollToEnd(page);
  await wordsInBookCounted(page);
  const said = await page.evaluate(() => [...window.__e2e.root().querySelectorAll('.hl-words-in-book .level-shares li')].map((li) => li.textContent));
  assert.deepEqual(said, ['Under 1% Known', 'Over 99% Unknown']);
  await shot(page, 'first-word-marked');
  await page.close();
}

/**
 * Mark them Known asks in the same card (study C1): "Mark N Known" takes the pressed button's place and size, "Leave
 * them unknown" takes Check them one by one's place under it, and a double tap does not answer the question.
 */
export async function phoneMarkTheRestAsksInPlace(ctx) {
  const page = await openSpanish(ctx, PHONE);
  await scrollToEnd(page);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn'), { message: 'Mark them Known' });
  await scrollToEnd(page);
  const button = await rectOf(page, '.hl-mark-rest-btn');
  const count = Number((await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest p').textContent)).match(/^\d+/)[0]);
  await page.click(button.x + button.width / 4, button.y, { quick: true });
  const question = await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-question')?.textContent, { message: 'the question' });
  // The second tap of a double tap lands on the answer, and is not taken.
  await page.click(button.x + button.width / 4, button.y, { quick: true });
  assert.equal(await page.evaluate(() => window.__e2e.counts().unknown > 0), true, 'a double tap marks nothing');
  await shot(page, 'chapter-end-asking');
  assert.equal(question, `Mark ${count} words as Known?`);
  const yes = await rectOf(page, '.hl-mark-rest-yes');
  const keep = await rectOf(page, '.hl-mark-rest-keep');
  assert.ok(Math.abs(yes.top - button.top) <= 1 && Math.abs(yes.width - button.width) <= 1, `the answer is where the button was (${yes.top}, ${button.top})`);
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-yes').textContent.trim()), `Mark ${count} Known`);
  assert.ok(keep.top >= yes.bottom + 8, 'Leave them unknown under the answer, where Check them one by one was, 8 px or more away');
  // Leave them unknown: the card as it was, Mark them Known where it was.
  await page.click(keep.x, keep.y);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn'), { message: 'Mark them Known again' });
  const again = await rectOf(page, '.hl-mark-rest-btn');
  assert.ok(Math.abs(again.top - button.top) <= 1, `Mark them Known is back where it was (${again.top}, ${button.top})`);
  // Mark Known: the words are known, the card goes, and the undo comes.
  const before = await page.evaluate(() => window.__e2e.counts());
  await page.click(again.x, again.y);
  const mark = await page.waitFor(() => (window.__e2e.root().querySelector('.hl-mark-rest-yes') ? window.__e2e.rect(window.__e2e.root().querySelector('.hl-mark-rest-yes')) : null), { message: 'Mark Known' });
  await page.click(mark.x, mark.y);
  const names = await page.waitFor(onlyNamesLeft, { message: 'every unknown word known but those that look like names' });
  assert.deepEqual([...new Set(names)].sort(), ["Marta", "Tomás"], "only the names are left unknown");
  // Nothing left to mark: the card says what it did, with Undo in it, and no toast (round A, MA4).
  const undo = await page.waitFor(
    () => {
      const card = window.__e2e.root().querySelector('.hl-mark-rest.placed-message');
      const button = card?.querySelector('.hl-mark-rest-undo');
      return card && /^Marked [\d,]+ words? Known/.test(card.textContent) && button ? window.__e2e.rect(button) : null;
    },
    { message: 'the card says what it marked, with Undo' },
  );
  assert.equal(await page.evaluate(() => document.querySelector('.undo-toast')), null, 'no toast');
  await page.settled({ atLeast: 1600 });
  const settled = await page.evaluate(() => window.__e2e.rect(window.__e2e.root().querySelector('.hl-mark-rest-undo')));
  const room = await page.evaluate(() => { const s = window.__e2e.scroller(); return [s.scrollTop, s.clientHeight, s.scrollHeight]; });
  assert.ok(Math.abs(settled.x - mark.x) <= 1, `Undo centred where Mark Known was pressed (${settled.x}, ${mark.x})`);
  assert.ok(Math.abs(settled.top - mark.top) <= 1, `Undo where Mark Known was pressed (${settled.top}, ${mark.top}; ${room})`);
  await page.click(settled.x, settled.y);
  await page.waitFor((n) => window.__e2e.counts().unknown === n, { message: 'the words back at unknown' }, before.unknown);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn') !== null, { message: 'the card back' });
  await page.close();
}

/**
 * On a laptop, after a click on Mark them Known, Enter answers the question with the button that has focus: Leave them
 * unknown at first, and Mark N Known after Shift+Tab. It opened the first word on the page instead (29 Dec 2026).
 */
export async function desktopEnterAnswersMarkThemKnown(ctx) {
  const page = await openSpanish(ctx, DESKTOP);
  await scrollToEnd(page);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn:not([disabled])'), { message: 'Mark them Known' });
  await scrollToEnd(page);
  const unknown = () => page.evaluate(() => window.__e2e.counts().unknown);
  const before = await unknown();
  const ask = async () => {
    const button = await rectOf(page, '.hl-mark-rest-btn');
    await page.click(button.x, button.y);
    await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-keep')?.matches(':focus'), { message: 'Leave them unknown focused' });
  };

  await ask();
  await page.key('Enter');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn'), { message: 'the question answered' });
  assert.equal(await page.evaluate(() => document.querySelector('.hl-popup')), null, 'no word opened');
  assert.equal(await unknown(), before, 'the words left unknown');

  await ask();
  await page.key('Tab', { shift: true });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-yes')?.matches(':focus'), { message: 'Mark N Known focused' });
  await page.key('Enter');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest.placed-message'), { message: 'the words marked' });
  assert.equal(await page.evaluate(() => document.querySelector('.hl-popup')), null, 'no word opened');
  assert.ok((await unknown()) < before, 'the words are Known');
  await page.close();
}

/** The warm-up card: the next chapter's share known, its bar, how many words, the sizes and Warm up. */
export async function phoneWarmUpCardOffersTheNextChapter(ctx) {
  const page = await openSpanish(ctx, PHONE);
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-banner').click());
  await page.waitFor(() => window.__e2e.words('sombrero').length > 0 && !window.__e2e.busy(), { message: 'chapter two' });
  for (const word of ['abrigo', 'sombrero', 'puente', 'bronce']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `${word} learning` }, word);
  }
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-start-banner').click());
  await page.waitFor(() => window.__e2e.words('casa').length > 0 && !window.__e2e.busy(), { message: 'chapter one' });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-warmup'), { message: 'the warm-up card', timeout: 10_000 });
  await scrollToEnd(page);
  const card = await page.evaluate(() => {
    const c = window.__e2e.root().querySelector('.hl-warmup');
    return {
      text: c.querySelector('p').textContent,
      legend: c.querySelector('.hl-end-legend').textContent,
      sizes: [...c.querySelectorAll('.hl-warmup-sizes button')].map((b) => `${b.textContent}:${b.getAttribute('aria-pressed')}`),
      go: c.querySelector('.hl-warmup-go').textContent,
      bar: c.querySelectorAll('.known-share-bar i').length,
      key: [...c.querySelectorAll('.known-share-key li')].map((li) => li.textContent),
      strip: [...c.querySelectorAll('.chapter-strip-row > i')].map((i) => (i.hasAttribute('data-lit') ? 'lit' : i.hasAttribute('data-read') ? 'read' : '-')),
      order: [...window.__e2e.root().querySelectorAll('.hl-end-card')].map((x) => x.className),
    };
  });
  assert.equal(card.text, 'Next: El puente');
  // One bar and its key in totals, never a difference (GT1), each after an "Aa" in its level's look (GP1).
  assert.match(card.key[0], /^Aa\d+% Known$/);
  assert.equal(card.legend, '4 words to warm up');
  // Fewer words than 5 are waiting: every number is greyed out and All shows chosen, as the button agrees (GP2).
  assert.deepEqual(card.sizes, ['5:false', '12:false', '20:false', 'All:true']);
  assert.equal(await page.evaluate(() => [...window.__e2e.root().querySelectorAll('.hl-warmup-sizes button:disabled')].length), 3);
  assert.equal(card.go, 'Warm up with 4 words');
  assert.equal(card.bar, 2);
  // The figure sits on the book's chapters, the next one lit (R21 B).
  assert.equal(card.strip.filter((x) => x === 'lit').length, 1, `one chapter lit: ${card.strip}`);
  assert.equal(card.strip.indexOf('lit'), 1, `El puente, the second chapter, lit: ${card.strip}`);
  await shot(page, 'chapter-end-warm-up');
  // The diary's "This session" card may come first; Mark the rest comes before the warm-up.
  const markRest = card.order.findIndex((c) => c.includes('hl-mark-rest'));
  const warmUp = card.order.findIndex((c) => c.includes('hl-warmup'));
  assert.ok(markRest >= 0 && markRest < warmUp, `mark the rest, then the warm-up (${card.order})`);
  // Warm up: the session's last row is Close, back to the chapter's end it came from, not "‹ Practice", which goes to
  // a Practice start the reader never saw (Ane, 10 Dec).
  await page.evaluate(() => [...window.__e2e.root().querySelectorAll('.hl-warmup button')].find((b) => b.textContent.startsWith('Warm up'))?.click());
  await page.waitFor(() => document.querySelector('.practice-content[open] .practice-dots'), { message: 'the warm-up session' });
  await page.settled({ atLeast: 400 });
  await shot(page, 'warm-up-session-close');
  const last = await page.evaluate(() => [...document.querySelectorAll('.practice-content[open] .frame-last button')].map((b) => b.textContent.trim()));
  assert.deepEqual(last, ['Close'], `the warm-up's last row: ${JSON.stringify(last)}`);
  await page.clickButton('Close', { within: '.practice-content[open] .frame-last' });
  await page.waitFor(() => !document.querySelector('.practice-content[open]'), { message: 'Practice closed, back to the book' });
  await page.close();
}

/** The last chapter's end: the end of the book, Finished in the footline, and Choose your next book opens the start page. */
export async function phoneBookEndSaysWhatTheBookDid(ctx) {
  const page = await openSpanish(ctx, PHONE);
  // A new book: its start is kept once its words are read.
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end'), { message: 'the chapter end' });
  await page.settled({ atLeast: 2500 });
  for (const word of ['casa', 'puerta', 'carta']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `${word} learning` }, word);
  }
  // The rest of chapter one known: the share known grows.
  await scrollToEnd(page);
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-btn').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-yes'), { message: 'Mark Known' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-yes').click());
  await page.waitFor(onlyNamesLeft, { message: 'chapter one known, but for names' });
  for (let i = 0; i < 4; i++) {
    const more = await page.evaluate(() => {
      const b = window.__e2e.root().querySelector('.hl-banner-row-end:not([hidden]) .hl-end-banner:not([hidden])');
      b?.click();
      return Boolean(b);
    });
    if (!more) break;
    await page.settled({ atLeast: 300 });
    await page.waitFor(() => !window.__e2e.busy(), { message: 'the next chapter' });
    await page.settled({ atLeast: 500 });
  }
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-book-end .hl-book-known')?.checkVisibility({ visibilityProperty: true }), { message: 'the end of the book', timeout: 10_000 });
  await scrollToEnd(page);
  // Step 1 (SP5, GE1): "The End", the ornament, "End of <title>"; on the darker end under them, the Vocabulary bar and
  // the first lines when the reader began and today; the band of buttons, pinned at the foot of the screen.
  const calm = await page.evaluate(() => {
    const root = window.__e2e.root();
    const e = root.querySelector('.hl-book-end');
    const band = e.querySelector('.hl-end-band').getBoundingClientRect();
    const scroller = window.__e2e.scroller().getBoundingClientRect();
    return {
      fin: e.querySelector('.hl-end-fin')?.textContent ?? null,
      title: e.querySelector('.hl-end-title').textContent,
      known: e.querySelector('.hl-book-known').getAttribute('aria-label'),
      percent: e.querySelector('.hl-book-known-percent').textContent,
      then: e.querySelector('.hl-book-known-then')?.textContent ?? null,
      key: e.querySelector('.hl-book-known-key').textContent,
      heads: [...e.querySelectorAll('.hl-first-page-head')].map((h) => h.textContent),
      days: e.querySelector('.hl-end-days')?.textContent ?? null,
      open: e.querySelector('.hl-end-open') !== null,
      band: [...e.querySelectorAll('.hl-end-band button')].map((b) => b.textContent),
      bandAtFoot: Math.abs(band.bottom - scroller.bottom) <= 2,
      covers: e.querySelectorAll('.hl-end-cover').length,
      goOn: root.querySelector('.hl-banner-row-end:not([hidden])') !== null,
    };
  });
  await shot(page, 'book-end');
  assert.equal(calm.fin, 'The End');
  assert.equal(calm.title, 'End of El reloj de la montaña');
  assert.match(calm.known, /^When you began, \d+% of the text in this book was marked Known\. Today, \d+% is marked Known\.$/);
  assert.match(calm.percent, /^\d+%$/);
  assert.match(calm.then, /^\d+% on \d{1,2} [A-Z][a-z]+( \d{4})?$/, 'dated, as Vocabulary says it (R21 B)');
  assert.equal(calm.key, 'Aa KnownAa Not Known yet');
  assert.deepEqual(calm.heads, ['When you began', 'Today']);
  assert.equal(calm.days, null, 'the days wait behind Show your words and what’s next');
  assert.equal(calm.open, false, 'the words wait behind Show your words and what’s next: the first chapter end showed them already');
  assert.deepEqual(calm.band, ['Show your words and what’s next', 'Choose your next book']);
  assert.ok(calm.bandAtFoot, 'the buttons sit at the foot of the screen');
  assert.equal(calm.covers, 0, 'no cover tiles');
  assert.equal(calm.goOn, false, 'no Go on at the end of the book');
  // Step 2: the days, Read its first page again, How the words were marked, the Learning words to practise.
  const nextBook = (await rectOf(page, '.hl-end-next-book')).y;
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-toggle').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-book-end .hl-end-open'), { message: 'step 2 open' });
  await page.settled({ atLeast: 300 });
  const pressed = await rectOf(page, '.hl-end-next-book');
  assert.ok(Math.abs(pressed.y - nextBook) <= 2, `Choose your next book stays where it was (${nextBook} -> ${pressed.y})`);
  const top = await page.evaluate(() => {
    const e = window.__e2e.root().querySelector('.hl-book-end .hl-end-open');
    return {
      toggle: window.__e2e.root().querySelector('.hl-end-toggle')?.textContent ?? null,
      order: [...e.children].map((c) => c.className),
      practise: e.querySelector('.hl-book-practise')?.textContent ?? null,
    };
  });
  assert.equal(top.toggle, null, 'once open, there is nothing to hide again (Ane, 17 Dec)');
  const at = (name) => top.order.findIndex((c) => c.includes(name));
  assert.ok(at('hl-end-days') === 0 && at('hl-first-page-again') === 1 && at('hl-how-marked') === 2, `days, first page again, how marked (${top.order})`);
  assert.match(top.practise, /^3 words from this book are Learning\.Practise them$/);
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-book-end').scrollIntoView({ block: 'start' }));
  await page.settled({ atLeast: 300 });
  await shot(page, 'book-end-top');
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-how-marked-open').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-how-marked'), { message: 'How the words were marked open' });
  // Words marked all at once are said apart, not as read (live round, 4 Dec).
  const how = await page.evaluate(() => window.__e2e.root().querySelector('.hl-how-marked').textContent);
  assert.match(how, /You marked \d+ words while you read it, and marked \d+ words Known with “Mark them Known”\./);
  await page.settled({ atLeast: 200 });
  await shot(page, 'book-end-marked');
  await scrollToEnd(page);
  await page.settled({ atLeast: 500 });
  assert.equal(await page.evaluate(() => document.querySelector('#footline .footline-place')?.textContent ?? null), 'Finished');
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-next-book').click());
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page' });
  // The start page then offers the next book, not the finished one again (25 Dec 2026).
  await page.settled({ atLeast: 300 });
  await shot(page, 'book-end-start-page');
  const band = await page.evaluate(() => document.querySelector('.home-go').textContent.trim());
  assert.equal(band, 'Open a book');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.home-covers .upload-browse').length), 0, 'Open a book is offered once');
  await page.close();
}

/**
 * The end of Gutenberg's Ratón Pérez (the Spanish starter book until December 2026), opened from Contents at its notes (the live walk, 3 Dec): the empty listing
 * left in the notes is not drawn as an empty box, and the book end says in a sentence how much of it is known.
 */
export async function desktopBookEndSaysWhatIsKnownAndHasNoEmptyBox(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(`${process.cwd()}/tests/fixtures/raton-perez.epub`);
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents' });
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel button')].find((b) => /NOTAS/.test(b.textContent))?.click());
  await page.waitFor(() => !window.__e2e.busy() && /NOTAS/.test(window.__e2e.root().textContent) && window.__e2e.root().querySelector('.hl-book-end .hl-book-known')?.checkVisibility({ visibilityProperty: true }), { message: 'the notes and the end of the book' });
  await scrollToEnd(page);
  const shown = await page.evaluate(() => {
    const root = window.__e2e.root();
    const boxes = [...root.querySelectorAll('pre')].filter((p) => p.textContent.trim() === '' && p.getBoundingClientRect().height > 0).length;
    return { boxes, known: root.querySelector('.hl-book-known').getAttribute('aria-label') };
  });
  assert.equal(shown.boxes, 0);
  // The bar says it in words to a screen reader (GE1): how much is known today, and at the start when that differs.
  assert.match(shown.known, /(^You marked \d+% of the text in this book Known|\. Today, \d+% is marked Known)\.$/);
}

/**
 * SP5: the first chapter end opens with its words; later ones start calm, with a button that says what it opens above Go on.
 * Pressed, the words and offers open in place above it and the button goes, with no Hide (Ane, 17 Dec); Go on stays put.
 */
export async function phoneLaterChapterEndStartsCalmAndOpensInPlace(ctx) {
  const page = await openSpanish(ctx, PHONE);
  await page.markWord('casa');
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa learning' });
  // An earlier chapter end was seen open (this book's only other one is its end): as after the first chapter.
  await page.evaluate(() => localStorage.setItem('hilight-chapter-end-seen', 'an earlier chapter'));
  await page.reload();
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book again' });
  await page.settled({ atLeast: 500 });
  await scrollToEnd(page);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end .hl-end-toggle'), { message: 'the chapter end' });
  await page.settled({ atLeast: 300 });
  const calm = await page.evaluate(() => {
    const end = window.__e2e.root().querySelector('.hl-chapter-end');
    return {
      open: end.querySelector('.hl-end-open') !== null,
      sub: end.querySelector('.hl-end-sub')?.textContent ?? null,
      buttons: [...end.querySelectorAll('button')].map((b) => b.textContent.trim()),
    };
  });
  await shot(page, 'chapter-end-calm');
  assert.equal(calm.open, false, 'a later chapter end starts calm');
  assert.equal(calm.sub, `1 word marked ${await partOfDay(page)}`, 'the reading named as History names it (R21 B)');
  // The first chapter has none before it: no Previous chapter.
  assert.equal(calm.buttons.length, 1);
  assert.match(calm.buttons[0], /^See your 1 word and mark or check the \d+ unknown words$/);
  const before = await rectOf(page, '.hl-banner-row-end:not([hidden]) button');
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-toggle').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-end-open'), { message: 'step 2' });
  // The book is counted about two seconds after it opens: its shares take a second line then, over Go on.
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-words-in-book .level-shares li').length === 3, { message: 'the book counted' });
  await page.settled({ atLeast: 300 });
  const after = await rectOf(page, '.hl-banner-row-end:not([hidden]) button');
  // What opened is seen from its top (Ane, 10 Dec: taller than the room above the button, its top was under the
  // book's title); when it fits there, the button stays where it was.
  const opened = await page.evaluate(() => ({
    top: window.__e2e.root().querySelector('.hl-end-open').getBoundingClientRect().top,
    screenTop: window.__e2e.scroller().getBoundingClientRect().top,
  }));
  assert.ok(opened.top >= opened.screenTop, `the top of what opened is on screen (${opened.top}, the screen from ${opened.screenTop})`);
  if (opened.top > opened.screenTop + 17) assert.ok(Math.abs(after.y - before.y) <= 2, `Go on stays where it was (${before.y} -> ${after.y})`);
  const open = await page.evaluate(() => ({
    toggle: window.__e2e.root().querySelector('.hl-end-toggle')?.textContent ?? null,
    rows: [...window.__e2e.root().querySelectorAll('.hl-end-row .panel-word')].map((w) => w.textContent),
  }));
  await shot(page, 'chapter-end-open');
  assert.equal(open.toggle, null, 'once open, there is nothing to hide again (Ane, 17 Dec)');
  assert.deepEqual(open.rows, ['casa']);
  await page.close();
}

/**
 * A word inside a saved phrase wears the phrase's mark, not its own, so the reader cannot see that it has no level:
 * the chapter's count leaves it out where the phrase covers it, and counts it where it stands on its own (Ane, 8 Dec:
 * "3 words in this chapter are still unknown" while every word on the page wore a mark).
 */
export async function phoneWordsInsideASavedPhraseAreNotCountedAsUnknown(ctx) {
  const page = await openSpanish(ctx, PHONE);
  const countAtEnd = async () => {
    await scrollToEnd(page);
    await page.waitFor(() => /^\d+ words? in this chapter (are|is) still unknown\.$/.test(window.__e2e.root().querySelector('.hl-mark-rest p')?.textContent ?? ''), { message: 'the count' });
    return Number(await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest p').textContent.match(/^\d+/)[0]));
  };
  const before = await countAtEnd();
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
  await page.settled({ atLeast: 300 });
  const run = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const first = words.findIndex((s) => h.inView(s) && s.textContent === 'Marta');
    return words.slice(first, first + 3).map((s) => h.rect(s));
  });
  await page.dragFinger(pointsAlong(run[0], run[2]));
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en', { message: 'the phrase sheet' });
  const learning = await page.waitFor(
    () => {
      const b = [...(window.__e2e.popup()?.querySelectorAll('.level-band button') ?? [])].find((x) => x.getAttribute('aria-label')?.startsWith('Learning'));
      return b ? window.__e2e.rect(b) : null;
    },
    { message: 'the Learning button' },
  );
  await page.click(learning.x, learning.y);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk'), { message: 'the phrase drawn on the page' });
  await page.tapOutsidePopup();
  // The unknown words the phrase covers everywhere they stand in the chapter.
  const covered = await page.evaluate(() => {
    const spans = [...window.__e2e.root().querySelectorAll('.hl-word[data-level="0"]:not([data-name]):not([data-grammar]):not([data-skip]):not([data-cont])')];
    const inside = new Set(spans.filter((s) => s.closest('.hl-chunk')).map((s) => s.dataset.word));
    return [...inside].filter((w) => spans.every((s) => s.dataset.word !== w || s.closest('.hl-chunk')));
  });
  assert.ok(covered.length > 0, 'the phrase covers an unknown word met nowhere else');
  assert.equal(await countAtEnd(), before - covered.length, `the count leaves out ${covered.join(', ')}`);
  await page.close();
}

/**
 * A word looked up, then given a level in its card, wears that level in "What you marked" (R21 kasia-2, lucia-4,
 * daniel-11): its row was drawn when the word was looked up and was not drawn again when its level changed, so a
 * Learning word stayed without its yellow until the chapter end was opened again.
 */
export async function phoneWhatYouMarkedShowsALevelGivenAfterALookUp(ctx) {
  const page = await ctx.newPage({ ...PHONE, newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  // The first word looked up, then Learning, and the card moves on: the next two get Learning too.
  const first = await page.evaluate(() => window.__e2e.words().find((s) => s.dataset.level === '0' && !s.dataset.name && !s.dataset.grammar).textContent);
  const at = await page.wordRect(first, 0, { scroll: true });
  await page.click(at.x, at.y);
  for (let i = 0; i < 3; i++) {
    const learning = await page.waitFor(
      () => {
        const b = [...(window.__e2e.popup()?.querySelectorAll('.level-band button') ?? [])].find((x) => x.getAttribute('aria-label')?.startsWith('Learning'));
        return b ? window.__e2e.rect(b) : null;
      },
      { message: 'the card with Learning' },
    );
    await page.click(learning.x, learning.y);
    await page.settled({ atLeast: 400 });
  }
  await page.escapeOut({ message: 'the card closed' });
  await scrollToEnd(page);
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-end-row').length === 3, { message: 'three rows in What you marked' });
  const rows = await page.evaluate(() => [...window.__e2e.root().querySelectorAll('.hl-end-row .panel-word')].map((w) => [w.textContent, w.dataset.level]));
  assert.deepEqual(rows.filter(([, level]) => level !== '1'), [], 'every word wears Learning in What you marked, as in the book');
  // Under what was marked, a tick and where it is kept (motion round 12).
  const kept = await page.evaluate(() => window.__e2e.root().querySelector('.hl-this-sitting .hl-end-kept')?.textContent ?? null);
  assert.match(kept ?? '', /^Kept on this (phone|tablet|computer|iPhone|iPad)$/, `the chapter end says the marks are kept (${kept})`);
  if (process.env.E2E_SHOTS) {
    await page.evaluate(() => window.__e2e.root().querySelector('.hl-this-sitting').scrollIntoView({ block: 'center' }));
    await page.settled({ atLeast: 300 });
    await page.screenshot(`${process.env.E2E_SHOTS}/kept-chapter-end.png`);
  }
  await page.close();
}

/** "this evening", "tonight": the part of the day now, as History names a reading (diary/sittings.ts whenSaid). */
const partOfDay = (page) =>
  page.evaluate(() => {
    const hour = new Date().getHours();
    return hour >= 5 && hour < 12 ? 'this morning' : hour >= 12 && hour < 17 ? 'this afternoon' : hour >= 17 && hour < 23 ? 'this evening' : 'tonight';
  });

/**
 * R21 B (kasia-14): at a later chapter end of the same reading, the line above Go on to names the reading as History
 * does ("This evening"), with the count of words marked beside it, and Open.
 */
export async function phoneLaterChapterEndNamesTheReadingAsHistoryDoes(ctx) {
  // Six chapters: a chapter end that is not the book's end comes after the first one.
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.chapters);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  // One word marked, in the word panel.
  const word = await page.evaluate(() => window.__e2e.words().find((s) => s.dataset.level === '0' && !s.dataset.name && !s.dataset.grammar).textContent);
  await page.markWord(word);
  await page.waitFor((w) => !window.__e2e.words().some((s) => s.textContent === w && s.dataset.level === '0'), { message: `${word} marked` }, word);
  await scrollToEnd(page);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-this-sitting'), { message: 'the first chapter end, in full' });
  // The card counts as seen once it comes into view (chapter-end.tsx, useSeen), and only then do later chapter ends
  // show the line instead. Drawn under the text before it is reached, it can still be below the screen when the
  // scroll to the end came before the chapter's last lines were laid out (a full run of 16 Dec 2026): read it first.
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-this-sitting').scrollIntoView({ block: 'center' }));
  await page.waitFor(
    () => {
      const box = window.__e2e.root().querySelector('.hl-this-sitting').getBoundingClientRect();
      return box.top < innerHeight && box.bottom > 0;
    },
    { message: 'the first chapter end in view' },
  );
  await page.settled({ atLeast: 600 });
  await page.evaluate(() => [...window.__e2e.root().querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('Go on to') && b.offsetParent).click());
  await page.waitFor(() => !window.__e2e.root().querySelector('.hl-this-sitting'), { message: 'the next chapter' });
  await page.settled({ atLeast: 500 });
  await scrollToEnd(page);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end .hl-end-toggle, .hl-chapter-end .hl-sitting-line'), { message: "El puente's end" });
  await page.evaluate(() => {
    const toggle = window.__e2e.root().querySelector('.hl-chapter-end .hl-end-toggle');
    if (toggle && /^(Show|Mark or check) /.test(toggle.textContent.trim())) toggle.click();
  });
  const line = await page.waitFor(
    () => {
      const el = window.__e2e.root().querySelector('.hl-sitting-line');
      return el ? { label: el.getAttribute('aria-label'), text: el.querySelector('.hl-sitting-line-text').textContent, count: el.querySelector('.hl-sitting-line-count')?.textContent ?? null, button: el.querySelector('button').textContent.trim() } : null;
    },
    { timeout: 10_000, message: 'the line for this reading' },
  );
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-sitting-line').scrollIntoView({ block: 'center' }));
  await page.settled({ atLeast: 300 });
  await shot(page, 'chapter-end-this-evening');
  const when = await partOfDay(page);
  const named = when.charAt(0).toUpperCase() + when.slice(1);
  assert.deepEqual(line, { label: `${named}, 1 word marked`, text: named, count: '1', button: 'Open' });
  await page.close();
}

/**
 * R21 B (graham-21): a day in Vocabulary counts the words marked one by one, then a stack and the words marked all at
 * once, so "Today 3, stack 40" can be checked against the Reading log's 3 words.
 */
export async function phoneVocabularyDayCountsWordsMarkedAllAtOnceApart(ctx) {
  const page = await openSpanish(ctx, PHONE);
  // Three words marked one by one, in the word panel.
  for (let i = 0; i < 3; i++) {
    const word = await page.evaluate(() => window.__e2e.words().find((s) => s.dataset.level === '0' && !s.dataset.name && !s.dataset.grammar).textContent);
    await page.markWord(word);
    await page.waitFor((w) => !window.__e2e.words().some((s) => s.textContent === w && s.dataset.level === '0'), { message: `${word} marked` }, word);
    await page.settled({ atLeast: 300 });
  }
  // The rest of the chapter marked Known all at once.
  await page.settled({ atLeast: 800 });
  await scrollToEnd(page);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn'), { message: 'Mark them Known' });
  const button = await page.waitFor(
    () => {
      const s = window.__e2e.scroller();
      s.scrollTop = s.scrollHeight;
      const r = window.__e2e.rect(window.__e2e.root().querySelector('.hl-mark-rest-btn'));
      return r.top > 0 && r.bottom < innerHeight ? r : null;
    },
    { message: 'Mark them Known on screen' },
  );
  await page.settled({ atLeast: 300 });
  await page.click(button.x + button.width / 4, button.y);
  const yes = await page.waitFor(() => (window.__e2e.root().querySelector('.hl-mark-rest-yes') ? window.__e2e.rect(window.__e2e.root().querySelector('.hl-mark-rest-yes')) : null), { message: 'Mark Known' });
  await page.click(yes.x, yes.y);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest.placed-message'), { message: 'marked' });
  await page.openPlace('Vocabulary');
  const day = await page.waitFor(
    () => {
      const head = document.querySelector('#vocab-panel.open .vt-day-head');
      const count = head?.querySelector('.vt-day-count')?.textContent ?? '';
      return /all at once/.test(count) ? { name: head.querySelector('.vt-day-name').textContent, count } : null;
    },
    { timeout: 15_000, message: "Today's count with the words marked all at once" },
  );
  await shot(page, 'vocabulary-day-stack');
  assert.equal(day.name, 'Today');
  // The three words marked by hand, then the rest of the chapter's in words (B-025: no stack icon).
  assert.match(day.count, /^3 words, plus [\d,]+ marked all at once$/);
  await page.close();
}

/** CIELAB difference of two CSS colours (rgb() or rgba(), alpha ignored): about 2 is just seen, 10 is plain to see. */
function colourDifference(a, b) {
  const lab = (css) => {
    const [r, g, b] = css.match(/[\d.]+/g).slice(0, 3).map((v) => {
      const c = Number(v) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const f = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
    const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/**
 * A pale tint stands out in "What you marked" as it does on the page (R21 inspect-7): the well-used reader's orange
 * "Seen before" all but vanished on the list's card in light, a tone off the desk, while it showed in the book.
 */
export async function desktopWhatYouMarkedShowsAPaleTintAsThePageDoes(ctx) {
  const page = await ctx.newPage(DESKTOP);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-theme', 'light');
    localStorage.setItem(
      'hilight-levels',
      JSON.stringify([
        { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
        { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
        { id: 3, name: 'Seen before', color: 'orange', style: 'highlight' },
        { id: 2, name: 'Known', color: 'green', style: 'none' },
      ]),
    );
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  // Two clicks: Learning, then Seen before.
  for (const level of ['1', '3']) {
    const casa = await page.wordRect('casa', 0, { scroll: true });
    await page.click(casa.x, casa.y);
    await page.waitFor((l) => window.__e2e.levelsOf('casa')[0] === l, { message: `casa at level ${level}` }, level);
  }
  await scrollToEnd(page);
  const seen = await page.waitFor(
    () => {
      const word = [...window.__e2e.root().querySelectorAll('.hl-end-row .panel-word')].find((w) => w.textContent === 'casa');
      if (word?.dataset.level !== '3') return null;
      const inBook = window.__e2e.words('casa')[0];
      // The tint is the last layer of the mark's background (book-words.css, book-theme.css).
      const tint = (el) => getComputedStyle(el).backgroundImage.match(/rgba?\([^)]*\)/g).at(-1);
      return {
        tint: tint(word),
        list: getComputedStyle(word.closest('.hl-end-list')).backgroundColor,
        bookTint: tint(inBook),
        page: getComputedStyle(inBook.closest('.book-content') ?? document.body).backgroundColor,
        body: getComputedStyle(document.body).backgroundColor,
      };
    },
    { message: 'casa as Seen before in What you marked' },
  );
  const onPage = colourDifference(seen.bookTint, seen.page.startsWith('rgba(0, 0, 0, 0)') ? seen.body : seen.page);
  const onList = colourDifference(seen.tint, seen.list);
  assert.ok(onList >= 10, `Seen before's tint stands out from the list (${onList.toFixed(1)}; ${onPage.toFixed(1)} on the page; ${JSON.stringify(seen)})`);
  await page.close();
}

/**
 * A request's card at the chapter end keeps its room once answered (Ane's press-in-place rule; R21 inspect-5,
 * lucia-6): Back up or Not now took the card away, and "Warm up with 6 words" or whatever came below slid up under
 * the same finger. Back up says what it saved in the card, where its button was.
 */
async function requestKeepsItsRoom(ctx, press) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  // Many words changed, and over a week since the first change with no backup: a request to back up waits for a chapter
  // end (the reminder, or the note that this browser may delete the words, which comes first where it applies).
  await page.evaluate(() => localStorage.setItem('hilight-backup-reminder', JSON.stringify({ changed: 260, reminded: 0, since: Date.now() - 9 * 86_400_000 })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await scrollToEnd(page);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-request'), { message: 'the backup reminder at the chapter end' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-request').scrollIntoView({ block: 'center' }));
  await page.settled({ atLeast: 300 });
  const layout = () =>
    page.evaluate(() => {
      const root = window.__e2e.root();
      const card = root.querySelector('.hl-request');
      const next = root.querySelector('.hl-banner-row-end:not([hidden]) button');
      return { card: card && window.__e2e.rect(card), next: next && window.__e2e.rect(next), parts: [...root.querySelector('.hl-end-open').children].map((c) => `${c.className}:${Math.round(c.getBoundingClientRect().top)}+${Math.round(c.getBoundingClientRect().height)}`) };
    });
  const before = await layout();
  const button = await page.waitFor(
    (name) => {
      // The request's own button is the first ("Back up now" for the storage note and for the reminder).
      const buttons = [...window.__e2e.root().querySelectorAll('.hl-request button')];
      const b = name === 'Not now' ? buttons.find((x) => x.textContent.trim() === name) : buttons[0];
      return b ? window.__e2e.rect(b) : null;
    },
    { message: press },
    press,
  );
  await page.click(button.x, button.y);
  await page.waitFor(() => !window.__e2e.root().querySelector('.hl-request-buttons'), { message: 'the card answered' });
  await page.settled({ atLeast: 500 });
  const after = await layout();
  const under = await page.evaluate(({ x, y }) => {
    const el = window.__e2e.root().elementFromPoint(x, y);
    return el?.closest('button')?.textContent.trim() ?? null;
  }, button);
  const said = await page.evaluate(() => window.__e2e.root().querySelector('.hl-request-done')?.textContent.trim() ?? '');
  await shot(page, `chapter-end-request-${press === 'Not now' ? 'put-away' : 'answered'}`);
  await page.close();
  assert.ok(after.card && Math.abs(after.card.top - before.card.top) <= 2 && after.card.height >= before.card.height - 2, `the card keeps its room (${JSON.stringify(before.card)} -> ${JSON.stringify(after.card)})`);
  assert.ok(Math.abs(after.next.top - before.next.top) <= 2, `what comes below stays put (${before.next.top} -> ${after.next.top}; ${before.parts} -> ${after.parts})`);
  assert.equal(under, null, `no other button slid under the finger (${under})`);
  return said;
}

export async function phoneBackUpAtTheChapterEndSaysWhatItSavedInPlace(ctx) {
  const said = await requestKeepsItsRoom(ctx, 'Back up');
  assert.match(said, /\S/, 'the card says what Back up did');
}

export async function phoneNotNowAtTheChapterEndKeepsTheCardsRoom(ctx) {
  await requestKeepsItsRoom(ctx, 'Not now');
}

/**
 * lay-2 (17 Dec 2026): the button that shows the reader's words goes once pressed and what it opens fills its spot; on a
 * 375 × 812 phone the backup reminder's "Not now" came to sit exactly where the finger was, so a double tap dismissed
 * the reminder that keeps the reader's words safe. A control that has just appeared under the last press takes no
 * press for a moment (src/app/press-guard.ts); after that moment it takes one as usual.
 */
export async function phoneADoubleTapOnShowYourWordsDoesNotPressWhatOpensUnderIt(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-backup-reminder', JSON.stringify({ changed: 260, reminded: 0, since: Date.now() - 9 * 86_400_000 }));
    localStorage.setItem('hilight-chapter-end-seen', 'an earlier chapter');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  for (const word of ['casa', 'puerta']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: word }, word);
  }
  await page.reload();
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book again' });
  await page.settled({ atLeast: 500 });
  await scrollToEnd(page);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end .hl-end-toggle'), { message: 'the calm chapter end' });
  await page.settled({ atLeast: 300 });
  const toggle = await rectOf(page, '.hl-end-toggle');
  const at = { x: toggle.x, y: toggle.y };
  // Two taps in quick succession on the same spot.
  await page.click(at.x, at.y, { quick: true });
  await page.click(at.x, at.y, { quick: true });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-end-open'), { message: 'what the button opens' });
  await page.settled({ atLeast: 500 });
  const under = await page.evaluate(({ x, y }) => window.__e2e.root().elementFromPoint(x, y)?.closest('button')?.textContent.trim() ?? null, at);
  const reminder = await page.evaluate(() => [...(window.__e2e.root().querySelectorAll('.hl-request-buttons button') ?? [])].map((b) => b.textContent.trim()));
  await shot(page, 'chapter-end-double-tap');
  assert.ok(reminder.includes('Not now'), `the backup reminder is still asking after a double tap (${JSON.stringify(reminder)}; under the finger: ${under})`);
  // The case of lay-2: a control came under the finger. Where none did, the test still holds (the reminder asks).
  if (under === 'Not now') {
    // A moment later, a press on it is taken as usual.
    await page.click(at.x, at.y);
    await page.waitFor(() => !window.__e2e.root().querySelector('.hl-request-buttons'), { message: 'Not now taken after the moment' });
  }
  await page.close();
}

/**
 * Motion round 10 done wide: the chapter end's ❦ is set onto the page as it comes into view (larger, turned and faded,
 * settling), and is plainly there once it has; nothing else at the end waits for it.
 */
export async function theEndOrnamentIsSetAsItComesIntoView(ctx) {
  const page = await openSpanish(ctx, { motion: true });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end .hl-end-ornament.hl-end-ornament-unseen'), { message: 'the ornament waits, unseen, below the screen' });
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end .hl-end-ornament.hl-end-ornament-set'), { message: 'the ornament is set as it comes into view' });
  const title = await page.evaluate(() => getComputedStyle(window.__e2e.root().querySelector('.hl-chapter-end .hl-end-title')).opacity);
  assert.equal(title, '1', 'the rest of the end is there at once');
  await page.settled({ atLeast: 1000 });
  const after = await page.evaluate(() => getComputedStyle(window.__e2e.root().querySelector('.hl-chapter-end .hl-end-ornament')).opacity);
  assert.equal(after, '1', 'the ornament is plainly there once set');
}

/** Slide across "Marta vivía en" and save it as a phrase. */
async function markMartaVivia(page) {
  const run = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const first = words.findIndex((s) => h.inView(s) && s.textContent === 'Marta');
    return words.slice(first, first + 3).map((s) => h.rect(s));
  });
  await page.dragFinger(pointsAlong(run[0], run[2]));
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en', { message: 'the phrase sheet' });
  await page.clickButton('Unknown', { within: '.hl-popup' });
  await page.escapeOut({ message: 'the sheet closed' });
}

/**
 * A phrase the reader marked is listed in "What you marked" with the words (interviews of 21 Dec 2026: a reader who
 * marked "Marta vivía en" asked where the phrase went at the chapter end).
 */
export async function phoneWhatYouMarkedListsAPhraseMarkedInTheSitting(ctx) {
  const page = await openSpanish(ctx, PHONE);
  await markMartaVivia(page);
  await page.markWord('ventana');
  await page.escapeOut({ message: 'the card closed' });
  await scrollToEnd(page);
  const rows = await page.waitFor(
    () => {
      const texts = [...window.__e2e.root().querySelectorAll('.hl-this-sitting .hl-end-row')].map((row) => row.firstElementChild?.textContent);
      return texts.includes('Marta vivía en') ? texts : null;
    },
    { message: 'the phrase in What you marked' },
  );
  assert.ok(rows.includes('ventana'), `the word too (${rows})`);
  if (await page.evaluate(() => window.__e2e.popup() !== null)) await page.escapeOut({ message: 'the card closed' });
  await shot(page, 'chapter-end-phrase');
}

/**
 * The chapter end's count takes in the phrases marked, which it left out (simulated readers, 25 Dec 2026): a phrase
 * alone first, when it said nothing was marked, then a word too. The count shows where the words wait behind the button.
 */
export async function phoneTheChapterEndCountsAPhraseMarked(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.evaluate(() => localStorage.setItem('hilight-chapter-end-seen', 'an earlier chapter'));
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await page.settled({ atLeast: 500 });
  const counted = (expected) =>
    page.waitFor((text) => window.__e2e.root().querySelector('.hl-end-sub')?.textContent === text || null, { message: `"${expected}"` }, expected);
  await markMartaVivia(page);
  await scrollToEnd(page);
  const when = await partOfDay(page);
  await counted(`1 phrase marked ${when}`);
  await page.markWord('ventana');
  await page.escapeOut({ message: 'the card closed' });
  await scrollToEnd(page);
  await counted(`1 word and 1 phrase marked ${when}`);
  await shot(page, 'chapter-end-phrase-counted');
}

/**
 * A tap at the screen's edge beside "End of …" turns the page, as beside the text. The chapter's end box keeps its
 * presses from the word gestures, so the tap did nothing there (red team, 21 Dec 2026); the end's own buttons still
 * take their presses.
 */
export async function phoneATapAtTheEdgeBesideTheEndTurnsThePage(ctx) {
  const page = await openSpanish(ctx, PHONE);
  // The ❦ of chapter one in the middle of the screen.
  await page.evaluate(() => {
    const ornament = window.__e2e.root().querySelector('.hl-part-end-row')?.shadowRoot?.querySelector('.hl-end-ornament') ?? window.__e2e.root().querySelector('.hl-end-ornament');
    const scroller = window.__e2e.scroller();
    const r = ornament.getBoundingClientRect();
    const box = scroller.getBoundingClientRect();
    scroller.scrollTop += r.top + r.height / 2 - (box.top + box.height / 2);
  });
  await page.settled({ atLeast: 300 });
  const at = await page.evaluate(() => {
    const ornament = window.__e2e.root().querySelector('.hl-part-end-row')?.shadowRoot?.querySelector('.hl-end-ornament') ?? window.__e2e.root().querySelector('.hl-end-ornament');
    const r = ornament.getBoundingClientRect();
    return { y: r.top + r.height / 2, width: innerWidth, top: window.__e2e.scroller().scrollTop, max: window.__e2e.scroller().scrollHeight - window.__e2e.scroller().clientHeight };
  });
  await page.click(at.width - 6, at.y);
  await page.settled({ atLeast: 800 });
  const after = await page.evaluate(() => ({ top: window.__e2e.scroller().scrollTop, chapterTwo: window.__e2e.root().querySelector('#cap2') !== null }));
  // By a page, to the foot of the chapter where less than a page is left, or on to the next chapter.
  assert.ok(after.top > Math.min(at.top + 100, at.max - 1) || after.chapterTwo, `the page turned from beside the end (${JSON.stringify({ at, after })})`);
}

/**
 * "The End" came after the last story of a book of short stories with 4 of its 29 read (simulated reader, 27 Dec
 * 2026). It is the end of that story, and the way on is another story.
 */
export async function phoneTheLastStoryOfACollectionIsNotTheBooksEnd(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.openBook(new URL('../public/starters/de.epub', import.meta.url).pathname, { timeout: 30_000 });
  const openContents = () => document.querySelector('#toc-panel.open .toc-link') !== null;
  await page.key('t');
  await page.waitFor(openContents, { message: 'Contents open' });
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel .toc-link')].find((link) => link.textContent.includes('Magozwe')).click());
  await page.waitFor(() => !window.__e2e.busy() && /Magozwe/.test(window.__e2e.root().querySelector('.hl-end-title')?.textContent ?? ''), { message: 'the end of the last story' });
  // Where the stories end, before the pages about the book, is found a moment after the book opens.
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end .hl-end-primary'), { message: 'the way on from the last story', timeout: 10_000 });
  await scrollToEnd(page);
  const end = await page.evaluate(() => {
    const block = window.__e2e.root().querySelector('.hl-chapter-end');
    return { title: block.querySelector('.hl-end-title').textContent, said: block.textContent, main: block.querySelector('.hl-end-primary').textContent };
  });
  assert.equal(end.title, 'End of Magozwe');
  assert.doesNotMatch(end.said, /The End/);
  assert.match(end.said, /\d of 29 stories read/);
  assert.equal(end.main, 'Choose another story');
  await shot(page, 'last-story-end');
  // Not by its place on screen: the way back to where the reader was may lie over it for a moment.
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-primary').click());
  await page.waitFor(openContents, { message: 'Contents open from the end' });
}
