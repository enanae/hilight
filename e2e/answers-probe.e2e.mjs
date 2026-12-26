/**
 * Every button of the app, pressed one by one, and how soon the screen answers (Ane, 25 Dec 2026). A measuring run, not
 * a test (answers-at-once.e2e.mjs is the test):
 *
 *   node e2e/run.mjs --files=answers-probe.e2e.mjs [part of a test's name]
 *
 * With the well-used reader and the full-size book it opens a screen, presses each button it has not pressed yet, those
 * a press brings up first, and goes on until none is left. Two ways to measure, by ANSWERS_MODE:
 *
 * - held (default): every save, file, request and worker is held back while the button is pressed (lib/answers.mjs).
 *   LATE is a press that showed nothing until they were let go; PART showed something at once and much more later.
 * - slow: the processor four times slower, and SLOW is a press whose next frame took over 200 ms. "held" is the longest
 *   the page was busy in one go after the press, and "in all" everything the press set going in the next moments.
 *
 * Pictures of each LATE and PART press go to $ANSWERS_OUT (default e2e/.artifacts/answers).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { clear, installHold, onStartPage, openWord, pressHeld, toChapterEnd, toStartPage } from './lib/answers.mjs';
import { LAPTOP, openFullReader, openPlace, PHONE, PLACES, settle } from './lib/full-reader.mjs';
import { openCopies, openSettingsAt } from './lib/settings.mjs';

export const onlyWhenNamed = true;

const SLOW = process.env.ANSWERS_MODE === 'slow';
const OUT = process.env.ANSWERS_OUT ?? join(import.meta.dirname, '.artifacts', 'answers');
const MOST_PRESSES = 70;
/** How much of the screen may still change late before the press is listed as PART. */
const LATE_SHARE = 0.02;
/** A frame this long after a press is felt as a wait (Interaction to Next Paint's "good" limit). */
const SLOW_MS = 200;

/** Not pressed: they leave the app, start a large download, or end the reader the sweep works with. */
const SKIP = /^(delete everything|start again|reload|download|report a problem|say hello)|google|wiktionary|github|share/i;

const WATCH_EVENTS = `(() => {
  const events = (window.__pressEvents = []);
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) events.push({ t: e.startTime, name: e.name, ms: e.duration });
  }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  const tasks = (window.__longTasks = []);
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) tasks.push({ t: e.startTime, ms: e.duration });
  }).observe({ type: 'longtask', buffered: true });
})();`;

async function watched(page) {
  await installHold(page);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH_EVENTS });
}

/**
 * The next button on screen that can be pressed and has not been: { key, name, x, y }, or null. Those in a long list
 * (more than eight of a kind) count as one kind, of which two are pressed. `newFirst`: the names seen before the last
 * press, so that what the press brought up is pressed first.
 */
function nextButton(page, pressed, before, elsewhere) {
  return page.evaluate(
    (pressed, before, skip, elsewhere) => {
      const SELECTOR = 'button, [role="button"], [role="radio"], [role="tab"], [role="checkbox"], [role="menuitem"], summary, label:has(> input), a[href^="#"]';
      const roots = [document, window.__e2e.root()].filter(Boolean);
      for (const row of roots.flatMap((r) => [...r.querySelectorAll('*')].filter((e) => e.shadowRoot))) if (!roots.includes(row.shadowRoot)) roots.push(row.shadowRoot);
      const hitAt = (x, y) => {
        let hit = document.elementFromPoint(x, y);
        while (hit?.shadowRoot) {
          const inner = hit.shadowRoot.elementFromPoint(x, y);
          if (!inner || inner === hit) break;
          hit = inner;
        }
        return hit;
      };
      const all = roots.flatMap((r) => [...r.querySelectorAll(SELECTOR)]);
      const kind = (e) => `${e.closest('[id], dialog')?.id || e.closest('dialog')?.className || ''}|${String(e.className).replace(/\s*(chosen|open|active)\b/g, '')}`;
      const counts = {};
      for (const e of all) counts[kind(e)] = (counts[kind(e)] ?? 0) + 1;
      const re = new RegExp(skip, 'i');
      const found = [];
      const perKind = {};
      for (const key of pressed) if (key.endsWith('|*')) perKind[key] = (perKind[key] ?? 0) + 1;
      for (const e of all) {
        const r = e.getBoundingClientRect();
        if (r.width < 4 || r.height < 4 || e.disabled || e.getAttribute('aria-disabled') === 'true') continue;
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
        const hit = hitAt(x, y);
        if (!hit || !(e.contains(hit) || hit.contains(e) && hit.closest('button') === e)) continue;
        const name = (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
        if (re.test(name) || (elsewhere && e.closest(elsewhere))) continue;
        // An option already chosen, and a handle that is dragged, have nothing to answer.
        const chosen = e.matches('[aria-pressed="true"], [aria-selected="true"], [aria-checked="true"], [aria-current]:not([aria-current="false"])') || (e.querySelector('input[type="radio"]')?.checked ?? false);
        if (chosen || /drag/.test(name)) continue;
        const many = counts[kind(e)] > 8;
        const key = many ? `${kind(e)}|*` : `${kind(e)}|${name.replace(/[\d.,]+/g, '#')}`;
        if (many ? (perKind[key] ?? 0) >= 2 : pressed.includes(key)) continue;
        // What closes the screen comes last.
        const closes = /^(close|back|done|home|cancel|‹)/i.test(name);
        found.push({ key, name, x, y, rank: (closes ? 2 : 0) + (before.includes(name) ? 1 : 0) });
      }
      found.sort((a, b) => a.rank - b.rank);
      return found[0] ?? null;
    },
    pressed,
    before,
    SKIP.source,
    elsewhere,
  );
}

const namesOnScreen = (page) =>
  page.evaluate(() =>
    [document, window.__e2e.root()].filter(Boolean).flatMap((r) => [...r.querySelectorAll('button, label, [role="tab"]')]).map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60)),
  );

