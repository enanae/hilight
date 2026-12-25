/**
 * Every press shows at once that it was taken (Ane, 25 Dec 2026: "ensure all button keypress or click actions are
 * immediately responsive"). Each button here starts something slow. It is pressed with every save, file, request and
 * worker held back (lib/answers.mjs), and the screen must have changed a tenth of a second later all the same.
 * answers-probe.e2e.mjs presses every button of the app this way and lists what it finds; a button found there that
 * keeps the reader waiting is put right and added here.
 */
import assert from 'node:assert/strict';
import { clear, installHold, openWord, pressHeld, toChapterEnd, toStartPage } from './lib/answers.mjs';
import { LAPTOP, openFullReader, PHONE } from './lib/full-reader.mjs';
import { openCopies, openSettingsAt } from './lib/settings.mjs';

/** The least of the screen that has to change: a small button's pressed look on a laptop is about 0.05%. */
const SEEN = 0.0002;
/** A place that opens is seen to open: its page is there, not only the button pressed. */
const PLACE_OPENS = 0.05;

const openReader = (ctx, size) => openFullReader(ctx, { ...size, before: installHold });

/** Press the button in `within` (a selector, or 'book' for the page read) and check that the screen showed it before anything slow was let go. */
async function answers(ctx, page, name, within, least = SEEN) {
  const at = await page.waitFor(
    (n, w) => {
      const button = window.__e2e.button(n, w === 'book' ? window.__e2e.root() : w);
      button?.scrollIntoView({ block: 'nearest' });
      return button && !button.disabled ? window.__e2e.rect(button) : null;
    },
    { message: name },
    name,
    within,
  );
  const { atOnce } = await pressHeld(page, at);
  ctx.measure(`${name}: screen changed at once`, Number((atOnce * 100).toFixed(2)), '%');
  assert.ok(atOnce >= least, `${name} shows at once that it was pressed (${(atOnce * 100).toFixed(3)}% of the screen changed)`);
}

async function whileReading(ctx, size) {
  const page = await openReader(ctx, size);
  await openWord(page);
  await answers(ctx, page, 'Listen', '.hl-popup');
  await clear(page);
  await toChapterEnd(page);
  await answers(ctx, page, 'Check them one by one', 'book');
}

async function backups(ctx, size) {
  const page = await openReader(ctx, size);
  await openSettingsAt(page, 'data');
  await answers(ctx, page, 'Back up now', '.settings-book');
  await clear(page);
  await openCopies(page);
  await answers(ctx, page, 'Back up now', '.copies-place');
  await page.clickButton('Undo', { within: '.copies-changes', reveal: true });
  await answers(ctx, page, 'Undo 4,000', '.copies-changes');
}

async function startPage(ctx, size) {
  const page = await openReader(ctx, size);
  await toStartPage(page);
  await answers(ctx, page, 'Back up now', '#upload-area');
  await answers(ctx, page, 'Continue reading', '#upload-area', PLACE_OPENS);
  await page.waitForBook();
  await toStartPage(page);
  await answers(ctx, page, 'Remove La casa de los relojes from recent books', '#upload-area');
}

export async function phoneAnswersWhileReading(ctx) {
  await whileReading(ctx, PHONE);
}

export async function laptopAnswersWhileReading(ctx) {
  await whileReading(ctx, LAPTOP);
}

export async function phoneBackupsAnswer(ctx) {
  await backups(ctx, PHONE);
}

export async function laptopBackupsAnswer(ctx) {
  await backups(ctx, LAPTOP);
}

export async function phoneStartPageAnswers(ctx) {
  await startPage(ctx, PHONE);
}

export async function laptopStartPageAnswers(ctx) {
  await startPage(ctx, LAPTOP);
}
