/**
 * One loading page, then the finished page (Ane, 17 Dec: "the korean book loads a bit glitchily. can we not have a
 * proper loading screen opening immediately onto a finished loaded site? instead of elements popping in one after the
 * other"). Filmed frame by frame before the fix, a stored book's reopening showed: the page index.html draws before the
 * script, in an older look; the app's own loading page fading in from nothing over it (the screen flashed pale); a
 * blank page with "Korean language pack 0%" at the foot; then the text, with the strip under the book's name a moment
 * later. The rule now (src/app/cover.ts): one loading page from the first frame, the same before and after the script
 * runs, held until the page under it is finished, then gone at once: in a fade its words lay across those of the book.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from './compare-screens.mjs';

export const knownDefects = {};

const KOREAN = new URL('../tests/fixtures/bang-jeonghwan.epub', import.meta.url).pathname;
const kiwiModel = JSON.parse(readFileSync(new URL('../src/text/analysers/kiwi-files.json', import.meta.url), 'utf8'));

/**
 * Every frame from the first one on, what the reader sees (an init script, so it starts before the app's own): where
 * the loading page's title and steps are, which page draws them (index.html's or the app's), where the page's paper
 * and the footline's card start, whether the reading screen fades in, and whether the reading screen shows with
 * neither the loading page nor any words (a blank page). And the colour of the phone's status bar once there is a page.
 */
const SAMPLER = `window.__frames = [];
(function sample() {
  const shown = (el) => el && el.checkVisibility() && el.getBoundingClientRect().height > 0;
  const titles = [...document.querySelectorAll('.hl-opening-title')].filter(shown);
  const title = titles[0] ?? null;
  const boot = title ? title.closest('#boot-frame, .opening-before-reader') !== null : null;
  const steps = title?.parentElement.querySelector('.hl-opening-steps');
  const paper = [...document.querySelectorAll('#boot-frame .boot-page, .opening-before-reader .boot-page, .reader-area.open .epub-viewer')].find(shown);
  const foot = [...document.querySelectorAll('#boot-frame .boot-bottom, .opening-before-reader .boot-bottom, .reader-area.open #footline')].find(shown);
  const reader = document.querySelector('.reader-area.open');
  const root = document.querySelector('.epub-scroller > div')?.shadowRoot;
  const words = root ? root.querySelectorAll('[data-word]').length : 0;
  const covered = document.querySelector('.hl-loading-overlay.first') !== null || (boot === true);
  window.__frames.push({
    t: Math.round(performance.now()),
    boot,
    says: title ? title.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : null,
    seeThrough: [...document.querySelectorAll('.hl-loading-overlay')].some((el) => el.childElementCount > 0 && getComputedStyle(el).opacity !== '1'),
    houseAlone: covered && document.querySelector('#btn-shelf')?.checkVisibility({ checkVisibilityCSS: true }) === true,
    title: title ? Math.round(title.getBoundingClientRect().top) : null,
    steps: steps ? Math.round(steps.getBoundingClientRect().top) : null,
    paper: paper ? Math.round(paper.getBoundingClientRect().top) : null,
    foot: foot ? Math.round(foot.getBoundingClientRect().top) : null,
    bar: paper ? (document.documentElement.dataset.top ?? 'page') + ' ' + document.querySelector('meta[name="theme-color"]').content : null,
    fades: reader ? reader.getAnimations().length > 0 : false,
    blank: reader !== null && reader.checkVisibility() && !covered && words === 0 && !document.querySelector('.open-failure, .word-list-question, dialog[open]'),
  });
  if (window.__frames.length < 2000) requestAnimationFrame(sample);
})();`;

const distinct = (values) => [...new Set(values.filter((v) => v !== null))];

async function reopenWatched(page) {
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: SAMPLER });
  // A phone 4x slower, so that index.html's page and the app's are each on screen for several frames.
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.reload();
  await page.waitFor(() => window.__e2e.words().length > 0 && !window.__e2e.busy() && !document.querySelector('.hl-loading-overlay.first'), { timeout: 30_000, message: 'the stored book shown' });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return page.evaluate(() => window.__frames);
}

/**
 * A stored book reopening: index.html's loading page and the app's are the same page (title, steps, the page's paper
 * and the footline's card in the same places), the app's takes over with no fade from nothing, and no frame shows the
 * reading screen blank.
 */
