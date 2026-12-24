/** What the browser tests of the Korean language pack share: a reader who uses it, and what it does and keeps. */

/** Whether a language pack's worker runs, as crash-guard.ts keeps it. */
export const packRuns = () => Object.values(JSON.parse(localStorage.getItem('hilight-in-use') ?? '{"tabs":{}}').tabs).some((tab) => tab.holder?.kind === 'pack') || null;

/** The parts of Korean splits kept on the device (kept-splits.ts), and whether the book's dictionary forms are among them. */
export async function keptKorean() {
  const cache = await caches.open('hilight-book-splits');
  const parts = (await cache.keys()).filter((request) => /\/ko\/kiwi-[^/]+\/[^/]+\/\d+$/.test(request.url));
  let complete = false;
  for (const request of parts) if ((await (await cache.match(request)).json()).forms === 'all') complete = true;
  return { parts: parts.length, complete };
}

export async function koreanReader(ctx) {
  const page = await ctx.newPage();
  page.answerOutside((request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    if (request.method === 'OPTIONS') return [204, ''];
    const REST = '/api/rest_v1/page/definition/';
    if (!url.pathname.startsWith(REST)) return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
    const word = decodeURIComponent(url.pathname.slice(REST.length));
    return [200, JSON.stringify({ ko: [{ partOfSpeech: 'Noun', language: 'ko', definitions: [{ definition: `the word ${word}` }] }] })];
  });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  return page;
}
