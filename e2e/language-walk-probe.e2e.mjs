/**
 * A red-team run, not a test: a random walk of a reader's actions in every language's starter book, on a phone by
 * touch and on a laptop by mouse and keys (Ane, 21 Dec 2026: "consider every language and input type as its own special
 * case"; "glitches lags and crashes or confusion moments where the app acts unexpectedly"). Each step is one action:
 * tap or click a word, hold one, mark it, Next or Previous word, open a place and close it, scroll, Escape, reload.
 * After each step the page is checked: no error in the console, the page still answers, Escape still closes what is
 * open. Prints a WALK line per language and input with what went wrong and the steps that led there.
 *
 *   node e2e/run.mjs --files=language-walk-probe.e2e.mjs
 *   WALK_ONLY=ar,ja WALK_STEPS=60 WALK_SEED=7 node e2e/run.mjs --files=language-walk-probe.e2e.mjs
 */
import { setTimeout as sleep } from 'node:timers/promises';

export const onlyWhenNamed = true;
export const knownDefects = {};
export const timeouts = { aReaderWalksEveryLanguage: 3_600_000 };

const STEPS = Number(process.env.WALK_STEPS ?? 40);
const SEED = Number(process.env.WALK_SEED ?? 1);
const ONLY = process.env.WALK_ONLY ? new Set(process.env.WALK_ONLY.split(',')) : null;
const INPUTS = (process.env.WALK_INPUTS ?? 'touch,mouse').split(',');
const LANGUAGES = ['ar', 'da', 'de', 'en', 'es', 'fi', 'fr', 'hi', 'it', 'ja', 'ko', 'nb', 'nl', 'pl', 'pt', 'ru', 'sv', 'th', 'tr', 'vi', 'zh'];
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
    place: [...document.querySelectorAll('#vocab-panel.open, #toc-panel.open, #text-sheet.open, .practice-content[open], dialog[open]')].map((e) => e.id || e.className.split(' ')[0]),
  }));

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

function actions(page, input, r) {
  if (input === 'keyboard') return keyActions(page, r);
  const touch = input === 'touch';
  return {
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
      const has = await page.evaluate(() => window.__e2e.popup()?.querySelector('.level-band') !== null);
      if (!has) return 'no card';
      await page.clickButton(level, { within: '.hl-popup .level-band', partial: true }).catch(() => {});
      return level;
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
      await page.reload();
      await page.waitForBook({ timeout: 30_000 });
      return 'reloaded';
    },
  };
}

/**
 * Not the app's faults: the stand-in dictionary has no page for most words, Chrome holds back vibration before a tap,
 * and the test browser blocks the voice download (the reader is told and offered Try again).
 */
const NOISE = /Failed to load resource: the server responded with a status of 404|navigator\.vibrate|ERR_BLOCKED_BY_CLIENT|the built-in voice could not speak: DownloadError/;

const WEIGHTS = [['tapWord', 6], ['holdWord', 2], ['markLevel', 5], ['nextWord', 6], ['openPlace', 2], ['scroll', 2], ['escape', 3], ['reload', 0.5]];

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

export async function aReaderWalksEveryLanguage(ctx) {
  const found = [];
  for (const lang of LANGUAGES) {
    if (ONLY && !ONLY.has(lang)) continue;
    for (const input of INPUTS) {
      const r = random(SEED * 7919 + LANGUAGES.indexOf(lang) * 31 + input.length);
      const page = await ctx.newPage({ ...SIZES[input], mobile: input === 'touch', formTables: 'real' });
      const trail = [];
      const problems = [];
      try {
        await page.goto(ctx.appUrl);
        await page.setInputFiles('input[type="file"][accept*=".epub"]', [STARTER(lang)]);
        // Korean, Japanese and Chinese ask first whether to download their language pack.
        if (['ja', 'ko', 'zh'].includes(lang)) await page.clickButton('Download and start reading', { within: '.word-list-question', timeout: 20_000 }).catch(() => {});
        await page.waitForBook({ timeout: 120_000 });
        await page.settled({ atLeast: 500, timeout: 10_000 }).catch(() => {});
        const act = actions(page, input, r);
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
            problems.push(`step ${step} ${name}: ${error.message.split('\n')[0]}`);
          }
          await page.settled({ atLeast: 150, timeout: 5000 }).catch(() => problems.push(`step ${step} ${name}: never settled`));
          trail.push(`${name}(${said ?? '!'})${Date.now() - started > 3000 ? ` ${Date.now() - started} ms` : ''}`);
          const fresh = page.errors.slice(errorsBefore).filter((e) => !NOISE.test(e));
          if (fresh.length) problems.push(`step ${step} ${name}: ${fresh.join(' | ').slice(0, 400)}`);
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
      console.log(`WALK ${lang} ${input}: ${problems.length === 0 ? 'clean' : problems.length + ' problems'}`);
      for (const p of problems) console.log(`   ${p}`);
      if (problems.length) console.log(`   trail: ${trail.join(' > ')}`);
      if (problems.length) found.push(`${lang} ${input}`);
      await page.close().catch(() => {});
    }
  }
  console.log(`WALK done: ${found.length ? `problems in ${found.join(', ')}` : 'every walk clean'}`);
}
