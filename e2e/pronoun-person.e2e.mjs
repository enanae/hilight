/**
 * German "sie" is she, they or the polite you; the app's own short definitions list all three, "she" first. The verb
 * beside it chooses (src/app/pronoun-person.ts): in "Dann gingen sie nach Hause" the word panel shows "they", in "Und
 * sie geht" "she", with no sentence translation on this device (language readiness, 14 Dec: every "sie" showed "she").
 * The dictionary is a stand-in that knows every word.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { epub, paragraphs } from './fixtures/books.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };

function book() {
  return epub({
    id: 'e2e-de-sie',
    title: 'Am Abend',
    author: 'Test E2E',
    lang: 'de',
    toc: [{ label: 'Eins', href: 'c1.xhtml' }],
    sections: [{ file: 'c1.xhtml', title: 'Eins', body: `<h2>Eins</h2>\n${paragraphs(['Dann gingen sie nach Hause. Die Mutter wartete. Und sie geht in die Küche.'])}` }],
  });
}

/** The first line of the low panel of the `nth` printed `text`, once it is shown. */
async function lineOf(page, text, nth) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `"${text}" is in the book`);
  await page.longPress(rect.x, rect.y);
  await page.waitFor((t) => window.__e2e.popupLabel() === `Definition of ${t}`, { message: `the panel of ${text}` }, text);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss')?.textContent || null, { message: 'its line' });
  await page.settled({ atLeast: 400 });
  const line = await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-gloss').textContent);
  await page.key('Escape');
  await page.settled({ atLeast: 400 });
  return line;
}

export async function phoneSieIsTheyOrSheByItsVerb(ctx) {
  const path = join(tmpdir(), 'e2e-am-abend.epub');
  writeFileSync(path, book());
  const page = await ctx.newPage({ ...PHONE, formTables: 'real' });
  page.answerOutside((request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    if (request.method === 'OPTIONS') return [204, ''];
    if (!url.pathname.includes('/page/definition/')) return [404, JSON.stringify({ title: 'Not found.' })];
    const word = decodeURIComponent(url.pathname.split('/').pop());
    return [200, JSON.stringify({ de: [{ partOfSpeech: 'Pronoun', language: 'German', definitions: [{ definition: `test meaning of “${word}”`, examples: [] }] }] })];
  });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  await page.settled({ atLeast: 500 });

  const first = await lineOf(page, 'sie', 0);
  assert.match(first, /\bthey\b/, `"Dann gingen sie": they (${first})`);
  assert.match(await lineOf(page, 'sie', 1), /\bshe\b/, '"Und sie geht": she');
  await page.close();
}
