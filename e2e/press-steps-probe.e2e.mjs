/**
 * The big steps of the app, filmed on a device four times slower, with the well-used reader and the full-size book
 * (Ane, 25 Dec 2026). A measuring run, not a test:
 *
 *   node e2e/run.mjs --files=press-steps-probe.e2e.mjs [phone|laptop]
 *
 * For each press it prints, in ms from the moment the finger comes down: the first change on screen, the first picture
 * that shows most of the result, and the last change. STEPS_ONLY=<part of a name,...> takes those steps alone,
 * STEPS_PROFILE=1 prints where the time went instead, by source function.
 * STEPS_FRAMES=1 prints every picture (ms, % of the screen changed), STEPS_ROUNDS=<n> repeats (median and all rounds).
 */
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
  ['Next word', async (page) => (await clear(page), openWord(page)), (page) => page.clickButton('Next word', { partial: true })],
  ['Menu: Vocabulary', async (page) => (await clear(page), page.openDesk()), (page) => page.clickButton('Vocabulary', { within: '#desk' })],
  ['Vocabulary: a word', vocabulary, (page) => pressFirst(page, '#vocab-panel .vb-row-btn')],
  ['Vocabulary: Close', vocabulary, (page) => page.clickButton(...(page.mobile ? ['Close vocabulary', { partial: true }] : ['Close', { within: '.footline' }]))],
  ['Menu: Practice', async (page) => (await clear(page), page.openDesk()), (page) => page.clickButton('Practice', { within: '#desk' })],
  ['Menu: Settings', async (page) => (await clear(page), page.openDesk()), (page) => page.clickButton('Settings', { within: '#desk' })],
  ['Menu: Contents', async (page) => (await clear(page), page.openDesk()), (page) => page.clickButton('Contents', { within: '#desk' })],
  ['Settings: Sepia', textSettings, (page) => pressSepia(page)],
  ['Settings: Larger text', textSettings, (page) => page.clickButton('Larger text', { partial: true })],
  ['Next chapter', toChapterEnd, (page) => pressInBook(page, 'Go on to')],
  ['Backups: Undo 4,000', async (page) => (await clear(page), await openCopies(page), page.clickButton('Undo', { within: '.copies-changes', reveal: true })), (page) => page.clickButton('Undo 4,000', { within: '.copies-changes', reveal: true })],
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
  await page.clickButton('Text', { within: '.settings-book', partial: true });
}

async function vocabulary(page) {
  await clear(page);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
}

async function tapWord(page) {
  const at = await page.evaluate(() => {
    const words = window.__e2e.words().filter((w) => window.__e2e.inView(w) && w.textContent.length > 3);
    return window.__e2e.rect(words[7]);
  });
  await (page.mobile ? page.click(at.x, at.y) : page.rightClick(at.x, at.y));
}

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
  await press(page);
  await settle(page, 1200);
  console.log(`STEP ${name}, profiled:`);
  printProfile((await page.session.send('Profiler.stop')).profile);
}

const median = (numbers) => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)];

async function steps(ctx, size, wanted) {
  const page = await openFullReader(ctx, { ...size, motion: true, before: installPressTimes });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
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
    if (process.env.STEPS_FRAMES) for (const { frames } of films) console.log(`  ${frames.map(([ms, share]) => `${ms}:${share}%`).join('  ')}`);
  }
}

const half = (from, to) => (name) => STEPS.slice(from, to).some(([other]) => other === name);

export async function phoneWordAndVocabulary(ctx) {
  await steps(ctx, PHONE, half(0, 9));
}

export async function phonePlaces(ctx) {
  await steps(ctx, PHONE, half(9));
}

export async function laptopWordAndVocabulary(ctx) {
  await steps(ctx, LAPTOP, half(0, 9));
}

export async function laptopPlaces(ctx) {
  await steps(ctx, LAPTOP, half(9));
}

export const timeouts = { phoneWordAndVocabulary: 600_000, phonePlaces: 600_000, laptopWordAndVocabulary: 600_000, laptopPlaces: 600_000 };