/** Scroll what is on top one screen further; false at its end. */
const scrollOn = (page, within) =>
  page.evaluate((selector) => {
    const top = selector ? document.querySelector(selector) : document.querySelector('dialog[open]') ?? document.body;
    const scrollers = [top, ...(top?.querySelectorAll('*') ?? [])].filter((e) => e && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 4 && e.clientHeight > 100);
    const scroller = scrollers.sort((a, b) => b.clientHeight - a.clientHeight)[0];
    if (!scroller) return false;
    const was = scroller.scrollTop;
    scroller.scrollTop += scroller.clientHeight * 0.7;
    return scroller.scrollTop > was + 2 && scroller.scrollTop < scroller.clientHeight * 6;
  }, within);

async function pressSlowed(page, at) {
  const since = await page.evaluate(() => performance.now());
  await page.click(at.x, at.y);
  await page.settled({ atLeast: 400 });
  return page.evaluate((t) => {
    const tasks = window.__longTasks.filter((e) => e.t >= t).map((e) => Math.round(e.ms));
    return { ms: window.__pressEvents.filter((e) => e.t >= t).reduce((a, e) => Math.max(a, e.ms), 0), held: Math.max(0, ...tasks), inAll: tasks.reduce((a, ms) => a + ms, 0) };
  }, since);
}

/** The parts of the app swept under another name: their buttons are left out here. */
const otherPlaces = (within) =>
  [...PLACES.map(([, selector]) => selector), '#shelf', '#desk', '#footline', '#running-head', '.book-tabs', '.copies-place'].filter((selector) => !within || !selector.startsWith(within)).join(', ');

/** Press every button of one screen. `open` brings it up again whenever a press has left it. */
async function sweep(page, screen, { open, isOpen, within = null, elsewhere = otherPlaces(within) }, pressed) {
  let presses = 0;
  let before = [];
  let atEnd = 0;
  await open();
  while (presses < MOST_PRESSES) {
    const next = await nextButton(page, pressed, before, elsewhere);
    if (!next) {
      if (await scrollOn(page, within)) {
        await settle(page, 150);
        continue;
      }
      // The end of what is up: one step back, then this screen again from its top, and done when that finds nothing.
      if (++atEnd > 2) break;
      await clear(page);
      await open();
      before = [];
      continue;
    }
    atEnd = 0;
    presses++;
    pressed.push(next.key);
    before = await namesOnScreen(page);
    const name = `${screen}: ${next.name || next.key}`;
    try {
      if (SLOW) {
        const { ms, held, inAll } = await pressSlowed(page, next);
        console.log(`ANSWER ${ms > SLOW_MS ? 'SLOW' : 'ok'} ${ms} ms, held ${held}, in all ${inAll}  ${name}`);
      } else {
        const { atOnce, later, pictures } = await pressHeld(page, next);
        const verdict = atOnce === 0 ? (later === 0 ? 'NOTHING' : 'LATE') : later > LATE_SHARE ? 'PART' : 'ok';
        console.log(`ANSWER ${verdict} at once ${(atOnce * 100).toFixed(2)}%, later ${(later * 100).toFixed(2)}%  ${name}`);
        if (verdict !== 'ok') {
          mkdirSync(OUT, { recursive: true });
          const file = `${page.mobile ? 'phone' : 'laptop'}-${name}`.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 90);
          for (const [when, png] of Object.entries(pictures)) writeFileSync(join(OUT, `${file}-${verdict}-${when}.png`), png);
        }
      }
    } catch (error) {
      console.log(`ANSWER ERROR ${name}: ${String(error.message).split('\n')[0].slice(0, 160)}`);
    }
    if (!(await isOpen())) {
      const more = await nextButton(page, pressed, before, elsewhere);
      // A screen the press opened is swept too, as long as it has new buttons; otherwise back to where it started.
      if (!more) {
        await clear(page);
        await open();
        before = [];
      }
    }
  }
  console.log(`ANSWER swept ${screen}: ${presses} presses`);
}

const shown = (page, selector) => () => page.evaluate((s) => document.querySelector(s) !== null, selector);

