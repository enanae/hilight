/**
 * The big steps of the app, filmed on a device four times slower, with the well-used reader and the full-size book
 * (Ane, 25 Dec 2026). A measuring run, not a test:
 *
 *   node e2e/run.mjs --files=press-steps-probe.e2e.mjs [phone|laptop]
 *
 * For each press it prints, in ms from the moment the finger comes down: the first change on screen, the first picture
 * that shows most of the result, and the last change. STEPS_ONLY=<part of a name,...> takes those steps alone,
 * STEPS_PROFILE=1 prints where the time went instead, by source function.
 * STEPS_FILM=<folder> keeps the pictures of the round in the middle, with their times, for tools/film-presses.py.
 * STEPS_FRAMES=1 prints every picture (ms, % of the screen changed), STEPS_ROUNDS=<n> repeats (median and all rounds).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { clear, installPressTimes, openWord, pressFilmed, toChapterEnd, toStartPage } from './lib/answers.mjs';
import { loadSourceMaps, printProfile } from './lib/cpu-profile.mjs';
import { LAPTOP, openFullReader, openPlace, PHONE, settle } from './lib/full-reader.mjs';
import { openCopies, openSettingsAt } from './lib/settings.mjs';

export const onlyWhenNamed = true;

const ONLY = process.env.STEPS_ONLY?.toLowerCase().split(',') ?? null;
const SLOWER = Number(process.env.STEPS_SLOWER ?? 4);
const HOLD_MS = Number(process.env.STEPS_HOLD_MS ?? 80);
const ROUNDS = Number(process.env.STEPS_ROUNDS ?? 1);

/** Each step: its name, how to get ready for it, and the press. */
const STEPS = [
  ['Tap a word', clear, async (page) => tapWord(page)],
  ['Open in Vocabulary', async (page) => (await clear(page), openWord(page)), (page) => page.clickButton('Open in Vocabulary', { partial: true })],
  ['Fix', async (page) => (await clear(page), openWord(page)), (page) => page.clickButton('Fix', { within: '.hl-popup' })],
  ['Fix: Split', split, (page) => page.clickButton('Split', { within: '.hl-popup' })],
  ['Set a level', async (page) => (await clear(page), openWord(page)), (page) => page.clickButton('Learning', { within: '.hl-popup' })],
  ['Ignore', commonWord, (page) => page.clickButton('Ignore', { within: '.hl-popup', partial: true })],
  ['Fix: Undo a split', async (page) => (await split(page), await page.clickButton('Split', { within: '.hl-popup' })), (page) => page.clickButton('Undo', { within: '.hl-popup', partial: true })],
  ['Next word', async (page) => (await clear(page), openWord(page)), (page) => page.clickButton('Next word', { partial: true })],
  ['Close the word panel', async (page) => (await clear(page), openWord(page)), (page) => page.clickButton('Close', { within: '.hl-popup', partial: true })],
  ['Scroll the page', clear, (page) => swipeUp(page)],
  ['Menu: Vocabulary', async (page) => (await clear(page), page.openDesk()), (page) => page.clickButton('Vocabulary', { within: '#desk' })],
  ['Vocabulary: a word', vocabulary, (page) => pressFirst(page, '#vocab-panel .vb-row-btn')],
  ['Vocabulary: Context', wordPage, (page) => page.clickButton('Context', { within: '#vocab-panel' })],
  ['Vocabulary: Open in book', sentences, (page) => page.clickButton('Open in book', { within: '#vocab-panel', reveal: true })],
  ['Vocabulary: Give them a level', manyChosen, (page) => page.clickButton('Give them a level', { within: '#vocab-panel', partial: true })],
  ['Vocabulary: Close', vocabulary, (page) => page.clickButton(...(page.mobile ? ['Close vocabulary', { partial: true }] : ['Close', { within: '.footline' }]))],
  ['Menu: Practice', async (page) => (await clear(page), page.openDesk()), (page) => page.clickButton('Practice', { within: '#desk' })],
  ['Menu: Settings', async (page) => (await clear(page), page.openDesk()), (page) => page.clickButton('Settings', { within: '#desk' })],
  ['Menu: Contents', async (page) => (await clear(page), page.openDesk()), (page) => page.clickButton('Contents', { within: '#desk' })],
  ['Settings: Sepia', textSettings, (page) => pressSepia(page)],
  ['Settings: Larger text', textSettings, (page) => page.clickButton('Larger text', { partial: true })],
  ['Next chapter', toChapterEnd, (page) => pressInBook(page, 'Go on to')],
  ['Backups: Undo 4,000', async (page) => (await clear(page), await openCopies(page), page.clickButton('Undo', { within: '.copies-changes', reveal: true })), (page) => page.clickButton('Undo 4,000', { within: '.copies-changes', reveal: true })],
  ['Settings: book language', bookLanguage, (page) => page.clickButton('English', { within: '.settings-book' })],
  ['Levels: add one', async (page) => (await clear(page), openSettingsAt(page, 'levels')), (page) => page.clickButton('+ Add a level', { within: '.settings-book', partial: true, reveal: true })],
  ['Start page: Continue reading', toStartPage, (page) => page.clickButton('Continue reading')],
];

