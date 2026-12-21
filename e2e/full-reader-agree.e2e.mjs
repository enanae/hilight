/**
 * The screens agree about the book (Ane, 8 Dec 2026: a word's page said "2 of the book's 2 chapters" beside a
 * Contents of 17). With the full-size book open at chapter 9 (fixtures/full-book.mjs), every screen that names a
 * chapter, counts chapters, counts pages left or says how far through the book or how much is known is read, and
 * what each says is compared with the others:
 *
 * - Contents: the chapters, which one "You are here" is, its pages left, and the pages of the next one.
 * - The bottom bar, in each of its settings: the chapter's name, pages left, "Chapter 9 of 17", "51% of the book",
 *   "77% known".
 * - Practice's warm-up for "the next 4 pages" (the pages it takes, at most 4 of those left).
 * - Vocabulary: "77% of this book's text you marked Known", the chapter its list groups are headed with, and a word's
 *   page: "in 5 of the book's 17 chapters", its chapter bars, "you are in chapter 9", the chapter of each sentence.
 * - History: the chapters its sessions were read in.
 * - The shelf on the start page: "51% read".
 * - The chapter's end: "End of IX. El reloj parado", "Next: X. La escalera".
 *
 * Each test collects every disagreement before it fails, so one run lists them all.
 */
