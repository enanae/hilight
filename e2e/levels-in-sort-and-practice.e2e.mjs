/**
 * Sort and Practice in every language (lib/levels-agree.mjs): the levels given in a sort are the ones saved and shown on
 * the page, and Practice shows each word at its saved level.
 */
import { inEveryLanguage, manyLevels, openStarter, PHONE, savedLevels, settle, shownLevels } from './lib/levels-agree.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};
export const timeouts = { sortAndPracticeAgree: 1_500_000 };

/** A definition for every word looked up, as Practice needs one. */
const definitionsFor = (language) => (request) => {
  const url = new URL(request.url);
  if (!url.hostname.endsWith('wiktionary.org')) return null;
  if (request.method === 'OPTIONS') return [204, ''];
  const REST = '/api/rest_v1/page/definition/';
  if (!url.pathname.startsWith(REST)) return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
  const word = decodeURIComponent(url.pathname.slice(REST.length));
  return [200, JSON.stringify({ [language]: [{ partOfSpeech: 'Noun', language, definitions: [{ definition: `the word ${word}` }] }] })];
};

/** Press the first of these buttons that is there; false when none is. */
const pressFirst = (page, selectors) =>
  page.evaluate((all) => {
    const button = all.map((selector) => [...document.querySelectorAll(selector)].find((b) => !b.disabled && b.getBoundingClientRect().width > 0)).find(Boolean);
    button?.click();
    return Boolean(button);
  }, selectors);

/** A round of Sort, answered Know it and Not sure in turn, each Not sure word then given Learning; returns how many words were given each level. */
async function sortARound(page) {
  await page.openPlace('Sort words');
  await page.clickButton('In the next pages', { partial: true, within: '.sort' }).catch(() => {});
  await page.clickButton('5', { within: '.sort' });
  await page.clickButton('Sort 5 words', { within: '.sort' });
  for (let i = 0; i < 5; i++) {
    await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: `card ${i + 1}` });
    await page.clickButton(i % 2 === 0 ? 'Know it' : 'Not sure', { within: '.sort' });
    await settle(page);
  }
  await page.clickButton('Save, then sort 2', { within: '.sort' });
  for (let i = 0; i < 2; i++) {
    await page.clickButton('Learning', { within: '.sort', timeout: 15_000 });
    await settle(page);
  }
  await page.waitFor(() => document.querySelectorAll('.sort-end-row').length === 5, { message: 'the end of the sort' });
  const end = await page.evaluate(() => [...document.querySelectorAll('.sort-end-level')].map((level) => level.textContent.trim()));
  await page.clickButton('Back to the book', { within: '.sort' });
  await settle(page, 600);
  return { known: end.filter((level) => level === 'Known').length, learning: end.filter((level) => level === 'Learning').length };
}

/** The words of a session of Practice as its end lists them, with the levels they wear there. */
async function practiseToTheEnd(page) {
  await page.openPlace('Practice');
  await chooseDueOrNew(page, { timeout: 15_000 }).catch(() => {});
  await page.clickButton('Start with', { within: '.practice', partial: true });
  for (let press = 0; press < 40; press++) {
    await settle(page);
    if (await page.evaluate(() => document.querySelector('.practice-end-title') !== null)) break;
    await pressFirst(page, ['.practice-show', '.practice-knew', '.practice-actions .btn-primary', '.practice-choice']);
  }
  await page.waitFor(() => document.querySelector('.practice-end'), { message: 'the end of the session' });
  return page.evaluate(() => [...document.querySelectorAll('.practice-end-item [data-level], .step-ladder-chip > [data-level]')].map((word) => [word.dataset.word ?? word.textContent.trim(), Number(word.dataset.level)]));
}

async function wrongInSortAndPractice(ctx, language) {
  const page = await openStarter(ctx, language, PHONE, 'Download and start reading', definitionsFor(language));
  const wrong = [];
  const differs = async (when) => {
    const [shown, saved] = [await shownLevels(page), await savedLevels(page, language)];
    wrong.push(...manyLevels(shown, when), ...Object.entries(saved).filter(([word, level]) => shown[word] !== undefined && shown[word] !== String(level)).map(([word, level]) => `${when}: ${word} is saved at ${level}, shows ${shown[word]}`));
    return Object.entries(saved);
  };
  const given = await sortARound(page);
  if (given.known !== 3 || given.learning !== 2) wrong.push(`the sort's end lists ${given.known} known and ${given.learning} learning, 3 and 2 were given`);
  const saved = await differs('after the sort');
  const at = (level) => saved.filter(([, own]) => own === level).length;
  if (at(2) !== 3 || at(1) !== 2) wrong.push(`the sort saved ${at(2)} known and ${at(1)} learning, 3 and 2 were given`);

  const rows = await practiseToTheEnd(page);
  if (rows.length === 0) wrong.push('Practice listed no words at its end');
  const now = Object.fromEntries(await differs('after Practice'));
  for (const [word, level] of rows) if (now[word] !== level) wrong.push(`Practice shows ${word} at ${level}, saved at ${now[word]}`);
  await page.close();
  return wrong;
}

export async function sortAndPracticeAgree(ctx) {
  await inEveryLanguage('Sort and Practice', (language) => wrongInSortAndPractice(ctx, language));
}
