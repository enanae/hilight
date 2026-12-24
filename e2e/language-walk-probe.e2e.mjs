/**
 * A red-team run, not a test: a random walk of a reader's actions in every language's starter book, on a phone by
 * touch and on a laptop by mouse and keys (Ane, 21 Dec 2026: "consider every language and input type as its own special
 * case"; "glitches lags and crashes or confusion moments where the app acts unexpectedly"). Each step is one action:
 * tap or click a word, hold one, mark it, Next or Previous word, open a place and close it, scroll, Escape, reload.
 * After each step the page is checked: no error in the console, the page still answers, Escape still closes what is
 * open. Prints a WALK line per language and input with what went wrong and the steps that led there.
 *
 * What the walk starts from (WALK_START; Ane, 21 Dec night: vary the walks):
 *  - starter: the language's short starter book, on an empty device (the default);
 *  - long: a novel of about a million characters, made from the starter, for a reader with WALK_WORDS saved words
 *    (5,000 unless set), restored from a backup as a reader moving to a new device does;
 *  - files: the other kinds of file a reader opens (PDF, Kindle, text in older encodings, subtitles), each in its own
 *    language, in place of the languages;
 *  - vertical: the books set in vertical lines (Traditional Chinese, Japanese in one chapter and in two), in place
 *    of the languages.
 * Besides the reader's actions, the walk turns or resizes the screen in the middle of a hold, cuts the network or
 * slows it, and comes back after days or weeks away.
 *
 *   node e2e/run.mjs --files=language-walk-probe.e2e.mjs
 *   WALK_ONLY=ar,ja WALK_STEPS=60 WALK_SEED=7 node e2e/run.mjs --files=language-walk-probe.e2e.mjs
 *   WALK_START=long WALK_WORDS=20000 WALK_ONLY=zh,es node e2e/run.mjs --files=language-walk-probe.e2e.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { longBookReader } from './fixtures/long-books.mjs';

export const onlyWhenNamed = true;
export const knownDefects = {};
export const timeouts = { aReaderWalksEveryLanguage: 3_600_000, aLongSessionStaysWell: 7_200_000 };

const STEPS = Number(process.env.WALK_STEPS ?? 40);
/** Stop after the first problem, to look at the page as it is then (screenshot in WALK_SHOT). */
const STOP_AT_PROBLEM = process.env.WALK_STOP === '1';
/** CPU slowdown, as an older phone (4 = four times slower); with it, each step's longest task is reported as a lag. */
const SLOWDOWN = Number(process.env.WALK_SLOWDOWN ?? 1);
/** A task this long or longer, ms, is a lag worth naming (at the slowdown asked for). */
const LAG_MS = Number(process.env.WALK_LAG_MS ?? 500);
/** Collects the page's long tasks (Long Tasks API) from its first moment, also after each reload. */
const LONG_TASKS = `window.__longTasks = []; try { new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__longTasks.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true }); } catch {}`;
const SEED = Number(process.env.WALK_SEED ?? 1);
const ONLY = process.env.WALK_ONLY ? new Set(process.env.WALK_ONLY.split(',')) : null;
const INPUTS = (process.env.WALK_INPUTS ?? 'touch,mouse').split(',');
const START = process.env.WALK_START ?? 'starter';
/** With WALK_START=langfiles: only these kinds of file (azw3,srt,vtt,txt,pdf). */
const KINDS = process.env.WALK_KINDS ? new Set(process.env.WALK_KINDS.split(',')) : null;
const WORDS = Number(process.env.WALK_WORDS ?? 5000);
/** Languages that ask for their language pack before the first book. */
const PACKED = new Set(['ja', 'ko', 'zh']);
const FILE = (name) => new URL(`./fixtures/files/${name}`, import.meta.url).pathname;
/** The other kinds of file, each with its language: [name, path (or a ctx.books key), language]. */
const FILES = [
  ['pdf', 'pdf', 'es'],
  ['azw3', FILE('el-reloj-de-la-montana.azw3'), 'es'],
  ['mobi', FILE('el-reloj-de-la-montana.mobi'), 'es'],
  ['txt-utf8', FILE('la-casa-del-rio.txt'), 'es'],
  ['txt-windows-1251', FILE('bolshoy-dom.txt'), 'ru'],
  ['txt-shift-jis', FILE('eki-no-asa.txt'), 'ja'],
  ['srt', FILE('la-casa-del-rio.srt'), 'es'],
  ['vtt', FILE('la-casa-del-rio.vtt'), 'es'],
];
const LANGUAGES = ['ar', 'da', 'de', 'en', 'es', 'fi', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt', 'ru', 'sv', 'th', 'tr', 'uk', 'vi', 'zh'];
const STARTER = (code) => new URL(`../public/starters/${code}.epub`, import.meta.url).pathname;
const SIZES = { touch: { width: 375, height: 812 }, mouse: { width: 1280, height: 800 }, keyboard: { width: 1280, height: 800 } };

/** Every key a reader might press on the reading screen by chance or on purpose: the shortcuts and the rest. */
const ANY_KEY = [...'abcdefghijklmnopqrstuvwxyz0123456789', ',', '?', '+', '=', '/', ' ', 'Enter', 'Tab', 'PageDown', 'PageUp', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'Backspace'];

/** A small seeded random number generator, so that a walk that found something can be walked again. */
function random(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 2 ** 32;
  };
}