import assert from 'node:assert/strict';
import { FULL_CHAPTERS, READER_PLACE } from './fixtures/full-book.mjs';
import { closeAll, LAPTOP, openFullReader, openPlace, PHONE, READER_CHAPTER, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

export const timeouts = { phoneScreensAgreeAboutTheBook: 240_000, laptopScreensAgreeAboutTheBook: 240_000, laptopBookPercentAgreesAndNeverGoesDown: 180_000 };

const CHAPTER_NAMES = FULL_CHAPTERS.map((c) => c.title);
const NEXT_CHAPTER = CHAPTER_NAMES[READER_PLACE.chapter + 1];
/** "1,234" or "12" as a number. */
const number = (text) => (text === undefined || text === null ? null : Number(String(text).replace(/[,\s.]/g, '')));
const flat = (text) => (text ?? '').replace(/\s+/g, ' ').trim();

/** The bottom bar's text, and its parts. */
const bottomBar = (page) =>
  page.evaluate(() => ({
    chapter: document.querySelector('#footline .footline-chapter')?.textContent.trim() ?? null,
    how: document.querySelector('#footline .footline-how')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
    all: document.querySelector('#footline')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
  }));

/** Contents: every entry's name, the one marked as the reader's, and what each says about its pages. */
async function readContents(page) {
  await openPlace(page, 'Contents', '#toc-panel.open');
  const entries = await page.evaluate(() =>
    [...document.querySelectorAll('#toc-panel .toc-entry')].map((e) => ({
      name: e.querySelector('.toc-name')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
      pages: e.querySelector('.toc-pages')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
      note: e.querySelector('.toc-note')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
      here: e.classList.contains('now') || e.querySelector('[aria-current="true"]') !== null || /You are here|Your place/.test(e.textContent),
    })),
  );
  await closeAll(page);
  return entries;
}

/** Bottom bar in one of its settings (Settings, Page), as the app keeps it; the page is reloaded to show it. */
async function bottomBarShowing(page, shows, known = 'hide') {
  await page.evaluate(
    (s, k) => {
      localStorage.setItem('hilight-bottom-bar', s);
      localStorage.setItem('hilight-bottom-bar-known', k);
    },
    shows,
    known,
  );
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.waitFor(() => document.querySelector('#footline .footline-how') || null, { timeout: 15_000, message: `the bottom bar with ${shows}` });
  // While the book's words are counted, the bar keeps the room of "% known" with a hidden "0% known" (launch checklist F4).
  if (known === 'show') await page.waitFor(() => document.querySelector('#footline .footline-words:not(.footline-words-waiting)') || null, { timeout: 30_000, message: 'the known share counted' });
  await settle(page, 1000);
  return bottomBar(page);
}

async function readVocabulary(page) {
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row'), { message: 'the list' });
  await settle(page, 600);
  const list = await page.evaluate(() => ({
    known: document.querySelector('#vocab-panel')?.textContent.match(/(\d+)%\s*of the text in this book\s*you marked Known/)?.[1] ?? null,
    // Group headers such as "Chapter 9 · IX. El reloj parado".
    groups: [...new Set([...document.querySelectorAll('#vocab-panel *')].map((e) => (e.children.length === 0 ? e.textContent.trim() : '')).filter((t) => /^Chapter \d+ · /.test(t)))],
  }));
  // A word's page: the first word of Most frequent, met in most chapters.
  await page.clickButton('Most frequent', { within: '#vocab-panel' });
  await settle(page, 600);
  const row = await page.evaluate(() => {
    const r = document.querySelector('#vocab-panel .vb-row .vb-row-btn').getBoundingClientRect();
    return { x: r.right - 12, y: r.top + r.height / 2 };
  });
  await page.click(row.x, row.y);
  // Its chapter bars show where the panel is wide (a laptop); a phone's word page has none.
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry .vt-word-head'), { message: "the word's page", timeout: 15_000 });
  // A word's page opens on Define (PR 722, 10 Dec); its chapters and sentences are on Context.
  await page.clickButton('Context', { within: '#vocab-panel .vt-tabs' });
  await settle(page, 600);
  const word = await page.evaluate(() => {
    const panel = document.querySelector('#vocab-panel');
    const line = panel.querySelector('.vt-chapters-line')?.textContent.replace(/\s+/g, ' ') ?? '';
    const m = line.match(/in ([\d,]+) of the ([\d,]+) chapters in the book/);
    const ends = [...panel.querySelectorAll('.vt-chapters span')].map((s) => s.textContent.trim());
    return {
      line,
      met: m?.[1] ?? null,
      of: m?.[2] ?? null,
      bars: panel.querySelectorAll('.vt-chapter-bars > *').length,
      lastBar: ends.find((t) => /^\d+$/.test(t)) ?? null,
      here: panel.textContent.match(/you are in chapter (\d+)/)?.[1] ?? null,
      // "Chapter 5 · V. La caja de madera" under each sentence, as a line of its own ("2 of 2 · Chapter 10 · …").
      sentenceChapters: [...new Set(panel.innerText.split('\n').map((t) => t.trim().match(/(?:^|· )(Chapter \d+ · .+)$/)?.[1]).filter(Boolean))],
      labels: [...panel.querySelectorAll('.vt-chapter-bar')].map((b) => b.getAttribute('aria-label')).filter(Boolean),
    };
  });
  await closeAll(page);
  return { ...list, word };
}

async function readHistory(page) {
  await openPlace(page, 'Reading log', '.diary-content[open]');
  const text = await page.evaluate(() => document.querySelector('.diary-content').innerText);
  await closeAll(page);
  return [...new Set(text.split('\n').map((t) => t.trim()).filter((t) => /^[IVXL]+\. /.test(t)))];
}

async function readPractice(page) {
  await openPlace(page, 'Practice', '.practice-content[open]');
  const text = flat(await page.evaluate(() => document.querySelector('.practice-content').textContent));
  await closeAll(page);
  return { nextPages: text.match(/next ([\d,]+) pages?/)?.[1] ?? null, text: text.slice(0, 200) };
}

/** The start page, reached from the book's name (the shelf, then Start page): "44% read" beside the book. */
async function readStartPage(page) {
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('.start-recent-book') || null, { message: 'the start page with the recent books', timeout: 10_000 });
  await settle(page, 800);
  const text = flat(await page.evaluate(() => document.querySelector('.start-recent-book')?.textContent ?? ''));
  return { read: text.match(/(\d+)% read/)?.[1] ?? null, text: text.slice(0, 200) };
}

