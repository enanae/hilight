/**
 * The surprise probe (six-week plan, Lane C, story C1): the reader's frequent tasks on the full-size book with the
 * well-used reader, on a phone (processor slowed 4×, motion on) and a laptop, each counted for the seven kinds of
 * surprise in lib/surprise.mjs. A measuring run, not a test:
 *
 *   node e2e/run.mjs --files=surprise-probe.e2e.mjs
 *
 * prints one PROBE line per task and writes report.json and report.md into $SURPRISE_OUT (default
 * e2e/.artifacts/surprise/). The nightly run (tools/nightly.mjs) runs it too and keeps the report beside its own.
 *
 * A task that cannot be driven to its end (a button renamed, say) is reported with its error and the rest go on.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { openFullReader, openPlace, closeAll, settle, PHONE, LAPTOP } from './lib/full-reader.mjs';
import { installSurpriseWatch, Surprise, counts } from './lib/surprise.mjs';
import { surpriseReport } from '../tools/surprise-report.mjs';

export const onlyWhenNamed = true;
export const timeouts = { phone: 1_500_000, laptop: 1_500_000 };

const OUT = process.env.SURPRISE_OUT ?? join(import.meta.dirname, '.artifacts', 'surprise');
/** A mid-range phone: the processor slowed 4×, as the load and drag probes do. */
const PHONE_SLOWDOWN = 4;

/** A word on screen, some lines down, that is not a name: the reader's next unknown word, or any word. */
async function aWordOnScreen(page, { level = null, skip = 8 } = {}) {
  return page.evaluate(
    (lv, n) => {
      const words = window.__e2e.words().filter((w) => window.__e2e.inView(w));
      const pick = words.filter((w) => (lv === null || w.dataset.level === lv) && w.textContent.length > 3);
      const w = pick[Math.min(n, pick.length - 1)] ?? words[n];
      const all = window.__e2e.words();
      return { word: w.textContent, nth: all.filter((x) => x.textContent === w.textContent).indexOf(w) };
    },
    level,
    skip,
  );
}

const popupOpen = (page) => page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel', timeout: 8000 });