const place = (page, name, selector) => ({
  within: selector,
  isOpen: shown(page, selector),
  open: async () => {
    if (await page.evaluate((s) => document.querySelector(s) !== null, selector)) return;
    await clear(page);
    await openPlace(page, name, selector);
  },
});

const settingsAt = (page, at, tab = null) => ({
  within: '.settings-book',
  isOpen: shown(page, '.settings-book[open]'),
  open: async () => {
    await clear(page);
    await openSettingsAt(page, at, tab);
    await settle(page, 400);
  },
});

const GROUPS = {
  WordPanel: async (page) => {
    const pressed = [];
    const popup = () => page.evaluate(() => window.__e2e.popup() !== null);
    await sweep(page, 'word panel', { open: () => openWord(page), isOpen: popup }, pressed);
    await sweep(page, 'word panel, a word known', { open: () => openWord(page, '4'), isOpen: popup }, pressed);
  },
  Vocabulary: async (page) => {
    const pressed = [];
    await sweep(page, 'Vocabulary', place(page, 'Vocabulary', '#vocab-panel.open'), pressed);
  },
  Study: async (page) => {
    await sweep(page, 'Practice', place(page, 'Practice', '.practice-content[open]'), []);
    await sweep(page, 'Sort', place(page, 'Sort words', '.sort-column[open]'), []);
  },
  Settings: async (page) => {
    const pressed = [];
    for (const at of ['reading', 'text', 'opening', 'marking', 'levels', 'practice', 'edits']) await sweep(page, `Settings ${at}`, settingsAt(page, at), pressed);
  },
  Data: async (page) => {
    const pressed = [];
    for (const at of ['data', 'privacy', 'move', 'restore', 'backup-options', 'changes', 'storage', 'kept-files', 'reset', 'delete-everything']) await sweep(page, `Settings ${at}`, settingsAt(page, at), pressed);
    await sweep(page, 'Backups', { within: '.copies-place', isOpen: shown(page, '.copies-place'), open: async () => (await clear(page), openCopies(page)) }, pressed);
  },
  Places: async (page) => {
    const pressed = [];
    await sweep(page, 'Text', place(page, 'Text', '#text-sheet.open'), pressed);
    await sweep(page, 'Reading log', place(page, 'Reading log', '.diary-content[open]'), pressed);
    await sweep(page, 'Help', place(page, 'Help', '.help-content:not(.diary-content)[open]'), pressed);
    await sweep(page, 'Contents', place(page, 'Contents', '#toc-panel.open'), pressed);
  },
  Book: async (page) => {
    const pressed = [];
    await sweep(page, 'chapter end', { open: () => toChapterEnd(page), isOpen: async () => true }, pressed);
    await sweep(page, 'menu', { within: '#desk', elsewhere: '#shelf', isOpen: shown(page, '#desk'), open: () => page.openDesk() }, pressed);
    await sweep(page, 'reading page', { open: () => clear(page), isOpen: async () => true, elsewhere: '' }, pressed);
  },
  Start: async (page) => {
    await sweep(page, 'start page', { open: () => toStartPage(page), isOpen: () => onStartPage(page), within: '#upload-area' }, []);
  },
};

async function run(ctx, size, group) {
  const page = await openFullReader(ctx, { ...size, before: watched });
  if (SLOW) await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await GROUPS[group](page);
}

export async function phoneWordPanel(ctx) {
  await run(ctx, PHONE, 'WordPanel');
}

export async function phoneVocabulary(ctx) {
  await run(ctx, PHONE, 'Vocabulary');
}

export async function phoneStudy(ctx) {
  await run(ctx, PHONE, 'Study');
}

export async function phoneSettings(ctx) {
  await run(ctx, PHONE, 'Settings');
}

export async function phoneData(ctx) {
  await run(ctx, PHONE, 'Data');
}

export async function phonePlaces(ctx) {
  await run(ctx, PHONE, 'Places');
}

export async function phoneBook(ctx) {
  await run(ctx, PHONE, 'Book');
}

export async function phoneStart(ctx) {
  await run(ctx, PHONE, 'Start');
}

export async function laptopWordPanel(ctx) {
  await run(ctx, LAPTOP, 'WordPanel');
}

export async function laptopVocabulary(ctx) {
  await run(ctx, LAPTOP, 'Vocabulary');
}

export async function laptopStudy(ctx) {
  await run(ctx, LAPTOP, 'Study');
}

export async function laptopSettings(ctx) {
  await run(ctx, LAPTOP, 'Settings');
}

export async function laptopData(ctx) {
  await run(ctx, LAPTOP, 'Data');
}

export async function laptopPlaces(ctx) {
  await run(ctx, LAPTOP, 'Places');
}

export async function laptopBook(ctx) {
  await run(ctx, LAPTOP, 'Book');
}

export async function laptopStart(ctx) {
  await run(ctx, LAPTOP, 'Start');
}


export const timeouts = Object.fromEntries(['phone', 'laptop'].flatMap((size) => Object.keys(GROUPS).map((group) => [`${size}${group}`, 900_000])));