/** Read on to the chapter's end, as a reader scrolling does, and read what it says. */
async function readChapterEnd(page) {
  for (let i = 0; i < 30; i++) {
    const done = await page.evaluate(() => {
      const s = window.__e2e.scroller();
      s.scrollTop = s.scrollHeight;
      return window.__e2e.root().querySelector('.hl-chapter-end .hl-end-title') !== null;
    });
    if (done) break;
    await settle(page, 300);
  }
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end .hl-end-title'), { message: 'the chapter end', timeout: 15_000 });
  await settle(page, 800);
  return page.evaluate(() => {
    const end = window.__e2e.root().querySelector('.hl-chapter-end');
    const text = end.textContent.replace(/\s+/g, ' ');
    return {
      title: end.querySelector('.hl-end-title')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
      // The next chapter's name is its own <bdi> after "Next:"; what follows it (its bar, an "Aa" key) is not part of it.
      next: [...end.querySelectorAll('bdi')].find((b) => /Next:\s*$/.test(b.previousSibling?.textContent ?? ''))?.textContent.replace(/\s+/g, ' ').trim() ?? text.match(/Next: (.+?)(?=\d+%|$)/)?.[1]?.trim() ?? null,
      goOn: [...window.__e2e.root().querySelectorAll('button')].map((b) => b.textContent.trim()).find((t) => t.startsWith('Go on to')) ?? null,
    };
  });
}

async function screensAgree(ctx, size) {
  const page = await openFullReader(ctx, size);
  const problems = [];
  const differ = (what, a, b) => {
    if (String(a) !== String(b)) problems.push(`${what}: ${JSON.stringify(a)} and ${JSON.stringify(b)}`);
  };

  // Contents is the reference for the chapters: it lists the book's own contents, the chapters under the book's title.
  const all = await readContents(page);
  const contents = all.filter((e) => CHAPTER_NAMES.includes(e.name));
  differ('Contents lists the chapters of the book', JSON.stringify(contents.map((e) => e.name)), JSON.stringify(CHAPTER_NAMES));
  const hereAt = contents.findIndex((e) => e.here);
  differ('the chapter Contents marks as yours, and the chapter the book is open at', contents[hereAt]?.name, READER_CHAPTER);
  const contentsLeft = number(`${contents[hereAt]?.pages} ${contents[hereAt]?.note}`.match(/([\d,]+) pages? left/)?.[1]);

  // The bottom bar, as it opens (pages left in the chapter).
  const bar = await bottomBar(page);
  if (bar.chapter !== null) differ('the bottom bar\'s chapter, and Contents\' "You are here"', bar.chapter, contents[hereAt]?.name);
  const barLeft = number(bar.how?.match(/([\d,]+) pages? left/)?.[1]);
  differ('pages left in the chapter: the bottom bar and Contents', barLeft, contentsLeft);

  const practice = await readPractice(page);
  // The warm-up says the pages it takes (practice/ahead.ts, nextPages): the page on screen and those after it, at most 4.
  if (practice.nextPages !== null) differ('the pages Practice\'s "next … pages" takes, and the bottom bar\'s pages left', number(practice.nextPages), Math.min(4, barLeft + 1));

  const vocabulary = await readVocabulary(page);
  for (const group of vocabulary.groups) {
    const [, n, name] = group.match(/^Chapter (\d+) · (.+)$/);
    differ(`Vocabulary's group "${group}": its chapter number and where Contents lists it`, Number(n), contents.findIndex((e) => e.name === name) + 1);
  }
  if (size !== PHONE) {
    differ("a word's page: the chapters in the book (\"of the N chapters in the book\"), and Contents", number(vocabulary.word.of), contents.length);
    differ("a word's page: chapter bars, and Contents' chapters", vocabulary.word.bars, contents.length);
  }
  if (vocabulary.word.lastBar !== null) differ("a word's page: the last bar's number, and Contents' chapters", number(vocabulary.word.lastBar), contents.length);
  if (vocabulary.word.here !== null) differ('a word\'s page: "you are in chapter N", and Contents\' "You are here"', number(vocabulary.word.here), hereAt + 1);
  for (const label of vocabulary.word.labels) {
    const name = label.replace(/: [\d,]+ sentences?$/, '');
    if (!contents.some((e) => e.name === name || name.endsWith(e.name))) problems.push(`a word's page names a chapter Contents does not have: "${name}"`);
  }
  for (const line of vocabulary.word.sentenceChapters) {
    // The head of each chapter's sentences ends with their count ("· 30 sentences", PR 442), which is not the chapter's name.
    const m = line.replace(/ · [\d,]+ sentences?$/, '').match(/^Chapter (\d+) · (.+)$/);
    if (m) differ(`a word's page, under a sentence: "${line}": its number and where Contents lists it`, Number(m[1]), contents.findIndex((e) => e.name === m[2].trim()) + 1);
  }

  for (const name of await readHistory(page)) if (!CHAPTER_NAMES.includes(name)) problems.push(`History names a chapter Contents does not have: "${name}"`);

  // The bottom bar's other settings.
  const of = await bottomBarShowing(page, 'chapter-of');
  const chapterOf = of.how?.match(/Chapter ([\d,]+) of ([\d,]+)/);
  differ('the bottom bar\'s "Chapter N of M": N, and Contents\' "You are here"', number(chapterOf?.[1]), hereAt + 1);
  differ('the bottom bar\'s "Chapter N of M": M, and Contents\' chapters', number(chapterOf?.[2]), contents.length);
  const book = await bottomBarShowing(page, 'book', 'show');
  const bookShare = number(book.all.match(/([\d,]+)% of the book/)?.[1]);
  const barKnown = number(book.all.match(/([\d,]+)% known/)?.[1]);
  if (barKnown !== null) differ('known share of the book: the bottom bar and Vocabulary', barKnown, number(vocabulary.known));

  // The start page, straight after: the book is where the bottom bar said.
  const start = await readStartPage(page);
  differ('how far through the book: the bottom bar ("% of the book") and the start page ("% read")', bookShare, number(start.read));
  // Back to the book by its row in Recent books.
  const row = await page.evaluate(() => window.__e2e.rect(document.querySelector('.start-recent-open')));
  await page.click(row.x, row.y);
  await settle(page, 1500);
  await page.waitForBook({ timeout: 30_000 });

  // The chapter's end, back in the default setting.
  await bottomBarShowing(page, 'pages-left');
  const end = await readChapterEnd(page);
  differ("the chapter's end: its title, and the chapter Contents marks as yours", end.title, `End of ${contents[hereAt]?.name}`);
  if (end.next !== null) differ('the chapter\'s end: "Next:", and the next chapter in Contents', end.next, contents[hereAt + 1]?.name ?? NEXT_CHAPTER);
  if (end.goOn !== null) differ('the chapter\'s end: "Go on to", and the next chapter in Contents', end.goOn, `Go on to ${contents[hereAt + 1]?.name}`);

  ctx.measure(`${size.width} px: pages left (bottom bar)`, barLeft, 'pages');
  ctx.measure(`${size.width} px: % of the book (bottom bar)`, bookShare, '%');
  assert.deepEqual(problems, [], `the screens agree about the book at ${size.width} × ${size.height}`);
}