/** A word on screen, clear of anything over it, picked by `r`. */
async function wordOnScreen(page, r) {
  return page.evaluate((pick) => {
    const h = window.__e2e;
    const words = h.words().filter((s) => {
      if (!h.inView(s)) return false;
      const b = s.getBoundingClientRect();
      return s.contains(h.root().elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
    });
    const span = words[Math.floor(pick * words.length)];
    return span ? { ...h.rect(span), word: span.textContent } : null;
  }, r);
}

/** What is open: the word's card or sheet, a place, a dialog. */
const openState = (page) =>
  page.evaluate(() => ({
    popup: window.__e2e.popup() !== null,
    // The What's new card lies over the footline by design: a reader puts it away before pressing Menu.
    place: [...document.querySelectorAll('#vocab-panel.open, #toc-panel.open, #text-sheet.open, .practice-content[open], dialog[open], .what-changed')].map((e) => e.id || e.className.split(' ')[0]),
  }));

/** Reload, and wait for what was shown to come back: the book, or the start page when the book was closed (H). */
async function reloadAsShown(page, timeout) {
  const reading = await page.evaluate(() => window.__e2e.words().length > 0);
  await page.reload();
  if (reading) await page.waitForBook({ timeout });
  else await page.waitFor(() => document.querySelector('#upload-area, .start-screen, .start-back'), { timeout, message: 'the start page back' });
}

/** Laptop window sizes a reader drags the window to. */
const LAPTOP_SIZES = [[1280, 800], [900, 700], [1440, 900], [700, 900], [1024, 600]];

/** The screen's size now, for the page: a phone turned on its side, or a laptop window resized. */
async function setSize(page, size, mobile) {
  await page.session.send('Emulation.setDeviceMetricsOverride', {
    width: size.width,
    height: size.height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
    screenOrientation: mobile ? { type: size.width > size.height ? 'landscapeSecondary' : 'portraitPrimary', angle: size.width > size.height ? 90 : 0 } : undefined,
  });
}

/** The world around the reader: the screen turned or resized mid-action, the network cut or slowed, days away. */
function worldActions(page, input, r, world) {
  return {
    async resize() {
      const touch = input === 'touch';
      const next = touch ? { width: world.size.height, height: world.size.width } : (([width, height]) => ({ width, height }))(LAPTOP_SIZES[Math.floor(r() * LAPTOP_SIZES.length)]);
      // In the middle of a hold on a word, as a phone turns while the finger is still down.
      const w = input === 'keyboard' ? null : await wordOnScreen(page, r());
      if (w && touch) await page.touch('touchStart', [{ x: w.x, y: w.y }]);
      if (w && !touch) await page.mouse('mousePressed', w.x, w.y, { button: 'left', buttons: 1, clickCount: 1 });
      await sleep(150 + r() * 400);
      await setSize(page, next, touch);
      world.size = next;
      await sleep(200);
      if (w && touch) await page.touch('touchEnd', []);
      if (w && !touch) await page.mouse('mouseReleased', w.x, w.y, { button: 'left', buttons: 0, clickCount: 1 });
      return `${next.width}x${next.height}${w ? ` during a hold on ${w.word}` : ''}`;
    },
    async network() {
      const kind = ['offline', 'slow', 'online'][Math.floor(r() * 3)];
      await page.session.send('Network.emulateNetworkConditions', {
        offline: kind === 'offline',
        latency: kind === 'slow' ? 1500 : 0,
        downloadThroughput: kind === 'slow' ? 20_000 : -1,
        uploadThroughput: kind === 'slow' ? 10_000 : -1,
      });
      world.network = kind;
      return kind;
    },
    async timeAway() {
      const days = [1, 3, 15, 40, 120][Math.floor(r() * 5)];
      world.days += days;
      // Every new document of the tab runs that much later than the real clock (as back-after-a-break.e2e.mjs).
      await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `(() => { const Real = Date; class Later extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + ${days * 86_400_000}])); } static now() { return Real.now() + ${days * 86_400_000}; } } window.Date = Later; })();`,
      });
      const started = Date.now();
      await reloadAsShown(page, 120_000);
      const took = Date.now() - started;
      if (process.env.WALK_STOP === '1') console.log('WALK timeAway reload took', took, 'ms');
      return `${days} days later (${world.days} days in all)${took > 5000 ? `, book shown after ${took} ms` : ''}`;
    },
  };
}

