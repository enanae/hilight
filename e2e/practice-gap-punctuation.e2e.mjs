/**
 * A gap at a line's end keeps the full stop after it on its line (Ane, 10 Dec: "su ______" then a lone "." on the next
 * line, on a Choose card). piel is saved at Produce: its gap ends the sentence. At each phone width, the stop stands
 * on the gap's line.
 *
 * E2E_SHOTS=<dir> also writes screenshots there; E2E_THEME=sepia|dark takes them in that colour scheme.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';

export const startsWithOldSettings = true;

export const knownDefects = {};

const shotsDir = process.env.E2E_SHOTS ?? null;
const WIDTHS = [320, 360, 375, 390, 393, 402, 414, 430];

const PIEL = { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'skin', examples: [] }] }] };

export async function gapKeepsItsFullStop(ctx) {
  const before = ctx.fixtures.definitions.piel;
  ctx.fixtures.definitions.piel = PIEL;
  try {
    await everyWidth(ctx);
  } finally {
    if (before === undefined) delete ctx.fixtures.definitions.piel;
    else ctx.fixtures.definitions.piel = before;
  }
}

async function everyWidth(ctx) {
  const broken = [];
  for (const width of WIDTHS) {
    const page = await ctx.newPage({ width, height: 800 });
    await page.goto(ctx.appUrl);
    if (process.env.E2E_THEME) {
      await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
      await page.reload();
    }
    await page.openBook(ctx.books.spanishPiel);
    const rect = await page.wordRect('piel', 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor(() => window.__e2e.levelsOf('piel')[0] === '1', { message: '"piel" set to Learning' });
    // At Produce (stored code 2): the sentence with the word's gap, which ends it.
    await page.evaluate(() => localStorage.setItem('hilight-practice', JSON.stringify({ es: { piel: { box: 1, due: 0, step: 2, level: 1 } } })));
    await page.evaluate(() => document.querySelector('#btn-practice')?.click());
    if (!(await page.evaluate(() => document.querySelector('.practice-content')))) await page.key('l');
    await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
    await page.clickButton('Words due today', { within: '.practice', partial: true });
    await page.clickButton('Start with 1 word', { within: '.practice' });
    await page.waitFor(() => document.querySelector('.practice-card .practice-sentence .practice-blank'), { timeout: 15_000, message: 'the gap' });
    // The stop's line: a range over the sentence's last character.
    const lines = await page.evaluate(() => {
      const sentence = document.querySelector('.practice-card .practice-sentence');
      const walker = document.createTreeWalker(sentence, NodeFilter.SHOW_TEXT);
      let stop = null;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.textContent.includes('.')) stop = node;
      const range = document.createRange();
      const at = stop.textContent.lastIndexOf('.');
      range.setStart(stop, at);
      range.setEnd(stop, at + 1);
      const dot = range.getBoundingClientRect();
      const gap = sentence.querySelector('.practice-blank').getBoundingClientRect();
      return { gap: Math.round(gap.bottom), dot: Math.round(dot.bottom) };
    });
    if (Math.abs(lines.gap - lines.dot) > 8) broken.push(`${width} px: gap ends at ${lines.gap}, full stop at ${lines.dot}`);
    if (shotsDir && (width === 393 || width === 402)) await page.screenshot(join(shotsDir, `${process.env.E2E_THEME ? `${process.env.E2E_THEME}-` : ''}gap-${width}.png`));
    await page.close?.();
  }
  assert.deepEqual(broken, [], 'the full stop stands on the gap\'s line at every width');
}