export async function phoneStoredBookReopensOnOneLoadingPage(ctx) {
  const page = await ctx.newPage({ motion: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 2500 });
  const frames = await reopenWatched(page);
  const covered = frames.filter((f) => f.title !== null);
  // Which pages are seen depends on the machine's speed: index.html's, the app's before the reading screen's code has
  // come, the reading screen's. Whichever they are, they are one page.
  assert.ok(covered.length > 0, `the loading page was seen: ${JSON.stringify(frames.slice(0, 5))}`);
  assert.deepEqual(distinct(covered.map((f) => f.title)).length, 1, `the title stays in one place: ${JSON.stringify(distinct(covered.map((f) => f.title)))}`);
  assert.deepEqual(distinct(covered.map((f) => f.steps)).length, 1, `the steps stay in one place: ${JSON.stringify(distinct(covered.map((f) => f.steps)))}`);
  assert.deepEqual(distinct(frames.map((f) => f.paper)).length, 1, `the page's paper starts in one place: ${JSON.stringify(distinct(frames.map((f) => f.paper)))}`);
  assert.deepEqual(distinct(frames.map((f) => f.foot)).length, 1, `the footline's card starts in one place: ${JSON.stringify(distinct(frames.map((f) => f.foot)))}`);
  assert.deepEqual(distinct(frames.map((f) => f.bar)).length, 1, `the band behind the status bar keeps its colour: ${JSON.stringify(distinct(frames.map((f) => f.bar)))}`);
  assert.deepEqual(frames.filter((f) => f.seeThrough), [], 'the book is never seen through the loading page');
  assert.deepEqual(frames.filter((f) => f.houseAlone), [], 'the house comes together with the text');
  // An opening that is over sooner says nothing; once the steps are said, they stay until the book is there.
  const said = covered.findIndex((f) => f.says);
  assert.ok(covered.every((f, i) => f.says === (said !== -1 && i >= said)), 'the steps come once');
  assert.ok(said === -1 || covered[said].t >= 900, `the steps come after about a second: ${covered[said]?.t} ms`);
  assert.deepEqual(frames.filter((f) => f.fades).length, 0, 'the reading screen does not fade in over the loading page it takes over from');
  assert.deepEqual(frames.filter((f) => f.blank), [], 'no frame shows the reading screen with neither the loading page nor words');
}

/** An iPhone 16 with HiLight on its Home Screen: the page lies between the status bar and the screen's foot. */
const IPHONE = { name: 'iphone-16', width: 393, height: 852, ratio: 3, statusBar: 59, homeIndicator: 34 };
/** In from the page's side, in CSS pixels: the page's round corners are cut here, and no text ever stands here. */
const BESIDE_THE_TEXT = 4;

/** The colours down the side of a picture, from `from` CSS pixels below its top. */
function sideOf(picture, from = 0) {
  const { width, height, rgba } = decodePng(picture);
  const x = BESIDE_THE_TEXT * IPHONE.ratio;
  return Array.from({ length: height - from * IPHONE.ratio }, (_, y) => [...rgba.subarray(((y + from * IPHONE.ratio) * width + x) * 4).subarray(0, 3)]);
}

/** Where two sides differ by more than the rounding of a colour. */
function differences(one, other) {
  const rows = one.flatMap((colour, y) => (other[y]?.every((part, i) => Math.abs(part - colour[i]) <= 2) ? [] : [y]));
  return rows.length === 0 ? null : `${rows.length} rows, from ${Math.round(rows[0] / IPHONE.ratio)} to ${Math.round(rows.at(-1) / IPHONE.ratio)} px down`;
}

/**
 * From the press on the icon to the finished page, nothing moves and nothing changes colour (Ane, 29 Dec 2026: "glitchy
 * looking loading sequence"): the picture the iPhone shows first (public/launch), index.html's page before the script,
 * the app's loading page and the finished page have the same bars, page and lines in the same places. Pictures are
 * compared, not styles, so a new look of the reading page that is not brought to the others is found.
 */