/** Each entry's "N pages" (or "N pages left"), by name. */
const pagesByName = (contents) => Object.fromEntries(contents.map((e) => [e.name, e.pages]));

/** Jump to a chapter from Contents, by its name, and wait for the bottom bar to name it. */
async function jumpTo(page, name) {
  await openPlace(page, 'Contents', '#toc-panel.open');
  const clicked = await page.evaluate((n) => {
    const link = [...document.querySelectorAll('#toc-panel .toc-link')].find((b) => b.querySelector('.toc-name')?.textContent.replace(/\s+/g, ' ').trim() === n);
    link?.click();
    return Boolean(link);
  }, name);
  assert.ok(clicked, `${name} in Contents`);
  await page.waitForBook({ timeout: 30_000 });
  await closeAll(page);
  await page.waitFor((n) => !window.__e2e.busy() && document.querySelector('#footline .footline-chapter')?.textContent.trim() === n, { message: `the bottom bar in ${name}`, timeout: 30_000 }, name);
  await settle(page, 1500);
}

/**
 * Contents' page counts stay put between visits in one window (R21 graham-9, stefan-7, inspect-3): a jump to another
 * chapter changed every chapter's count (308 then 345 pages in all, chapter X "36 pages" then "32 pages left" on its
 * first page), as a page was measured on the chapter on screen, whose paragraphs off screen had only a guessed height.
 * A chapter not visited keeps its count, also after the app is opened again (R21 hana-1), and a chapter's count agrees
 * with the bottom bar once it has been shown: "35 pages", then "34 pages left" on its first page.
 */