/** The same actions with the keyboard alone, as a reader who never takes the mouse does. */
function keyActions(page, r) {
  const press = async (key, shift = r() < 0.15) => {
    // With Shift, a letter comes as its capital, as a keyboard sends it.
    await page.key(shift && /^[a-z]$/.test(key) ? key.toUpperCase() : key, { shift });
    return `${shift ? 'Shift+' : ''}${key === ' ' ? 'Space' : key}`;
  };
  const pick = (list) => list[Math.floor(r() * list.length)];
  return {
    tapWord: () => press(pick(['Tab', 'Enter']), false),
    holdWord: () => press(pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']), true),
    markLevel: () => press(pick(['1', '2', '3', '4', '5', '0']), r() < 0.3),
    nextWord: () => press(pick(['ArrowRight', 'ArrowLeft', 'n', 'p', 'm']), false),
    openPlace: () => press(pick(['t', 'v', 's', 'l', 'k', 'r', 'h', 'w', '?', ','])),
    scroll: () => press(pick([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End'])),
    escape: () => press('Escape', false),
    reload: () => press(pick(ANY_KEY)),
  };
}

function actions(page, input, r, world) {
  const around = worldActions(page, input, r, world);
  if (input === 'keyboard') return { ...keyActions(page, r), ...around };
  const touch = input === 'touch';
  return {
    ...around,
    async tapWord() {
      const w = await wordOnScreen(page, r());
      if (!w) return 'no word on screen';
      await page.click(w.x, w.y);
      return w.word;
    },
    async holdWord() {
      const w = await wordOnScreen(page, r());
      if (!w) return 'no word on screen';
      if (touch) await page.longPress(w.x, w.y);
      else await page.rightClick(w.x, w.y);
      return w.word;
    },
    async markLevel() {
      const level = ['Learning', 'Known', 'Unknown'][Math.floor(r() * 3)];
      if (!touch) {
        await page.key(level === 'Learning' ? '1' : level === 'Known' ? '2' : '0');
        return `key for ${level}`;
      }
      const has = await page.evaluate(() => Boolean(window.__e2e.popup()?.querySelector('.level-band')));
      if (!has) return 'no card';
      const pressed = await page.clickButton(level, { within: '.hl-popup .level-band', partial: true, timeout: 2000 }).then(() => true, () => false);
      if (pressed) return level;
      // No such button: say what the band held, to tell a probe's miss from a missing button.
      const held = await page.evaluate(() => [...(window.__e2e.popup()?.querySelectorAll('.level-band button') ?? [])].map((b) => {
        const r = b.getBoundingClientRect();
        return `${b.getAttribute('aria-label') ?? b.textContent}@${Math.round(r.top)}/${innerHeight}`;
      }).join(','));
      return `${level} not pressable [${held}]`;
    },
    async nextWord() {
      if (!touch) {
        await page.key(r() < 0.8 ? 'ArrowRight' : 'ArrowLeft');
        return 'arrow';
      }
      const name = r() < 0.8 ? 'Next word' : 'Previous word';
      const there = await page.evaluate((n) => [...(window.__e2e.popup()?.querySelectorAll('button') ?? [])].some((b) => (b.getAttribute('aria-label') ?? b.textContent).includes(n)), name);
      if (!there) return 'no card';
      await page.clickButton(name, { within: '.hl-popup', partial: true }).catch(() => {});
      return name;
    },
    async openPlace() {
      // From inside a place (Practice is a dialog on a phone) the reader closes it first, as the menu is under it.
      await closeAll(page);
      // The What's new card waits for a word's card to close and then comes up over the footline: close it too.
      await page.settled({ atLeast: 700 }).catch(() => {});
      await closeAll(page);
      const place = ['Vocabulary', 'Contents', 'Practice', 'Text'][Math.floor(r() * 4)];
      await page.openPlace(place).catch((e) => {
        throw new Error(`${place} did not open: ${e.message}`);
      });
      await page.settled({ atLeast: 300 });
      return place;
    },
    async scroll() {
      await page.evaluate((d) => document.querySelector('.epub-scroller')?.scrollBy(0, d), (r() - 0.3) * 1200);
      return 'scrolled';
    },
    async escape() {
      await page.key('Escape');
      return 'Escape';
    },
    async reload() {
      await reloadAsShown(page, 30_000);
      return 'reloaded';
    },
  };
}

/**
 * Not the app's faults: the stand-in dictionary has no page for most words, Chrome holds back vibration before a tap,
 * the test browser blocks the voice download (the reader is told and offered Try again), and Chrome logs each request
 * that a cut network fails (the app tells the reader where it matters, as for a starter book offline).
 */
const NOISE = /Failed to load resource: the server responded with a status of 404|navigator\.vibrate|ERR_BLOCKED_BY_CLIENT|the built-in voice could not speak: DownloadError|ERR_INTERNET_DISCONNECTED/;

const WEIGHTS = [['tapWord', 6], ['holdWord', 2], ['markLevel', 5], ['nextWord', 6], ['openPlace', 2], ['scroll', 2], ['escape', 3], ['reload', 0.5], ['resize', 1], ['network', 1], ['timeAway', 0.4]];

function pickAction(r) {
  const total = WEIGHTS.reduce((s, [, w]) => s + w, 0);
  let at = r() * total;
  for (const [name, w] of WEIGHTS) if ((at -= w) < 0) return name;
  return 'escape';
}

/** Escape until nothing is open; what stays open after five is a place the reader cannot leave by keys. */
async function closeAll(page) {
  for (let i = 0; i < 5; i++) {
    const open = await openState(page);
    if (!open.popup && open.place.length === 0) return null;
    await page.key('Escape');
    await page.settled({ atLeast: 200 }).catch(() => {});
  }
  const open = await openState(page);
  return !open.popup && open.place.length === 0 ? null : `still open after 5 Escapes: ${JSON.stringify(open)}`;
}

/** Open a file from the start page; a language with no spaces between words is asked for its language pack first. */
async function openFile(page, path, language) {
  const started = Date.now();
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [path]);
  if (!PACKED.has(language)) return;
  // Brought into view first, as a reader scrolls to it: with the phone turned sideways the answers are below the screen.
  await page.waitFor(() => document.querySelector('.word-list-question .btn-primary'), { timeout: 120_000, message: 'the pack question' }).catch(() => {});
  await page.evaluate(() => document.querySelector('.word-list-question .btn-primary')?.scrollIntoView({ block: 'center' }));
  const asked = await page.clickButton('Download and start reading', { within: '.word-list-question', timeout: 120_000 }).then(() => true, () => false);
  if (!asked && process.env.WALK_ASKED === '1') console.log('WALK question as shown', JSON.stringify(await page.evaluate(() => ({ q: document.querySelector('.word-list-question')?.outerHTML.slice(0, 1500), online: navigator.onLine }))));
  if (process.env.WALK_ASKED === '1') console.log(`WALK ${language} pack question ${asked ? `answered ${Date.now() - started} ms after the file was chosen` : 'never seen'}`);
}

/** The long novel for a reader with WORDS saved words: Restore from backup, then Continue reading. */
async function openLongBook(page, language) {
  const { backup } = longBookReader(language, { words: WORDS });
  const path = join(tmpdir(), `hilight-walk-long-${language}.json`);
  writeFileSync(path, JSON.stringify(backup));
  if (PACKED.has(language)) {
    await page.evaluate((code) => localStorage.setItem('hilight-analysers', JSON.stringify({ [code]: 'yes' })), language);
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore from backup on the start screen' });
  await page.setInputFiles('.start-back .backup-open-input', [path]);
  await page.waitFor(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Add from this backup')) || null, { timeout: 120_000, message: 'the backup read' });
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Add from this backup')).click());
  await page.waitFor(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup') || null, { timeout: 300_000, message: 'the backup added' });
  await page.escapeOut({ message: 'Backups closed' });
  await page.clickButton('Continue reading', { timeout: 10_000 });
}

/** What each walk starts from: [label, language, open(page)]. WALK_START=vertical: the books set in vertical lines. */
function subjects(ctx) {
  if (START === 'langfiles') {
    // Each language's own files, made beforehand from its starter book into WALK_FILES_DIR/<language>/ (a Kindle book,
    // subtitles, plain text, and a PDF where the language's letters fit a PDF's standard font).
    const dir = process.env.WALK_FILES_DIR;
    if (!dir) throw new Error('WALK_START=langfiles needs WALK_FILES_DIR');
    return LANGUAGES.filter((language) => !ONLY || ONLY.has(language)).flatMap((language) =>
      (existsSync(join(dir, language)) ? readdirSync(join(dir, language)) : [])
        .filter((name) => /\.(azw3|srt|vtt|txt|pdf)$/.test(name) && (!KINDS || KINDS.has(name.split('.').pop())))
        .map((name) => [name, language, (page) => openFile(page, join(dir, language, name), language)]),
    );
  }
  if (START === 'files') {
    return FILES.filter(([name]) => !ONLY || ONLY.has(name)).map(([name, path, language]) => [name, language, (page) => openFile(page, ctx.books[path] ?? path, language)]);
  }
  if (START === 'vertical') {
    // Books set in vertical lines: Traditional Chinese, and Japanese in one chapter and in two.
    const books = [['zh-vertical', 'chineseVertical', 'zh'], ['ja-vertical', 'japanese', 'ja'], ['ja-vertical-chapters', 'japaneseChapters', 'ja']];
    return books.filter(([name]) => !ONLY || ONLY.has(name)).map(([name, book, language]) => [name, language, (page) => openFile(page, ctx.books[book], language)]);
  }
  const open = START === 'long' ? openLongBook : (page, language) => openFile(page, STARTER(language), language);
  return LANGUAGES.filter((language) => !ONLY || ONLY.has(language)).map((language) => [language, language, (page) => open(page, language)]);
}

export async function aReaderWalksEveryLanguage(ctx) {
  const found = [];
  for (const [label, lang, open] of subjects(ctx)) {
    for (const input of INPUTS) {
      const r = random(SEED * 7919 + label.length * 131 + LANGUAGES.indexOf(lang) * 31 + input.length);
      const page = await ctx.newPage({ ...SIZES[input], mobile: input === 'touch', formTables: 'real' });
      const world = { size: { ...SIZES[input] }, network: 'online', days: 0 };
      const trail = [];
      const problems = [];
      const lags = [];
      try {
        if (STOP_AT_PROBLEM) {
          // Each press's events, as the window sees them last: whether something stopped or cancelled them.
          await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `window.__presses = []; for (const type of ['pointerdown', 'pointerup', 'click']) {
              window.addEventListener(type, (e) => window.__presses.push({ type, at: Math.round(performance.now()), target: (e.composedPath()[0]?.className ?? '') + '', prevented: e.defaultPrevented, seenAtWindow: true }), false);
              window.addEventListener(type, (e) => window.__presses.push({ type, at: Math.round(performance.now()), target: (e.composedPath()[0]?.className ?? '') + '', capture: true }), true);
            }`,
          });
        }
        await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: LONG_TASKS });
        await page.goto(ctx.appUrl);
        await open(page);
        await page.waitForBook({ timeout: 120_000 });
        await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the book ready to read' });
        // The app works offline once its service worker holds its files: only then is a cut network the reader's case.
        await page.waitForOfflineReady().catch(() => problems.push('the app never became ready to work offline'));
        await page.settled({ atLeast: 500, timeout: 10_000 }).catch(() => {});
        const act = actions(page, input, r, world);
        // Slowed only once the book is open: opening is measured elsewhere (speed budget, long-book-memory).
        if (SLOWDOWN > 1) await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
        await page.evaluate(() => (window.__longTasks = []));
        for (let step = 1; step <= STEPS; step++) {
          const name = pickAction(r);
          const errorsBefore = page.errors.length;
          const started = Date.now();
          let said;
          try {
            said = await Promise.race([act[name](), sleep(20_000).then(() => {
              throw new Error('no answer in 20 s');
            })]);
          } catch (error) {
            problems.push(`step ${step} ${name}: ${error.message.split('\n').slice(0, 4).join(' / ')}`);
          }
          await page.settled({ atLeast: 150, timeout: 5000 }).catch(() => problems.push(`step ${step} ${name}: never settled`));
          trail.push(`${name}(${said ?? '!'})${Date.now() - started > 3000 ? ` ${Date.now() - started} ms` : ''}`);
          const longest = await page.evaluate(() => Math.max(0, ...(window.__longTasks ?? []).splice(0))).catch(() => 0);
          if (longest >= LAG_MS) lags.push(`${name}(${said ?? '!'}) ${longest} ms`);
          const fresh = page.errors.slice(errorsBefore).filter((e) => !NOISE.test(e));
          if (fresh.length) problems.push(`step ${step} ${name}: ${fresh.join(' | ').slice(0, 400)}`);
          if (STOP_AT_PROBLEM && problems.length) {
            console.log('WALK STATE', JSON.stringify(await page.evaluate(() => ({
              active: document.activeElement?.outerHTML.slice(0, 200),
              open: [...document.querySelectorAll('[open], .open, #desk, .hl-popup, dialog')].map((e) => e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 60)),
              toast: document.querySelector('.message-line, .toast')?.textContent?.slice(0, 200),
              desk: document.querySelector('#btn-desk')?.outerHTML.slice(0, 300),
              text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 600),
              words: window.__e2e.words().length,
              busy: window.__e2e.busy(),
              presses: (window.__presses ?? []).slice(-12),
            }))));
            // Does a second press work? A press that is lost once differs from a control that is dead.
            const again = await page.openPlace('Contents').then(() => 'a second press opened it', (e) => `a second press failed too: ${e.message.split('\n')[0]}`);
            console.log('WALK AGAIN', again);
            break;
          }
          if (step % 10 === 0) {
            const stuck = await closeAll(page);
            if (stuck) problems.push(`step ${step}: ${stuck}`);
          }
        }
      } catch (error) {
        problems.push(`walk stopped: ${error.message.split('\n')[0]}`);
      }
      const alive = await Promise.race([page.evaluate(() => 1).then(() => true, () => false), sleep(5000).then(() => false)]);
      if (!alive) problems.push('the page no longer answers');
      console.log(`WALK ${START === 'starter' ? '' : START + ' '}${label} ${input}: ${problems.length === 0 ? 'clean' : problems.length + ' problems'}`);
      for (const p of problems) console.log(`   ${p}`);
      if (problems.length || process.env.WALK_TRAIL === '1') console.log(`   trail: ${trail.join(' > ')}`);
      if (lags.length) console.log(`   lags (longest task >= ${LAG_MS} ms at ${SLOWDOWN}x): ${lags.join(' | ')}`);
      if (problems.length) found.push(`${label} ${input}`);
      await page.close().catch(() => {});
    }
  }
  console.log(`WALK done: ${found.length ? `problems in ${found.join(', ')}` : 'every walk clean'}`);
}

