/**
 * Spanish verbs with pronouns joined to their end, and verbs used only with a pronoun before them (Ane, 10 Dec 2026):
 * domínate fell back to the sentence translation, and escabullía showed "me · me", a form of the pronoun me. The
 * dictionary is a stand-in with Wiktionary's own markup for these pages: no page for domínate, and escabullía's line
 * "only used in me escabullía, … of escabullirse".
 *
 * JOINED_PRONOUNS_SHOTS=<folder> keeps a phone screenshot of each word's panel, in dark mode.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { epub, paragraphs } from './fixtures/books.mjs';

export const knownDefects = {};

function book() {
  return epub({
    id: 'e2e-es-joined',
    title: 'La calle de noche',
    author: 'Test E2E',
    lang: 'es',
    toc: [{ label: 'Uno', href: 'c1.xhtml' }],
    sections: [
      {
        file: 'c1.xhtml',
        title: 'Uno',
        body: `<h2>Uno</h2>\n${paragraphs([
          '—Sí, es muy triste, pero domínate, Pablo, o nos van a encontrar —dijo la maestra en voz baja.',
          'Al final de la calle, un gato gris se escabullía por la esquina.',
        ])}`,
      },
    ],
  });
}

const link = (word) => `<span class="form-of-definition-link"><i class="Latn mention" lang="es"><a href="/wiki/${word}#Spanish">${word}</a></i></span>`;
const verb = (...definitions) => ({ es: [{ partOfSpeech: 'Verb', language: 'Spanish', definitions: definitions.map((definition) => ({ definition, examples: [] })) }] });

const PAGES = {
  domina: verb(`inflection of ${link('dominar')}:`),
  dominar: verb('to dominate; to master'),
  dominarse: verb(`<span class="form-of-definition use-with-mention">infinitive of ${link('dominar')}</span> combined with se`),
  escabullía: verb(`<span class="form-of-definition use-with-mention">only used in ${link('me')} ${link('escabullía')}, first-person singular imperfect indicative of ${link('escabullirse')}</span>`),
  escabullirse: verb('to slip away, to sneak off'),
  me: { es: [{ partOfSpeech: 'Pronoun', language: 'Spanish', definitions: [{ definition: 'me', examples: [] }] }] },
};

async function openPanel(page, text) {
  const word = await page.wordRect(text, 0);
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup(), { message: `the panel of ${text}` });
  await page.settled({ atLeast: 1200 });
  return page.evaluate(() => window.__e2e.popup().textContent.replace(/\s+/g, ' '));
}

async function shot(page, name) {
  if (!process.env.JOINED_PRONOUNS_SHOTS) return;
  await page.screenshot(`${process.env.JOINED_PRONOUNS_SHOTS}/${name}.png`);
}

export async function spanishVerbsWithTheirPronounsFindTheirVerb(ctx) {
  const path = join(tmpdir(), 'e2e-la-calle-de-noche.epub');
  writeFileSync(path, book());
  const page = await ctx.newPage();
  page.answerOutside((request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    if (request.method === 'OPTIONS') return [204, ''];
    const word = decodeURIComponent(url.pathname.split('/').pop());
    if (url.pathname.includes('/page/definition/') && word in PAGES) return [200, JSON.stringify(PAGES[word])];
    if (url.searchParams.get('prop') === 'sections') return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
    return [404, JSON.stringify({ title: 'Not found.' })];
  });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  await page.settled({ atLeast: 500 });

  const dominate = await openPanel(page, 'domínate');
  await shot(page, 'dominate');
  assert.match(dominate, /to dominate/, `domínate shows dominar's definition: ${dominate}`);
  await page.clickButton('Close');
  await page.settled({ atLeast: 400 });

  const escabullia = await openPanel(page, 'escabullía');
  await shot(page, 'escabullia');
  assert.match(escabullia, /slip away/, `escabullía shows escabullirse's definition: ${escabullia}`);
  assert.doesNotMatch(escabullia, /\bme me\b/, 'not the pronoun me');
}