async function pageCountsStay(ctx, size) {
  const page = await openFullReader(ctx, size);
  const problems = [];
  const first = pagesByName(await readContents(page));
  const target = CHAPTER_NAMES[READER_PLACE.chapter + 3];
  await jumpTo(page, target);
  const bar = await bottomBar(page);
  const there = pagesByName(await readContents(page));
  await jumpTo(page, CHAPTER_NAMES[READER_PLACE.chapter + 6]);
  const after = pagesByName(await readContents(page));
  // And after the app is opened again there (R21 hana-1).
  const barAgain = await bottomBar(page);
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.waitFor(() => !window.__e2e.busy() && document.querySelector('#footline .footline-how'), { message: 'the bottom bar', timeout: 30_000 });
  await settle(page, 1500);
  const reopened = await bottomBar(page);
  const again = pagesByName(await readContents(page));
  if (reopened.how !== barAgain.how) problems.push(`the bottom bar said "${barAgain.how}", then "${reopened.how}" at the same place after opening the app again`);
  for (const name of CHAPTER_NAMES.slice(READER_PLACE.chapter + 7)) {
    if (new Set([first[name], there[name], after[name], again[name]]).size > 1) problems.push(`${name}: ${first[name]}, then ${there[name]}, then ${after[name]}, then ${again[name]}`);
  }
  // Its count once shown, against the bottom bar's on its first page.
  const left = number(bar.all.match(/([\d,]+) pages? left/)?.[1]);
  const pages = number(after[target]?.match(/([\d,]+) pages?/)?.[1]);
  if (left !== null && pages !== null && left !== pages - 1) problems.push(`${target}: "${after[target]}" in Contents, "${left} pages left" on its first page`);
  assert.deepEqual(problems, [], `Contents' page counts stay put at ${size.width} × ${size.height}`);
}

export async function laptopPageCountsStayPut(ctx) {
  await pageCountsStay(ctx, LAPTOP);
}

export async function phonePageCountsStayPut(ctx) {
  await pageCountsStay(ctx, PHONE);
}

export async function phoneScreensAgreeAboutTheBook(ctx) {
  await screensAgree(ctx, PHONE);
}

export async function laptopScreensAgreeAboutTheBook(ctx) {
  await screensAgree(ctx, LAPTOP);
}

/**
 * How far through the book, on the start page and in the book, from the backup on (R21 hana-1, priya-3, stefan-6,
 * lucia-7, inspect-1): the start page said "51% read" (its files: chapter 9 of 17), the book 44% (its text), and after
 * reading on both said 44%: the number went down. It now says one number, counted one way, and reading on never lowers it.
 */