/** The memory of Chrome's largest page process in MB, or null where `ps` cannot tell. */
function pageProcessMb() {
  try {
    const lines = execFileSync('ps', ['-eo', 'rss=,args='], { encoding: 'utf8' }).split('\n');
    const sizes = lines.filter((line) => line.includes('--type=renderer')).map((line) => Number(line.trim().split(/\s+/)[0]) / 1024);
    return sizes.length > 0 ? Math.round(Math.max(...sizes)) : null;
  } catch {
    return null;
  }
}

/** The books of a long session, in turn (SESSION_BOOKS, comma list of starter languages; "long" is the long novel). */
const SESSION_BOOKS = (process.env.SESSION_BOOKS ?? 'long,de,ko,fr,ja,es,zh,ar,long,ru,th,vi').split(',');
const SESSION_ROUNDS = Number(process.env.SESSION_ROUNDS ?? SESSION_BOOKS.length);

/**
 * A long session in one page, as a reader's hour of mixed use (coordinator, 22 Dec 2026: crash cover, "long sessions"):
 * the long novel for a reader with WALK_WORDS saved words, then one book after another in other languages (their
 * packs on), each read for WALK_STEPS random steps (marks, Next word, Vocabulary, Practice, Contents, scrolling,
 * reloads, days away, the network cut), and the phone put to sleep and woken between books. After each book the
 * page's memory is printed: what it holds after a collection (heap), its elements, and Chrome's page process.
 */
