/**
 * Scenes for e2e/screens.mjs: the ends of a chapter and of the book, the title page, and the places one step inside the
 * word panel, a word's page and Vocabulary. tools/thumb-ranking.mjs reads from them where the buttons are.
 */
import { titlePage } from './before-reading.mjs';

const STARTER = new URL('../../tests/fixtures/raton-perez.epub', import.meta.url).pathname;

/** The Spanish test book has three, and the scenes start in the first. */
const CHAPTERS = 3;

const calmDown = (page, ms = 600) => page.settled({ atLeast: ms });
const buttonInBook = (page, selector) => page.evaluate((s) => window.__e2e.root().querySelector(s).click(), selector);

async function scrollToEnd(page) {
  // The end of a chapter is drawn on the way there, so the first time stops short of it.
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => {
      const s = window.__e2e.scroller();
      s.scrollTop = s.scrollHeight;
    });
    await calmDown(page);
  }
}

const TITLE_PAGE = {
  name: 'title-page',
  keys: ['title-page'],
  sizes: ['phone'],
  async run(page, ctx) {
    await page.evaluate(() => localStorage.setItem('hilight-title-page', 'on'));
    await page.openBook(STARTER);
    await page.waitFor(titlePage, { message: 'the title page' });
    await ctx.capture('title-page');
  },
};

const ENDS = {
  name: 'ends',
  keys: ['chapter-end', 'chapter-end-asking', 'book-end'],
  sizes: ['phone'],
  async run(page, ctx) {
    await ctx.ensureBook('es');
    await scrollToEnd(page);
    await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn'), { message: 'Mark them Known' });
    await ctx.capture('chapter-end');
    await buttonInBook(page, '.hl-mark-rest-btn');
    await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-yes'), { message: 'the question' });
    await ctx.capture('chapter-end-asking');
    await buttonInBook(page, '.hl-mark-rest-keep');
    for (let chapter = 1; chapter < CHAPTERS; chapter++) {
      await buttonInBook(page, '.hl-end-banner');
      await calmDown(page, 1500);
    }
    await scrollToEnd(page);
    await ctx.capture('book-end');
  },
};

const WORD_STEPS = {
  name: 'word-steps',
  keys: ['word-splits', 'word-lists', 'word-define', 'word-context', 'word-forms', 'word-family'],
  sizes: ['phone'],
  async run(page, ctx) {
    await ctx.ensureBook('es');
    const inPanel = { within: '.hl-popup' };
    await page.markWord('con');
    await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel' });
    await page.clickButton('Add to your lists', inPanel);
    await ctx.capture('word-lists');
    await page.clickButton('Add to your lists', inPanel);
    await page.clickButton('Fix', inPanel);
    await page.clickButton('Word splits', { ...inPanel, partial: true });
    await ctx.capture('word-splits');
    await page.clickButton('Back', { ...inPanel, partial: true });
    await page.clickButton('Back', { ...inPanel, partial: true });
    await page.clickButton('Open in Vocabulary', inPanel);
    await calmDown(page, 1500);
    for (const tab of ['Define', 'Context', 'Forms', 'Family']) {
      await page.clickButton(tab, { within: '#vocab-panel' });
      await ctx.capture(`word-${tab.toLowerCase()}`);
    }
  },
};

const SELECT = {
  name: 'vocab-select',
  keys: ['vocab-select', 'vocab-select-level'],
  sizes: ['phone'],
  async run(page, ctx) {
    await ctx.ensureBook('es');
    const inVocabulary = { within: '#vocab-panel' };
    await page.openPlace('Vocabulary');
    await calmDown(page);
    await page.clickButton('More', { within: '#vocab-panel .vt-search-row' });
    await page.clickButton('Select');
    await ctx.capture('vocab-select');
    await page.clickButton('Select all', inVocabulary);
    await page.clickButton('Give', { ...inVocabulary, partial: true });
    await ctx.capture('vocab-select-level');
  },
};

export const STEPS_SCENES = [TITLE_PAGE, ENDS, WORD_STEPS, SELECT];
