#!/usr/bin/env node
/**
 * Mac task 2 (9 Dec 2026): look for a Finnish starter book in modern spelling with an open licence (CC BY or
 * CC BY-SA, not NC), to replace the 1917 translation in public/starters/fi.epub. The cloud can't reach StoryWeaver.
 *
 *   node tools/mac-morning/find-finnish-books.mjs > ~/hilight-data/finnish-candidates.json
 *
 * Asks StoryWeaver's search for Finnish books and Finnish Wikisource for its fairy-tale category, and prints one JSON
 * list of candidates: title, source, licence (where the source says it), reading level and the address of the text.
 * Picking one and building the EPUB (tools/starters/storybooks-book.mjs style) is done afterwards in the cloud.
 * About 1 minute.
 */
const HEADERS = { 'User-Agent': 'hilight-starter-search/1.0', Accept: 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const found = [];

async function json(url) {
  await sleep(1000);
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

try {
  for (let page = 1; page <= 5; page++) {
    const data = await json(`https://storyweaver.org.in/api/v1/books-search?languages[]=Finnish&page=${page}&per_page=24`);
    const books = data.data ?? [];
    for (const b of books) {
      found.push({ source: 'StoryWeaver', title: b.title, level: b.level, licence: b.license_type ?? b.license ?? null, url: `https://storyweaver.org.in/stories/${b.slug}` });
    }
    if (books.length < 24) break;
  }
} catch (error) {
  found.push({ source: 'StoryWeaver', error: error.message });
}

try {
  const params = new URLSearchParams({ action: 'query', list: 'categorymembers', cmtitle: 'Luokka:Sadut', cmlimit: '200', format: 'json', origin: '*' });
  const data = await json(`https://fi.wikisource.org/w/api.php?${params}`);
  for (const m of data.query?.categorymembers ?? []) {
    found.push({ source: 'fi.wikisource', title: m.title, licence: 'public domain text (check translation date and spelling)', url: `https://fi.wikisource.org/wiki/${encodeURIComponent(m.title)}` });
  }
} catch (error) {
  found.push({ source: 'fi.wikisource', error: error.message });
}

console.log(JSON.stringify(found, null, 1));
console.error(`${found.filter((f) => !f.error).length} candidates; errors: ${found.filter((f) => f.error).map((f) => `${f.source}: ${f.error}`).join('; ') || 'none'}`);