export async function aLongSessionStaysWell(ctx) {
  const input = INPUTS[0];
  const page = await ctx.newPage({ ...SIZES[input], mobile: input === 'touch', formTables: 'real' });
  const world = { size: { ...SIZES[input] }, network: 'online', days: 0 };
  const r = random(SEED * 104_729);
  const problems = [];
  const started = Date.now();
  const memory = async (label) => {
    await page.session.send('HeapProfiler.collectGarbage').catch(() => {});
    const { usedSize } = await page.session.send('Runtime.getHeapUsage').catch(() => ({ usedSize: 0 }));
    const elements = await page.evaluate(() => document.getElementsByTagName('*').length + [...document.querySelectorAll('*')].reduce((n, e) => n + (e.shadowRoot?.querySelectorAll('*').length ?? 0), 0)).catch(() => -1);
    console.log(`SESSION ${label.padEnd(18)} ${Math.round((Date.now() - started) / 60_000)} min  heap ${Math.round(usedSize / 1e6)} MB  elements ${elements}  page process ${pageProcessMb() ?? '?'} MB  problems ${problems.length}`);
  };
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: LONG_TASKS });
  await page.goto(ctx.appUrl);
  for (let round = 0; round < SESSION_ROUNDS; round++) {
    const book = SESSION_BOOKS[round % SESSION_BOOKS.length];
    const language = book === 'long' ? 'es' : book;
    try {
      await page.session.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      world.network = 'online';
      if (round === 0) await openLongBook(page, 'es');
      else {
        // Back to the start page, and the next book from there, as a reader choosing another book.
        await closeAll(page);
        if (await page.evaluate(() => window.__e2e.words().length > 0)) await page.key('h');
        await page.waitFor(() => document.querySelector('#upload-area, .start-screen, .start-back'), { timeout: 20_000, message: 'the start page' });
        if (book === 'long') await page.clickButton('Long book (es)', { timeout: 10_000 }).catch(() => page.clickButton('Continue reading', { timeout: 10_000 }));
        else await openFile(page, STARTER(book), language);
      }
      await page.waitForBook({ timeout: 180_000 });
      await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 300_000, message: 'the book ready to read' });
      await page.settled({ atLeast: 500, timeout: 10_000 }).catch(() => {});
      const act = actions(page, input, r, world);
      for (let step = 1; step <= STEPS; step++) {
        const name = pickAction(r);
        const errorsBefore = page.errors.length;
        try {
          await Promise.race([act[name](), sleep(30_000).then(() => { throw new Error('no answer in 30 s'); })]);
        } catch (error) {
          problems.push(`${book} step ${step} ${name}: ${error.message.split('\n')[0]}`);
        }
        await page.settled({ atLeast: 150, timeout: 5000 }).catch(() => {});
        const fresh = page.errors.slice(errorsBefore).filter((e) => !NOISE.test(e));
        if (fresh.length) problems.push(`${book} step ${step} ${name}: ${fresh.join(' | ').slice(0, 300)}`);
      }
      // Asleep for a while and woken, as a phone put down between books.
      await page.session.send('Page.setWebLifecycleState', { state: 'frozen' });
      await sleep(5000);
      await page.session.send('Page.setWebLifecycleState', { state: 'active' });
      await sleep(1500);
      const alive = await Promise.race([page.evaluate(() => 1).then(() => true, () => false), sleep(10_000).then(() => false)]);
      if (!alive) problems.push(`${book}: the page no longer answers after waking`);
    } catch (error) {
      const seen = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400)).catch(() => '?');
      problems.push(`${book}: ${error.message.split('\n')[0]} (on screen: ${seen})`);
      if (process.env.WALK_ASKED === '1') {
        console.log('SESSION stuck at', JSON.stringify(await page.evaluate(() => ({ hit: (() => { const b = [...document.querySelectorAll('.word-list-question button')][0]; if (!b) return 'no button'; const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], at: e ? e.tagName + '.' + String(e.className).slice(0, 80) : null, inert: [...document.querySelectorAll('[inert]')].map((x) => x.tagName + '#' + x.id + '.' + String(x.className).slice(0, 40)), dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.id + '.' + d.className), hidden: b.closest('[hidden]') !== null, vis: getComputedStyle(b).visibility, pe: getComputedStyle(b).pointerEvents }; })(), online: navigator.onLine, q: document.querySelector('.word-list-question')?.outerHTML.slice(0, 1200), now: new Date().toISOString(), presses: (window.__presses ?? []).slice(-8) })).catch(() => null)));
        const again = await page.clickButton('Download and start reading', { within: '.word-list-question', timeout: 5000 }).then(() => 'pressed again', (e) => `not pressable: ${e.message.split('\n')[0]}`);
        await page.waitForBook({ timeout: 60_000 }).then(() => console.log('SESSION second press:', again, '-> book shown'), () => console.log('SESSION second press:', again, '-> still no book'));
      }
    }
    await memory(`${round + 1} ${book}`);
  }
  for (const p of problems) console.log(`   ${p}`);
  console.log(`SESSION done: ${problems.length ? `${problems.length} problems` : 'clean'}`);
  await page.close().catch(() => {});
}
