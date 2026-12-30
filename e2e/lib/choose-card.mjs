/** Practice with one card, whose answers are always the same three: which card a word gets otherwise depends on the definitions the device holds. */
import { chooseDueOrNew } from './practice-start.mjs';

const DAY = 24 * 60 * 60 * 1000;

/** Open the Spanish book, save hablaba, vivía and miraba as Learning, and set hablar at Choose (the others not due). */
export async function oneChooseCard(page, ctx) {
  await page.goto(ctx.appUrl);
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
  }
  await page.openBook(ctx.books.spanish);
  for (const word of ['hablaba', 'vivía', 'miraba']) {
    // The first word's card has a line on its form, which comes with the form table; the others have no definition here.
    await page.markWord(word, 'Learning', { shows: word === 'hablaba' ? 'used to do' : null });
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to Learning` }, word);
  }
  await page.evaluate((day) => {
    // Choose is stored under code 3 (src/practice/steps.ts, storedStep).
    const later = { box: 3, due: Date.now() + 10 * day, step: 0, level: 1 };
    return window.__e2e.givePractice({ es: { hablar: { box: 1, due: 0, step: 3, level: 1 }, vivir: later, mirar: later } });
  }, DAY);
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with 1 word', { within: '.practice' });
  return page.waitFor(() => {
    const buttons = [...document.querySelectorAll('.practice-choice')];
    return buttons.length === 3 ? buttons.map((b) => b.querySelector('.practice-choice-text').textContent) : null;
  }, { timeout: 15_000, message: 'a Choose card with three words' });
}