/** The tasks a reader does most, at either size. Each gets the probe, the page and whether it is a phone. */
export function tasks(phone) {
  const list = [];
  const task = (name, allow, body) => list.push({ name, allow, body });

  task('Open a word from the text', [], async (s, page) => {
    const before = await s.place();
    const w = await aWordOnScreen(page);
    await s.press(w, { how: phone ? 'tap' : 'right', label: 'the word' });
    await popupOpen(page);
    await s.placeSince(before, 'opening a word');
    await s.wayBack('word panel');
  });

  task('Set a level in the word panel, three words in a row', ['words'], async (s, page) => {
    const w = await aWordOnScreen(page, { level: '0', skip: 2 });
    await s.press(w, { how: phone ? 'tap' : 'right', label: 'the word' });
    await popupOpen(page);
    for (const level of ['Learning', 'Seen before', 'Learning']) await s.press({ name: level, within: '.hl-popup' }, { label: `${level} in the panel` });
    await s.wayBack('word panel after marking');
  });

  task('Step through words with Next and Previous', [], async (s, page) => {
    const w = await aWordOnScreen(page);
    await s.press(w, { how: phone ? 'tap' : 'right', label: 'the word' });
    await popupOpen(page);
    for (let i = 0; i < 4; i++) await s.press({ name: 'Next word', within: '.hl-popup' });
    for (let i = 0; i < 2; i++) await s.press({ name: 'Previous word', within: '.hl-popup' });
  });

  task('Close the word panel', [], async (s, page) => {
    const w = await aWordOnScreen(page);
    const before = await s.place();
    await s.press(w, { how: phone ? 'tap' : 'right', label: 'the word' });
    await popupOpen(page);
    await s.press({ name: 'Close', within: '.hl-popup' }, { expectGone: true });
    await s.placeSince(before, 'closing the word panel');
  });

  task('Open the definitions from the word panel and go back', [], async (s, page) => {
    const w = await aWordOnScreen(page);
    await s.press(w, { how: phone ? 'tap' : 'right', label: 'the word' });
    await popupOpen(page);
    const definition = await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-definitions').textContent.trim());
    await s.press({ name: definition, within: '.hl-popup' }, { label: 'the definition' });
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.meanings-view'), { message: 'the definitions', timeout: 8000 });
    await s.press({ name: 'Back to the word', within: '.hl-popup' }, { label: 'Back' });
  });

  task('Open and close the menu', [], async (s, page) => {
    await s.press({ name: 'Menu', within: '#footline' });
    await page.waitFor(() => document.querySelector('#desk'), { message: 'the menu' });
    await s.wayBack('menu');
    await s.key('Escape');
  });

  task('Go to a chapter from Contents', [], async (s, page) => {
    await openPlace(page, 'Contents', '#toc-panel.open');
    await s.wayBack('Contents');
    const name = await page.evaluate(() => {
      const links = [...document.querySelectorAll('#toc-panel .toc-name')].map((e) => e.textContent.trim());
      return links[Math.min(12, links.length - 1)];
    });
    await s.press({ name, within: '#toc-panel', partial: true }, { label: 'a chapter in Contents', expectGone: phone });
    await s.waitEnds('opening a chapter');
    await s.wayBack('the new chapter');
    await s.idle(2000, 'the new chapter, untouched');
  });

  task('Make the text larger, then smaller', [/size|font/], async (s, page) => {
    const before = await s.place();
    await openPlace(page, 'Text', '#text-sheet.open');
    await s.wayBack('the Text sheet');
    await s.press({ name: 'Larger text', within: '#text-sheet' });
    await s.press({ name: 'Larger text', within: '#text-sheet' });
    await s.placeSince(before, 'larger text');
    await s.press({ name: 'Smaller text', within: '#text-sheet' });
    await s.press({ name: 'Smaller text', within: '#text-sheet' });
    await closeAll(page);
    await s.placeSince(before, 'larger then smaller text');
  });

  task('Change the theme and the line spacing', [/theme|spacing|line/], async (s, page) => {
    const before = await s.place();
    await openPlace(page, 'Text', '#text-sheet.open');
    const radio = (n) => ({ selector: '#text-sheet input[type="radio"]', nth: n });
    await s.press(radio(2), { label: 'a theme' });
    await s.press(radio(6), { label: 'Loose line spacing' });
    await s.placeSince(before, 'theme and line spacing');
    await s.press(radio(5), { label: 'Normal line spacing' });
    await s.press(radio(0), { label: 'the first theme' });
    await closeAll(page);
    await s.placeSince(before, 'theme and line spacing back');
  });

  if (phone)
    task('Turn the phone sideways and back', [], async (s, page) => {
      const before = await s.place();
      await page.session.send('Emulation.setDeviceMetricsOverride', { width: 812, height: 375, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
      await settle(page, 1200);
      await s.placeSince(before, 'turned sideways');
      await page.session.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'portraitPrimary', angle: 0 } });
      await settle(page, 1200);
      await s.placeSince(before, 'turned back');
    });
  else
    task('Make the window narrower and wider again', [], async (s, page) => {
      const before = await s.place();
      await page.session.send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false });
      await settle(page, 1200);
      await s.placeSince(before, 'narrower window');
      await page.session.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await settle(page, 1200);
      await s.placeSince(before, 'wider again');
    });

  task('Close the app and open it again', [], async (s, page) => {
    const before = await s.place();
    await page.reload({ timeout: 30_000 });
    await page.waitForBook({ timeout: 30_000 }).catch(async () => {
      await page.clickButton('Continue reading', { timeout: 10_000 });
      await page.waitForBook({ timeout: 30_000 });
    });
    await settle(page, 1500);
    await s.waitEnds('reopening');
    await s.placeSince(before, 'reopened');
    await s.idle(3000, 'after reopening, untouched');
  });

  task('Read on: scroll down a few screens and stop', [], async (s, page) => {
    for (let i = 0; i < 4; i++) {
      const { x, y } = { x: page.width / 2, y: page.height * 0.6 };
      if (phone) {
        await page.touch('touchStart', [{ x, y }]);
        for (let k = 1; k <= 8; k++) {
          await page.touch('touchMove', [{ x, y: y - k * 50 }]);
          await sleep(16);
        }
        await page.touch('touchEnd', []);
      } else await page.mouse('mouseWheel', x, y, { deltaX: 0, deltaY: 400 });
      await page.scrollSettled().catch(() => {});
      await s.idle(1500, `after scroll ${i + 1}`);
    }
  });

  task('Open a word page in Vocabulary, switch tabs, set a level', ['words'], async (s, page) => {
    await openPlace(page, 'Vocabulary', '#vocab-panel.open');
    await page.waitFor(() => document.querySelector('#vocab-panel .vb-row'), { message: 'the list' });
    await s.wayBack('Vocabulary');
    const row = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#vocab-panel .vb-row .vb-row-btn')].filter((r) => {
        const b = r.getBoundingClientRect();
        return b.top > 120 && b.bottom < innerHeight - 160;
      });
      const r = rows[1].getBoundingClientRect();
      return { x: r.right - 12, y: r.top + r.height / 2 };
    });
    await page.click(row.x, row.y);
    await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: "the word's page" });
    await settle(page, 500);
    const tabs = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel [role="tab"]')].filter((t) => t.getBoundingClientRect().height > 0).map((t) => t.textContent.trim()));
    for (const tab of [...tabs.slice(1), tabs[0]]) await s.press({ name: tab, within: '#vocab-panel' }, { label: `${tab} tab` });
    await s.press({ name: 'Learning', within: '#vocab-panel' }, { label: 'Learning on the word page' });
    await s.press({ name: 'Unknown', within: '#vocab-panel' }, { label: 'Unknown on the word page' });
    await s.wayBack("a word's page");
  });

  task('Practise five words', ['words', /practice/], async (s, page) => {
    await openPlace(page, 'Practice', '.practice-content[open]');
    await s.press({ selector: '.practice-content[open] .btn-primary' }, { label: 'Start practice', lateMs: 0 });
    for (let i = 0; i < 12; i++) {
      const state = await page.evaluate(() => {
        const root = document.querySelector('.practice-content[open]');
        const visible = (b) => b && b.getBoundingClientRect().height > 0 && !b.disabled;
        const choice = [...(root?.querySelectorAll('.practice-choice') ?? [])].find(visible);
        const named = (n) => [...(root?.querySelectorAll('button') ?? [])].find((b) => visible(b) && (b.getAttribute('aria-label') || b.textContent).trim().startsWith(n));
        if (named('Show')) return 'Show';
        if (choice) return 'choice';
        for (const n of ['Knew it', 'Got it', 'Next', 'Continue', 'Done']) if (named(n)) return n;
        return null;
      });
      if (!state) break;
      if (state === 'choice') await s.press({ selector: '.practice-content[open] .practice-choice:not(:disabled)' }, { label: 'a choice' });
      else await s.press({ name: state, within: '.practice-content[open]', partial: true }, { label: state });
    }
    await s.wayBack('Practice');
  });

  task('Sort five words', ['words'], async (s, page) => {
    await openPlace(page, 'Sort words', '.sort-column[open]');
    await s.press({ selector: '.sort-column[open] .btn-primary' }, { label: 'Start sorting', lateMs: 0 });
    for (let i = 0; i < 5; i++) {
      const names = await page.evaluate(() =>
        [...document.querySelectorAll('.sort-column[open] button')]
          .filter((b) => b.getBoundingClientRect().height > 0 && !b.disabled)
          .map((b) => (b.getAttribute('aria-label') || b.textContent).trim()),
      );
      const answer = ['Know it', 'Known', "Don't know", 'Not sure', 'Unknown'].find((n) => names.some((x) => x.startsWith(n)));
      if (!answer) {
        s.task.notes.push(`sort buttons: ${names.slice(0, 8).join(' | ')}`);
        break;
      }
      await s.press({ name: answer, within: '.sort-column[open]', partial: true }, { label: answer });
    }
    await s.wayBack('Sort');
  });

  task('Change a setting', [/./], async (s, page) => {
    await openPlace(page, 'Settings', '.settings-book[open]');
    await s.press({ name: 'Practice', within: '.settings-book[open]' }, { label: 'Practice page' });
    const box = '.settings-book[open] .tick-box';
    await s.press({ selector: box }, { label: 'a tick box' });
    await s.press({ selector: box }, { label: 'the tick box again' });
    await s.wayBack('Settings');
  });

  task('Select a phrase by holding and sliding', ['phrases'], async (s, page) => {
    const from = await page.evaluate(() => {
      const words = window.__e2e.words().filter((w) => window.__e2e.inView(w));
      const a = words[30].getBoundingClientRect();
      const b = words[32].getBoundingClientRect();
      return { x: a.left + 4, y: a.top + a.height / 2, toX: b.right - 4, toY: b.top + b.height / 2 };
    });
    const before = await s.place();
    if (phone) {
      await page.touch('touchStart', [{ x: from.x, y: from.y }]);
      await sleep(600);
      for (let k = 1; k <= 8; k++) {
        await page.touch('touchMove', [{ x: from.x + ((from.toX - from.x) * k) / 8, y: from.y + ((from.toY - from.y) * k) / 8 }]);
        await sleep(16);
      }
      await page.touch('touchEnd', []);
    } else {
      await page.mouse('mouseMoved', from.x, from.y);
      await page.mouse('mousePressed', from.x, from.y, { button: 'left', buttons: 1, clickCount: 1 });
      for (let k = 1; k <= 8; k++) {
        await page.mouse('mouseMoved', from.x + ((from.toX - from.x) * k) / 8, from.y + ((from.toY - from.y) * k) / 8, { buttons: 1 });
        await sleep(16);
      }
      await page.mouse('mouseReleased', from.toX, from.toY, { button: 'left', buttons: 0, clickCount: 1 });
    }
    await settle(page, 600);
    await s.recordPause('the phrase panel');
    await popupOpen(page);
    await s.placeSince(before, 'selecting a phrase');
    await s.wayBack('phrase panel');
  });

  task('Go on to the next chapter from the chapter end', [], async (s, page) => {
    for (let i = 0; i < 20; i++) {
      await page.evaluate(() => {
        const sc = window.__e2e.scroller();
        sc.scrollTop = sc.scrollHeight;
      });
      await settle(page, 500);
      if (await page.evaluate(() => window.__e2e.button('Go on to', window.__e2e.root(), true) !== null)) break;
    }
    await settle(page, 800);
    await s.press({ name: 'Go on to', within: 'book', partial: true }, { label: 'Go on to the next chapter', expectGone: false });
    await s.waitEnds('the next chapter');
    await s.idle(2000, 'the next chapter, untouched');
  });

  task('Open History and Help, and close them', [], async (s, page) => {
    for (const [name, sel] of [
      ['Reading log', '.diary-content[open]'],
      ['Help', '.help-content:not(.diary-content)[open]'],
    ]) {
      await openPlace(page, name, sel);
      await s.wayBack(name);
      await closeAll(page);
    }
  });

  if (!phone)
    task('Mark words with a click', ['words'], async (s, page) => {
      const w = await aWordOnScreen(page, { level: '0', skip: 3 });
      for (let i = 0; i < 3; i++) await s.press(w, { label: 'a click on the word' });
    });

  if (!phone)
    task('Step through words with the keys', ['words'], async (s, page) => {
      await page.startStepping();
      await popupOpen(page);
      for (const k of ['ArrowRight', 'ArrowRight', '2', 'ArrowLeft', '1', 'Escape']) await s.key(k);
    });

  return list;
}

async function probe(ctx, size, label) {
  const phone = size === PHONE;
  const page = await openFullReader(ctx, { ...size, motion: true, before: installSurpriseWatch });
  if (phone) await page.session.send('Emulation.setCPUThrottlingRate', { rate: PHONE_SLOWDOWN });
  const s = new Surprise(page, label);
  const results = [];
  for (const t of tasks(phone)) {
    const started = Date.now();
    const done = await s.run(t.name, { allow: t.allow }, (probe) => t.body(probe, page), () => closeAll(page));
    const c = counts(done);
    console.log(`PROBE ${label} | ${t.name} | ${JSON.stringify(c)}${done.error ? ` | ERROR ${done.error}` : ''} | ${((Date.now() - started) / 1000).toFixed(1)} s`);
    results.push({ ...done, counts: c });
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${label}.json`), JSON.stringify(results, null, 2));
  surpriseReport(OUT);
  return results;
}

export async function phone(ctx) {
  await probe(ctx, PHONE, 'phone');
}

export async function laptop(ctx) {
  await probe(ctx, LAPTOP, 'laptop');
}