async function split(page) {
  await clear(page);
  await openWord(page);
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.clickButton('Word splits', { within: '.hl-popup' });
  // A press in the first moments after a screen changed is let go by the app (press-guard.ts).
  await settle(page, 900);
  await page.clickButton('Split between', { within: '.hl-popup', partial: true });
  await settle(page, 500);
}

async function textSettings(page) {
  await clear(page);
  await openSettingsAt(page, 'reading');
  await page.clickButton('Page and text', { within: '.settings-book', partial: true });
}

/** The word of the page printed most often in the chapter: a change to it reaches the most paragraphs. */
async function commonWord(page) {
  await clear(page);
  const at = await page.evaluate(() => {
    const words = window.__e2e.words();
    const times = new Map();
    for (const w of words) times.set(w.dataset.word, (times.get(w.dataset.word) ?? 0) + 1);
    // Not a word ignored in the round before: its panel has no Ignore.
    const seen = words.filter((w) => window.__e2e.inView(w) && !w.hasAttribute('data-name') && w.dataset.level === '0');
    const word = seen.sort((a, b) => times.get(b.dataset.word) - times.get(a.dataset.word))[0];
    console.log(`the word: ${word.dataset.word}, ${times.get(word.dataset.word)} times`);
    return window.__e2e.rect(word);
  });
  await (page.mobile ? page.click(at.x, at.y) : page.rightClick(at.x, at.y));
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
}

async function bookLanguage(page) {
  await clear(page);
  await openSettingsAt(page, 'edits');
  await page.clickButton('Book language', { within: '.settings-book', partial: true });
}

async function vocabulary(page) {
  await clear(page);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
}

async function wordPage(page) {
  await clear(page);
  await openWord(page);
  await page.clickButton('Open in Vocabulary', { partial: true });
  await page.waitFor(() => window.__e2e.button('Context', '#vocab-panel'), { message: "the word's page" });
}

async function sentences(page) {
  await commonWord(page);
  await page.clickButton('Open in Vocabulary', { partial: true });
  await page.clickButton('Context', { within: '#vocab-panel' });
  await settle(page, 500);
  // The last sentence listed is far from the place read, in another chapter.
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vt-sentence-list > li').length > 12, { message: 'the sentences' });
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('#vocab-panel .vt-sentence-list > li:not(.open)')].at(-1);
    row.scrollIntoView({ block: 'center' });
    row.querySelector('button').click();
  });
  await page.waitFor(() => window.__e2e.button('Open in book', '#vocab-panel'), { message: 'Open in book' });
}

async function manyChosen(page) {
  await vocabulary(page);
  await page.clickButton('More', { within: '#vocab-panel' });
  await page.clickButton('Select');
  await settle(page, 900);
  await page.clickButton('Select all', { within: '#vocab-panel' });
  await settle(page, 900);
}

async function tapWord(page) {
  const at = await page.evaluate(() => {
    const words = window.__e2e.words().filter((w) => window.__e2e.inView(w) && w.textContent.length > 3);
    return window.__e2e.rect(words[7]);
  });
  await (page.mobile ? page.click(at.x, at.y) : page.rightClick(at.x, at.y));
}

/** One finger drawn up the page, as a reader does to read on: 300 px in a fifth of a second. */
async function swipeUp(page) {
  const from = { x: 200, y: 600 };
  await page.touch('touchStart', [from]);
  for (let i = 1; i <= 12; i++) {
    await settleFrame();
    await page.touch('touchMove', [{ x: from.x, y: from.y - i * 25 }]);
  }
  await page.touch('touchEnd', []);
}

const settleFrame = () => new Promise((resolve) => setTimeout(resolve, 16));

async function pressFirst(page, selector) {
  const at = await page.evaluate((s) => {
    const button = [...document.querySelectorAll(s)].find((b) => window.__e2e.inView(b) && b.getBoundingClientRect().top > 150);
    return button ? window.__e2e.rect(button) : null;
  }, selector);
  await page.click(at.x, at.y);
}

