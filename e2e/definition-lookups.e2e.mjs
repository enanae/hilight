/** The word panel while a definition is on its way, and which words Vocabulary looks up. */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { addFromCopy, closeSettings, openCopies } from './lib/settings.mjs';
import { open, press, shot } from './lib/open-counting-lookups.mjs';

export const knownDefects = {};

const loaded = (page) =>
  page.waitFor(() => {
    const p = window.__e2e.popup();
    return p && !p.querySelector('.hl-popup-loading') && p.querySelector('.hl-popup-controls');
  }, { message: 'the definition loaded', timeout: 8000 });

const section = (partOfSpeech, senses) => ({ partOfSpeech, language: 'Spanish', definitions: senses.map((definition) => ({ definition, examples: [] })) });

const LONG_ENTRY = {
  es: [
    section('Noun', [
      'time (the indefinite continued progress of existence and events in the past, present and future regarded as a whole)',
      'weather (the state of the atmosphere at a given place and time, with respect to temperature, wind, cloudiness and precipitation)',
      'tense (a grammatical category that places the action or state expressed by a verb in the past, present or future)',
    ]),
    section('Adverb', ['a long while (for a period of time that is felt to be longer than it was)', 'in the end (after a long time, finally)']),
  ],
};

export async function sheetKeepsItsHeightWhileTheDefinitionLoads(ctx) {
  const words = ['del', 'río'];
  const saved = Object.fromEntries(words.map((w) => [w, ctx.fixtures.definitions[w]]));
  for (const w of words) ctx.fixtures.definitions[w] = LONG_ENTRY;
  try {
    for (const theme of ['light', 'dark']) {
      const page = await open(ctx, { settings: { 'hilight-theme': theme } });
      const measure = () =>
        page.evaluate(() => {
          const p = window.__e2e.popup();
          const y = (sel) => p.querySelector(sel)?.getBoundingClientRect().top ?? null;
          const body = p.querySelector('.hl-popup-body');
          const h = (sel) => Math.round((p.querySelector(sel)?.getBoundingClientRect().height ?? -1) * 10) / 10;
          return {
            label: window.__e2e.labelOf(p),
            more: y('.word-panel-low-line'),
            close: y('.panel-nav-close'),
            levels: y('.level-band'),
            scrolls: body.scrollHeight > body.clientHeight + 1,
            parts: { popup: h(':scope'), style: p.style.height, head: h('.hl-popup-head'), controls: h('.hl-popup-controls'), state: h('.hl-popup-state'), body: h('.hl-popup-body') },
          };
        });
      await page.evaluate(() => (window.__dict.hold = true));
      await press(page, 'casa');
      const first = await measure();
      await shot(page, `phone-02-sheet-placeholder-${theme}`);
      await page.evaluate(() => window.__release());
      await loaded(page);
      await page.settled({ atLeast: 300 });
      const after = await measure();
      await shot(page, `phone-02-sheet-loaded-short-${theme}`);
      await page.clickButton('Next word', { within: '.hl-popup' });
      await page.waitFor((l) => window.__e2e.popupLabel() !== l, { message: 'the next word' }, after.label);
      await loaded(page);
      // The next word opens low too (Ane, 4 Dec).
      await page.settled({ atLeast: 300 });
      const next = await measure();
      await shot(page, `phone-02-sheet-next-long-${theme}`);
      ctx.measure(`sheet | definition line top, ${theme}: placeholder / loaded / next word`, `${first.more} / ${after.more} / ${next.more}`, 'px');
      assert.ok(!next.scrolls, `the next word (${next.label}) has a long definition, and the low panel still does not scroll`);
      for (const [name, m] of [['loaded', after], ['next', next]]) {
        assert.ok(Math.abs(m.more - first.more) < 0.5, `the definition line stays: ${first.more} at first paint, ${m.more} ${name} (${JSON.stringify(first.parts)} → ${JSON.stringify(m.parts)})`);
        assert.ok(Math.abs(m.close - first.close) < 0.5, `close stays (${name})`);
        assert.ok(first.levels === null || Math.abs(m.levels - first.levels) < 0.5, `the level row stays (${name}: ${first.levels} → ${m.levels})`);
      }
      await page.close();
    }
  } finally {
    for (const w of words) {
      if (saved[w] === undefined) delete ctx.fixtures.definitions[w];
      else ctx.fixtures.definitions[w] = saved[w];
    }
  }
}

export async function vocabularyPanelLooksUpOnlyWhatIsOnScreen(ctx) {
  const page = await open(ctx);
  const file = join(ctx.tempDir('words'), 'words.json');
  const words = Array.from({ length: 300 }, (_, i) => ({ language: 'es', word: `palabra${String(i).padStart(3, '0')}`, level: 1 + (i % 2) }));
  writeFileSync(file, JSON.stringify({ app: 'hilight', backup: 1, created: '2026-11-30T00:00:00Z', words, settings: {} }));
  // Opened in Copies of your words (story KW5): what it would do is shown first (KW3).
  await openCopies(page);
  const said = await addFromCopy(page, file);
  assert.match(said, /^Added from the backup: 300 words/);
  await closeSettings(page);
  await page.settled({ atLeast: 500 });
  const start = await page.evaluate(() => window.__dict.count);
  const startEntries = await page.evaluate(() => window.__dict.entries.length);
  // A visit: the book's words listed, then scrolled to the end.
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the panel again' });
  // The book's words are not marked yet: they wait behind the underlined "Aa" of the level row (R19 Q2, GV1).
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-list li'), { message: 'the book\'s words listed' });
  await page.settled({ atLeast: 3000 });
  const onOpen = (await page.evaluate(() => window.__dict.count)) - start;
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => document.querySelector('.vocab-scroll').scrollBy(0, 400));
    // A quick scroll: a fixed pace, shorter than a row's dwell before its lookup (ROW_DWELL_MS). Waiting for the page
    // to settle here let every row passed dwell long enough to be looked up.
    await sleep(150);
  }
  await page.settled({ atLeast: 3000 });
  const visit = (await page.evaluate(() => window.__dict.count)) - start;
  // A short word the dictionary lacks is also asked for in capitals, as a short form (usa: USA): one word, not two.
  const looked = await page.evaluate((from) => new Set(window.__dict.entries.slice(from).map((entry) => entry.toLowerCase())).size, startEntries);
  await page.clickButton('Close vocabulary', { within: '#vocab-panel .frame-last' });
  await page.settled({ atLeast: 1500 });
  const after = (await page.evaluate(() => window.__dict.count)) - start;
  ctx.measure('vocabulary panel | Wiktionary requests for 300 saved words: on opening (3 s)', onOpen, '');
  ctx.measure('vocabulary panel | Wiktionary requests for 300 saved words: whole visit, list scrolled to the end', visit, '');
  ctx.measure('vocabulary panel | Wiktionary requests for 300 saved words: after closing', after, '');
  ctx.measure('vocabulary panel | words looked up in the visit (a word the dictionary lacks costs two requests: the entry, then a search)', looked, '');
  assert.ok(onOpen > 0 && onOpen < 300, `some words on screen are looked up, not all (${onOpen} requests)`);
  assert.ok(looked <= 30, `at most 30 words looked up in a visit (${looked}, ${visit} requests)`);
  assert.equal(after, visit, 'none after the panel closed');
}