export async function phoneOpensFromTheHomeScreenOnOnePicture(ctx) {
  const page = await ctx.newPage({ width: IPHONE.width, height: IPHONE.height - IPHONE.statusBar });
  await page.session.send('Emulation.setDeviceMetricsOverride', { width: IPHONE.width, height: IPHONE.height - IPHONE.statusBar, deviceScaleFactor: IPHONE.ratio, mobile: true });
  await page.session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, right: 0, bottom: IPHONE.homeIndicator, left: 0 } });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 2500 });
  const script = await page.evaluate(() => document.querySelector('script[type="module"][src]').src);
  for (const theme of ['light', 'sepia', 'dark']) {
    const side = async () => sideOf(Buffer.from((await page.session.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await page.evaluate((chosen) => localStorage.setItem('hilight-theme', chosen), theme);
    const letScript = page.holdRequests(new URL(script).pathname);
    const letReader = page.holdRequests('/assets/reading-part-');
    await page.session.send('Page.reload');
    await page.waitFor((chosen) => document.documentElement.dataset.theme === chosen && document.querySelector('#boot-frame .boot-page')?.checkVisibility(), { message: "index.html's page" }, theme);
    const steps = { 'before the script': await side() };
    letScript();
    await page.waitFor(() => document.querySelector('.opening-before-reader'), { message: "the app's loading page" });
    steps['the loading page'] = await side();
    letReader();
    await page.waitFor(() => window.__e2e.words().length > 0 && !window.__e2e.busy() && !document.querySelector('.hl-loading-overlay.first'), { timeout: 30_000, message: 'the finished page' });
    await page.settled();
    const finished = await side();
    // iOS knows only the phone's own light and dark.
    if (theme !== 'sepia') {
      const picture = new URL(`../public/launch/${IPHONE.name}-portrait-${theme}.png`, import.meta.url).pathname;
      steps['the launch picture'] = sideOf(picture, IPHONE.statusBar);
      assert.equal(differences(sideOf(picture).slice(0, IPHONE.statusBar * IPHONE.ratio), Array(IPHONE.statusBar * IPHONE.ratio).fill(finished[0])), null, `${theme}: the launch picture has the page's own colour behind the status bar`);
    }
    for (const [step, colours] of Object.entries(steps)) assert.equal(differences(colours, finished), null, `${theme}: ${step} looks as the finished page does (new launch pictures: tools/home-screen-images.mjs)`);
  }
}

/**
 * An icon made with 2.5.0 or earlier keeps that version's launch picture for good, with the page's edge 34 px lower: the
 * page starts there, glides up once, and is then the page everyone sees. An icon that has a number shows no glide.
 */
export async function phoneOlderIconGlidesFromItsLaunchPicture(ctx) {
  const page = await ctx.newPage({ motion: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 2500 });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(navigator, 'standalone', { value: true });
window.__edges = [];
// Its whole way is looked at in the first picture that has it: a busy computer draws only a few on the way.
(function findIt() {
  const piece = document.querySelector('.older-picture-edge > i');
  const [glide] = piece?.getAnimations() ?? [];
  if (!glide) return requestAnimationFrame(findIt);
  const { currentTime } = glide;
  for (let part = 0; part <= 20; part++) {
    glide.currentTime = (glide.effect.getComputedTiming().endTime * part) / 20;
    window.__edges.push(Math.round(piece.getBoundingClientRect().top));
  }
  glide.currentTime = currentTime;
})();` });
  const isGone = () => page.evaluate(() => !document.querySelector('.older-picture-edge > i')?.checkVisibility({ checkVisibilityCSS: true }));
  const opened = async (address) => {
    await page.goto(address);
    await page.waitFor(() => window.__e2e.words().length > 0 && !window.__e2e.busy() && !document.querySelector('.hl-loading-overlay.first'), { timeout: 30_000, message: 'the finished page' });
    await page.settled({ atLeast: 600 });
    return page.evaluate(() => window.__edges);
  };
  const seen = await opened(ctx.appUrl);
  const own = 32;
  assert.equal(seen[0], own + 34, "it starts where the older picture has the page's edge");
  assert.ok(seen.every((top, i) => i === 0 || top <= seen[i - 1]), `it only moves up: ${distinct(seen)}`);
  assert.ok(seen.at(-1) <= own + 1, `it ends at the page's own edge: ${distinct(seen)}`);
  assert.equal(await isGone(), true, 'and is gone');
  assert.deepEqual(await opened(`${ctx.appUrl}?icon=3`), [], 'an icon with a number shows none');
}

/** The same on a laptop, where the reading screen is laid out as cards on the desk. */
export async function laptopStoredBookReopensOnOneLoadingPage(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, motion: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 2500 });
  const frames = await reopenWatched(page);
  const covered = frames.filter((f) => f.title !== null);
  assert.deepEqual(distinct(covered.map((f) => f.title)).length, 1, `the title stays in one place: ${JSON.stringify(distinct(covered.map((f) => f.title)))}`);
  assert.deepEqual(distinct(frames.map((f) => f.paper)).length, 1, `the page's paper starts in one place: ${JSON.stringify(distinct(frames.map((f) => f.paper)))}`);
  assert.deepEqual(distinct(frames.map((f) => f.foot)).length, 1, `the footline's card starts in one place: ${JSON.stringify(distinct(frames.map((f) => f.foot)))}`);
  assert.deepEqual(frames.filter((f) => f.blank), [], 'no frame shows the reading screen blank');
}

/**
 * A Korean book waits for its language pack under the loading page, which names the pack as its last step: no blank
 * page, no second loading page, and the footline says nothing until the page is finished. Once the pack is ready the
 * loading page lifts onto the page with its words.
 */