async function pressSepia(page) {
  const at = await page.evaluate(() => {
    const option = [...document.querySelectorAll('.settings-book label, .settings-book button')].find((e) => e.textContent.trim().endsWith('Sepia'));
    option.scrollIntoView({ block: 'nearest' });
    return window.__e2e.rect(option);
  });
  await page.click(at.x, at.y);
}

async function pressInBook(page, name) {
  const at = await page.evaluate((n) => window.__e2e.rect(window.__e2e.button(n, window.__e2e.root(), true)), name);
  await page.click(at.x, at.y);
}

async function profiled(page, name, press) {
  await loadSourceMaps();
  await page.session.send('Profiler.enable');
  await page.session.send('Profiler.setSamplingInterval', { interval: 250 });
  await page.session.send('Profiler.start');
  try {
    await press(page);
    await settle(page, 1200);
  } catch (error) {
    await page.session.send('Profiler.stop');
    throw error;
  }
  console.log(`STEP ${name}, profiled:`);
  printProfile((await page.session.send('Profiler.stop')).profile);
}

/** The pictures of one press and their times, in a folder named after the step. */
function keepFilm(name, { film, path, up, first, result, done }) {
  const folder = join(process.env.STEPS_FILM, name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-'));
  mkdirSync(folder, { recursive: true });
  film.forEach(({ png }, i) => writeFileSync(join(folder, `${i}.png`), png));
  writeFileSync(join(folder, 'film.json'), JSON.stringify({ name, path, up, first, result, done, times: film.map(({ ms }) => ms) }));
}

const median = (numbers) => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)];

async function steps(ctx, size, wanted) {
  const page = await openFullReader(ctx, { ...size, motion: true, before: installPressTimes });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  // The harness's phone says it has a mouse that hovers, so rows and buttons fade as on a laptop; a real phone has none.
  if (page.mobile) {
    const features = Object.entries({ hover: 'none', 'any-hover': 'none', pointer: 'coarse', 'any-pointer': 'coarse', 'prefers-reduced-motion': 'no-preference' });
    await page.session.send('Emulation.setEmulatedMedia', { features: features.map(([name, value]) => ({ name, value })) });
  }
  // A finger stays down about this long in a tap; the harness's own tap is shorter than a frame on a slow device.
  page.click = (x, y) => page.longPress(x, y, { ms: HOLD_MS });
  for (const [name, ready, press] of STEPS) {
    if ((ONLY && !ONLY.some((part) => name.toLowerCase().includes(part))) || !wanted(name)) continue;
    const films = [];
    for (let round = 0; round < ROUNDS; round++) {
      try {
        await ready(page);
        await settle(page, 700);
        if (process.env.STEPS_PROFILE) {
          await profiled(page, name, press);
          continue;
        }
        films.push(await pressFilmed(page, () => press(page)));
      } catch (error) {
        console.log(`STEP ${name}: ${String(error.message).split('\n')[0].slice(0, 150)}`);
      }
    }
    if (films.length === 0) continue;
    const of = (key) => `${median(films.map((f) => f[key]))}${films.length > 1 ? ` (${films.map((f) => f[key]).join(' ')})` : ''}`;
    console.log(`STEP ${page.mobile ? 'phone' : 'laptop'} ${name}: first ${of('first')}, result ${of('result')}, done ${of('done')} ms; let go at ${films[0].up}`);
    if (process.env.STEPS_FILM) keepFilm(name, films.toSorted((a, b) => a.result - b.result)[Math.floor(films.length / 2)]);
    if (process.env.STEPS_FRAMES) for (const { frames } of films) console.log(`  ${frames.map(([ms, share]) => `${ms}:${share}%`).join('  ')}`);
  }
}

const half = (from, to) => (name) => STEPS.slice(from, to).some(([other]) => other === name);

export async function phoneWordAndVocabulary(ctx) {
  await steps(ctx, PHONE, half(0, 16));
}

export async function phonePlaces(ctx) {
  await steps(ctx, PHONE, half(16));
}

export async function laptopWordAndVocabulary(ctx) {
  await steps(ctx, LAPTOP, half(0, 16));
}

export async function laptopPlaces(ctx) {
  await steps(ctx, LAPTOP, half(16));
}

export const timeouts = { phoneWordAndVocabulary: 600_000, phonePlaces: 600_000, laptopWordAndVocabulary: 600_000, laptopPlaces: 600_000 };
