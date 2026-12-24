/**
 * Norwegian compounds split where Norsk ordbank splits them (12 Dec, story N5): landsveien is land + vei and årstallet
 * år + tall, read at the linking s. Before, the guess took the s into the head when the head with it was also a word
 * (land + svei "swing", år + stall "stable"). The split comes from public/forms/compounds.nb.txt.gz
 * (tools/build-compound-splits.ts). Årstallet has had a definition of its own since 17 Dec (glosses-nb.txt), so the
 * second word is now arbeidslaget, arbeid + lag at the linking s, not arbeid + slag "blow", printed first in its
 * sentence. COMPOUND_SHOTS=dir saves pictures, in dark mode.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const entry = (definition, partOfSpeech = 'Noun') => ({ nb: [{ partOfSpeech, language: 'Norwegian Bokmål', definitions: [{ definition, examples: [] }] }] });

async function partsOf(page, word, shot) {
  const rect = await page.wordRect(word, 0, { scroll: true });
  assert.ok(rect, `${word} is on the page`);
  await page.longPress(rect.x, rect.y);
  const line = '.hl-popup .word-panel-low-row > .word-panel-low-gloss';
  await page.waitFor((selector) => document.querySelector(selector)?.textContent.includes('+') || null, { timeout: 15_000, message: `the parts of ${word}` }, line);
  await page.settled();
  if (process.env.COMPOUND_SHOTS) await page.screenshot(`${process.env.COMPOUND_SHOTS}/${shot}.png`);
  const text = await page.evaluate((selector) => document.querySelector(selector)?.textContent ?? '', line);
  await page.keyboard?.press?.('Escape');
  return text;
}

export async function aCompoundIsSplitAtItsLinkingS(ctx) {
  const definitions = ctx.fixtures.definitions;
  const added = {
    land: entry('country'),
    vei: entry('road'),
    svei: entry('swing, curve'),
    arbeid: entry('work'),
    lag: entry('team'),
    slag: entry('blow'),
  };
  Object.assign(definitions, added);
  try {
    const page = await ctx.newPage({ width: 390, height: 760, formTables: 'real' });
    await page.goto(ctx.appUrl);
    await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
    await page.reload();
    await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
    await page.openBook(ctx.books.norwegianLinkingS);
    assert.equal(await partsOf(page, 'landsveien', 'landsveien'), 'land country + vei road; way');
    await page.close();
    const again = await ctx.newPage({ width: 390, height: 760, formTables: 'real' });
    await again.goto(ctx.appUrl);
    await again.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
    await again.reload();
    await again.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
    await again.openBook(ctx.books.norwegianLinkingS);
    assert.equal(await partsOf(again, 'Arbeidslaget', 'arbeidslaget'), 'arbeid work + lag team');
    await again.close();
  } finally {
    for (const word of Object.keys(added)) delete definitions[word];
  }
}