export async function phoneKoreanBookWaitsForItsPackUnderTheLoadingPage(ctx) {
  const missing = kiwiModel.files.map((f) => join(ctx.buildDir, 'kiwi', kiwiModel.version, f.name)).filter((path) => !existsSync(path));
  assert.deepEqual(missing, [], 'the Kiwi model is in the build: run `npm run kiwi-model`, then build again (not --reuse)');
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  const release = page.holdRequests(`/kiwi/${kiwiModel.version}/`);
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [KOREAN]);
  await page.waitFor(() => document.querySelector('[data-hl-finishing]'), { timeout: 30_000, message: 'the loading page waits for the pack' });
  await page.waitFor(() => /Korean language pack/.test(document.querySelector('.hl-loading-overlay.first .hl-opening-steps [aria-current="step"]')?.textContent ?? ''), { message: 'the last step names the pack' });
  const held = await page.evaluate(() => ({
    second: document.querySelector('.language-pack-progress') !== null,
    place: document.querySelector('#footline .footline-place')?.textContent ?? null,
  }));
  assert.equal(held.second, false, 'no second loading page');
  assert.equal(held.place, '', 'the footline says nothing until the page is finished');
  // A wait this long says what makes it slow (Ane, 18 Dec), in a place kept for it from the start: nothing moves.
  const steps = () => document.querySelector('.hl-loading-overlay.first .hl-opening-steps')?.getBoundingClientRect().top ?? null;
  const stepsBefore = await page.evaluate(steps);
  await page.waitFor(() => document.querySelector('.hl-loading-overlay.first .hl-opening-note.shown'), { timeout: 10_000, message: 'the slow-opening line shows' });
  const note = await page.evaluate(() => {
    const line = document.querySelector('.hl-loading-overlay.first .hl-opening-note');
    return { text: line?.textContent ?? '', seen: line ? getComputedStyle(line).visibility : null };
  });
  assert.match(note.text, /Korean language pack/, 'the line names the Korean pack');
  assert.equal(note.seen, 'visible');
  assert.equal(await page.evaluate(steps), stepsBefore, 'the steps did not move when the line showed');
  release();
  await page.waitFor(() => document.querySelector('.hl-loading-overlay.first') === null, { timeout: 120_000, message: 'the loading page lifted' });
  assert.ok((await page.evaluate(() => window.__e2e.words().length)) > 0, 'the page has its words');
}

/**
 * A first visit (launch checklist F2): the start page takes over from index.html's header with no fade of its own.
 * It faded in once under the header, from the page's bare colour, before 20 Dec.
 */
export async function phoneFirstVisitStartPageDoesNotFadeIn(ctx) {
  const page = await ctx.newPage();
  // Motion as most phones have it: the tests start with reduced motion, which has no fades to see.
  await page.setReducedMotion(false);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__fades = [];
(function sample() {
  const start = document.querySelector('.upload-area:not(.hidden)');
  if (start) window.__fades.push(start.getAnimations().map((a) => a.animationName ?? '').join(',') || '-');
  if (window.__fades.length < 600) requestAnimationFrame(sample);
})();`,
  });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area .upload-browse'), { timeout: 30_000, message: 'the start page' });
  await page.settled({ atLeast: 500 });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const fades = await page.evaluate(() => window.__fades);
  assert.ok(fades.length > 0, 'the start page was never seen');
  assert.deepEqual(distinct(fades), ['-'], `the start page animated as it first showed: ${distinct(fades).join(' ')}`);
}

/**
 * The loading page lifts onto the words the language pack gives, and no reader sees them change: it lifted while the
 * saved words were moved to their dictionary forms, before the page was split again (26 Dec 2026).
 */
export async function phoneKoreanWordsAreThePacksWhenTheLoadingPageLifts(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page' });
  await page.evaluate(() => {
    // Kiwi takes the polite ending off verbs; the simpler split without it leaves it on.
    window.__seen = [];
    (function sample() {
      const words = window.__e2e.words().map((span) => span.dataset.word);
      if (words.length > 0 && document.querySelector('.hl-loading-overlay.first') === null) window.__seen.push(words.filter((word) => word.endsWith('습니다')).length);
      requestAnimationFrame(sample);
    })();
  });
  await page.openBook(KOREAN, { timeout: 30_000 });
  await page.waitFor(() => window.__seen.length > 30, { timeout: 120_000, message: 'the loading page lifted' });
  assert.deepEqual(await page.evaluate(() => [...new Set(window.__seen)]), [0], 'words with a polite ending, in each frame after the loading page');
}