export async function laptopBookPercentAgreesAndNeverGoesDown(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore from backup on the start screen' });
  await page.setInputFiles('.start-back .backup-open-input', [ctx.books.fullProfile]);
  await page.clickButton('Add from this backup', { reveal: true, timeout: 15_000 });
  await page.waitFor(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup') || null, { timeout: 30_000, message: 'the backup added' });
  await page.escapeOut({ message: 'Backups closed' });
  await settle(page, 600);
  const startText = () => page.evaluate(() => [...document.querySelectorAll('.start-book, .start-current')].map((e) => e.textContent).join(' '));
  // Before the book is opened here its text was never measured: no guess from its files.
  const before = (await startText()).match(/(\d+)% read/)?.[1] ?? null;
  await page.clickButton('Continue reading', { timeout: 10_000 });
  await page.waitForBook({ timeout: 30_000 });
  await settle(page, 1500);

  const shares = [];
  const problems = [];
  const bar = await bottomBarShowing(page, 'book');
  shares.push(number(bar.all.match(/([\d,]+)% of the book/)?.[1]));
  if (before !== null && Number(before) !== shares[0]) problems.push(`the start page said ${before}% before the book was opened, the book ${shares[0]}%`);
  for (let step = 0; step < 4; step++) {
    // Read on: a few screens with the space bar, then the bottom bar.
    for (let i = 0; i < 4; i++) {
      await page.key(' ');
      await settle(page, 200);
    }
    await page.scrollSettled().catch(() => {});
    await settle(page, 800);
    shares.push(number((await bottomBar(page)).all.match(/([\d,]+)% of the book/)?.[1]));
  }
  for (let i = 1; i < shares.length; i++) if (!(shares[i] >= shares[i - 1])) problems.push(`the book's percent went down while reading on: ${shares.join(' → ')}`);
  const start = await readStartPage(page);
  if (number(start.read) !== shares.at(-1)) problems.push(`the start page said ${start.read}% read, the book ${shares.at(-1)}% (${start.text})`);
  assert.deepEqual(problems, [], 'one percent for the book, never lower after reading on');
}

/**
 * The chapter end and Practice's start say the same figures for the next chapter (R21 B, lucia-8: 79% at the chapter
 * end and 78% "next 28 pages" in Practice a minute later). The reader reaches the chapter end, opens what they marked,
 * and opens Practice with the chapter end on screen.
 */
async function chapterEndAndPracticeAgree(ctx, size) {
  const page = await openFullReader(ctx, size);
  const toEnd = () => page.evaluate(() => { const el = window.__e2e.scroller(); el.scrollTop = el.scrollHeight; });
  await toEnd();
  await settle(page, 1500);
  await toEnd();
  await settle(page, 800);
  await page.evaluate(() => [...window.__e2e.root().querySelectorAll('button')].find((b) => /Show your words and what’s next/.test(b.textContent))?.click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-warmup .known-share-key'), { timeout: 15_000, message: 'the warm-up card' });
  // The reader stops where the chapter's end title is at the top of the screen, its cards below.
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-title').scrollIntoView({ block: 'start' }));
  await settle(page, 800);
  const atEnd = await page.evaluate(() => [...window.__e2e.root().querySelectorAll('.hl-warmup .known-share-key b')].map((b) => b.textContent));
  await openPlace(page, 'Practice', '.practice-content[open]');
  await page.waitFor(() => document.querySelector('.practice-source .known-share-key'), { timeout: 15_000, message: "Practice's warm-up" });
  const practice = await page.evaluate(() => ({
    where: document.querySelector('.practice-source-where')?.textContent ?? '',
    figures: [...document.querySelectorAll('.practice-source .known-share-key b')].map((b) => b.textContent),
  }));
  assert.ok(practice.where.includes(NEXT_CHAPTER), `Practice warms up for ${NEXT_CHAPTER}, as the chapter end does: "${practice.where}"`);
  assert.deepEqual(practice.figures, atEnd, 'the same figures at the chapter end and in Practice');
  // Gone on to that chapter, on its first page: Practice still says what the chapter end said.
  await closeAll(page);
  await page.evaluate(() => [...window.__e2e.root().querySelectorAll('button')].find((b) => /^Go on to/.test(b.textContent.trim()))?.click());
  await page.waitFor((name) => document.querySelector('#footline')?.textContent.includes(name) || null, { timeout: 15_000, message: `${NEXT_CHAPTER} open` }, NEXT_CHAPTER);
  await settle(page, 1200);
  await openPlace(page, 'Practice', '.practice-content[open]');
  await page.waitFor(() => document.querySelector('.practice-source .known-share-key'), { timeout: 15_000, message: "Practice's warm-up" });
  const onIt = await page.evaluate(() => [...document.querySelectorAll('.practice-source .known-share-key b')].map((b) => b.textContent));
  assert.deepEqual(onIt, atEnd, `the same figures on ${NEXT_CHAPTER}'s first page as at the end of the chapter before`);
  await page.close();
}

export async function phoneChapterEndAndPracticeAgree(ctx) {
  await chapterEndAndPracticeAgree(ctx, PHONE);
}

export async function laptopChapterEndAndPracticeAgree(ctx) {
  await chapterEndAndPracticeAgree(ctx, LAPTOP);
}
