/**
 * The first-page check (Ane, 8 Dec 2026): open a starter book, then open every different word from its first
 * page on, until at least 200 different words are covered, and record what the word panel shows for each:
 * the word as headed, Context, Define, Forms, the Fix list and its two tools. Phrases listed in
 * FIRST_PAGE_PHRASES are chosen with the mouse and recorded too. The dictionary answers come from a file of
 * recorded Wiktionary answers (lib/recorded-dictionary.mjs), so a run can be repeated in the cloud after a fix.
 *
 * Not a test: it does nothing unless FIRST_PAGE_LANGS is set.
 *
 *   FIRST_PAGE_LANGS=de,ja,ar FIRST_PAGE_OUT=/tmp/fp FIRST_PAGE_CACHE=/tmp/fp/wiktionary.json.gz \
 *     [FIRST_PAGE_FETCH=1] [FIRST_PAGE_WORDS=200] node e2e/run.mjs --files=first-page.e2e.mjs
 *
 * FIRST_PAGE_FETCH=1 sends answers not yet recorded to Wiktionary and records them (only where Wiktionary
 * answers, e.g. not from the cloud). FIRST_PAGE_FETCH=render reads them from Wiktionary's rendered pages instead,
 * which the cloud can reach (see RecordedDictionary). FIRST_PAGE_PHRASES is a JSON file { "<lang>": ["phrase as printed", ...] }.
 * FIRST_PAGE_TRANSLATE=1 also presses "Translate the sentence" in each panel and records what Context shows after
 * (`translated`), with the translation models the app downloads; FIRST_PAGE_NO_TRANSLATIONS=1 turns off the stand-in.
 * FIRST_PAGE_BOOKS=<dir> opens <dir>/<lang>.epub in place of the starter, and FIRST_PAGE_TRANSLATIONS=<dir> reads the
 * stand-in translations from <dir>/<lang>.json, so that a check can run on new text never used before (held-out rule).
 * FIRST_PAGE_ENGINE=<dir> translates with the app's own engine while the check runs (tools/translation-engine.mjs), from
 * the model files in <dir>/<lang>en, in place of the stand-in translations: every sentence, and the sentence without
 * the word that the panel reads the word's part from, as on a device that translates.
 * FIRST_PAGE_ONLY=<file> opens only the words in the file, one a line, in lower case.
 * FIRST_PAGE_TABS=define reads only the tabs named beside Context (define, forms, fix), which is much faster.
 * FIRST_PAGE_DOWNLOADED=1 reads with the language's dictionary downloaded, as after Settings, Data, Downloads: no answers
 * need recording, and nothing is asked of Wiktionary.
 * FIRST_PAGE_CHAPTERS=<n> stops after the book's first n chapters, and FIRST_PAGE_EVERY=1 opens every word on those
 * pages, repeats included, as a reader tapping word after word would (Ane, 18 Dec 2026: the Arabic starter's first
 * five stories).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RecordedDictionary } from './lib/recorded-dictionary.mjs';
import { loadTranslator } from '../tools/translation-engine.mjs';
import { pointsAlong } from './lib/points.mjs';

export const knownDefects = {};

/** With FIRST_PAGE_ONLY=<file>: the words to open, one a line, in lower case; the others are passed over. */
const ONLY = process.env.FIRST_PAGE_ONLY ? new Set(readFileSync(process.env.FIRST_PAGE_ONLY, 'utf8').split('\n').filter(Boolean)) : null;

const STARTER = (lang) => process.env.FIRST_PAGE_BOOKS ? `${process.env.FIRST_PAGE_BOOKS}/${lang}.epub` : new URL(`../public/starters/${lang}.epub`, import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** When the engine (FIRST_PAGE_ENGINE) last answered a translation. */
let engineAnswered = 0;
/**
 * How long the engine must have been asked nothing before a panel counts as finished. Without this wait, a panel whose
 * definitions were all recorded was read before its translation came, and said "No definition was found." where a
 * reader sees "smear campaign" (Danish smædekampagne, 23 Dec 2026).
 */
const ENGINE_REST_MS = 800;

/** The panel body's text once it has stopped changing, and no dictionary request or translation is open. */
async function settledBody(page, dictionary, selector = '.hl-popup-body') {
  let last = null;
  let same = 0;
  const from = Date.now();
  const engineRests = () => !process.env.FIRST_PAGE_ENGINE || Date.now() - Math.max(from, engineAnswered) >= ENGINE_REST_MS;
  for (let i = 0; i < 200; i++) {
    await dictionary.quiet(250, 60_000);
    const now = await page.evaluate((sel) => {
      const p = window.__e2e.popup();
      const body = p?.querySelector(sel);
      return body ? body.innerText.replace(/\n{2,}/g, '\n').trim() : null;
    }, selector);
    if (now !== null && now === last && engineRests() && !/^Looking up|Looking it up|Loading/m.test(now)) {
      if (++same >= 2) return now;
    } else same = 0;
    last = now;
    await sleep(120);
  }
  return last;
}

const clickTab = (page, label) =>
  page.evaluate((l) => {
    const tab = window.__e2e.popup()?.querySelector(`[role="tab"][data-label="${l}"]`);
    tab?.click();
    return tab !== null && tab !== undefined;
  }, label);

const clickFixRow = (page, start) =>
  page.evaluate((s) => {
    const row = [...(window.__e2e.popup()?.querySelectorAll('.fix-row') ?? [])].find((b) => b.innerText.trim().startsWith(s));
    row?.click();
    return row !== undefined;
  }, start);

async function closePanel(page) {
  for (let i = 0; i < 4; i++) {
    if (await page.evaluate(() => window.__e2e.popup() === null)) return;
    await page.key('Escape');
    await sleep(120);
  }
}

/** Every tab of the panel open at a word, as text. */
/**
 * With FIRST_PAGE_TRANSLATE: the panel's first tab after pressing "Translate the sentence", with the device's own
 * translation models (on a computer that can download them), so that the check sees the definition the translation
 * picks. Null when the panel offers no translation; "(no translation after 3 min)" when none came.
 */
async function translatedBody(page, dictionary) {
  const pressed = await page.evaluate(() => {
    const button = [...(window.__e2e.popup()?.querySelectorAll('button') ?? [])].find((b) => b.textContent?.trim() === 'Translate the sentence');
    button?.click();
    return button !== undefined;
  });
  if (!pressed) return null;
  for (let i = 0; i < 360; i++) {
    await sleep(500);
    const waiting = await page.evaluate(() => /Translate the sentence|Translating|Downloading/u.test(window.__e2e.popup()?.innerText ?? ''));
    if (!waiting) return settledBody(page, dictionary);
  }
  return '(no translation after 3 min)';
}

/** The tabs read beside Context: all of them, or those FIRST_PAGE_TABS names. */
const TABS = new Set((process.env.FIRST_PAGE_TABS ?? 'define,forms,fix').split(','));

async function readPanel(page, dictionary) {
  const out = {};
  out.head = await page.evaluate(() => window.__e2e.popup()?.querySelector('#hl-popup-name')?.textContent ?? null);
  out.label = await page.evaluate(() => window.__e2e.popupLabel?.() ?? null);
  out.context = await settledBody(page, dictionary);
  if (process.env.FIRST_PAGE_TRANSLATE) out.translated = await translatedBody(page, dictionary);
  for (const [tab, key] of [
    ['Define', 'define'],
    ['Forms', 'forms'],
    ['Fix', 'fix'],
  ].filter(([, key]) => TABS.has(key))) {
    if (!(await clickTab(page, tab))) {
      out[key] = '(no tab)';
      continue;
    }
    out[key] = await settledBody(page, dictionary);
  }
  if (TABS.has('fix') && (await clickFixRow(page, 'Definition')) && (await clickFixRow(page, 'If no definition fits'))) {
    out.fixForm = await settledBody(page, dictionary);
    await page.key('Escape');
    await sleep(150);
  }
  if (TABS.has('fix') && (await clickFixRow(page, 'Word splits'))) {
    out.fixEdge = await settledBody(page, dictionary);
    await page.key('Escape');
    await sleep(150);
  }
  await clickTab(page, 'Context');
  return out;
}

/**
 * With FIRST_PAGE_MARK=<n>: give the word the n-th level of the panel's row (1 is the first), as a reader marking
 * words while reading does, then open it again and read what the panel shows now.
 */
async function markAndReopen(page, dictionary, index, nth) {
  const marked = await page.evaluate((n) => {
    const button = window.__e2e.popup()?.querySelectorAll('.level-band-row button[aria-pressed]')[n - 1];
    if (button?.getAttribute('aria-pressed') !== 'true') button?.click();
    return button !== undefined;
  }, nth);
  if (!marked) return '(no level row)';
  await sleep(400);
  await closePanel(page);
  if (!(await openWord(page, index))) return '(the panel did not open again)';
  return settledBody(page, dictionary);
}

/** Open the word span at `index` of the reader with a click, and wait for its panel. */
async function openWord(page, index) {
  const rect = await page.evaluate((i) => {
    const span = window.__e2e.words()[i];
    if (!span) return null;
    span.scrollIntoView({ block: 'center' });
    return window.__e2e.rect(span);
  }, index);
  if (!rect) return false;
  await sleep(60);
  const again = await page.evaluate((i) => window.__e2e.rect(window.__e2e.words()[i]), index);
  await page.click(again.x, again.y);
  try {
    await page.waitFor(() => window.__e2e.popup() !== null, { timeout: 3000, message: 'the panel' });
    return true;
  } catch {
    return false;
  }
}

async function selectPhrase(page, phrase) {
  const found = await page.evaluate((text) => {
    const h = window.__e2e;
    const words = h.words();
    for (let i = 0; i < words.length; i++) {
      // A phrase given with spaces matches word by word; one without (Japanese) matches joined spans.
      // Letters only: apostrophes and hyphens (J’ai, Жил-был) sit between the word spans, and books curl them.
      const letters = (s) => s.replace(/[^\p{L}\p{N}]/gu, '');
      const wanted = letters(text);
      let joined = '';
      for (let j = i; j < words.length && joined.length < wanted.length; j++) {
        joined += letters(words[j].textContent);
        if (joined === wanted) {
          words[i].scrollIntoView({ block: 'center' });
          return { first: i, last: j };
        }
      }
    }
    return null;
  }, phrase);
  if (!found) return null;
  await sleep(80);
  const [a, b] = await page.evaluate((f, l) => [window.__e2e.rect(window.__e2e.words()[f]), window.__e2e.rect(window.__e2e.words()[l])], found.first, found.last);
  await page.dragMouse(pointsAlong(a, b));
  try {
    await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { timeout: 3000, message: 'the phrase panel' });
  } catch {
    return { phrase, error: 'no phrase panel', label: await page.evaluate(() => window.__e2e.popupLabel?.() ?? null) };
  }
  return found;
}

/** The checker's own translations of the book's sentences into English (tools/first-page-check/translations/<lang>.json), or null. */
function translationsFor(lang) {
  const path = process.env.FIRST_PAGE_TRANSLATIONS ? `${process.env.FIRST_PAGE_TRANSLATIONS}/${lang}.json` : new URL(`../tools/first-page-check/translations/${lang}.json`, import.meta.url).pathname;
  return process.env.FIRST_PAGE_NO_TRANSLATIONS || !existsSync(path) ? null : JSON.parse(readFileSync(path, 'utf8'));
}

/**
 * A stand-in for the browser's translator, ready without a download, that answers from the checker's translations,
 * so that the panel picks the definition that fits the sentence as it does on a device that translates. Text it has
 * no translation for is listed in window.__untranslated, and its translation fails.
 */
function translatorStandIn(translations) {
  return `(() => {
    const pairs = Object.entries(${JSON.stringify(translations)}).sort((a, b) => b[0].length - a[0].length);
    window.__untranslated = [];
    const translate = async (text) => {
      let out = text.replace(/\\s+/g, ' ').trim();
      for (const [from, to] of pairs) out = out.split(from).join(to);
      // Text it cannot translate fails, as a translator that could not would: echoing the book's own words back made
      // the panel read them as the word's English (comme "comme"), which no device does (14 Dec).
      if (out === text.replace(/\\s+/g, ' ').trim()) {
        window.__untranslated.push(text);
        throw new Error('no translation for this text');
      }
      return out;
    };
    Object.defineProperty(globalThis, 'Translator', { configurable: true, value: {
      availability: async () => 'available',
      create: async () => ({ translate }),
    } });
  })();`;
}

/** An address the page may ask, answered by this check and never sent on: its `q` in English. */
const ENGINE_ADDRESS = 'https://en.wiktionary.org/first-page-check/translate';

/** With FIRST_PAGE_ENGINE: the browser's translator, answered by the app's own engine running in this check. */
const ENGINE_STAND_IN = `Object.defineProperty(globalThis, 'Translator', { configurable: true, value: {
  availability: async () => 'available',
  create: async () => ({ translate: async (text) => (await fetch('${ENGINE_ADDRESS}?q=' + encodeURIComponent(text))).text() }),
} });`;

/** Answers ENGINE_ADDRESS with the engine and everything else with the dictionary. */
async function engineAnswerer(lang, dictionary) {
  const { translate } = await loadTranslator(lang, 'en', join(process.env.FIRST_PAGE_ENGINE, `${lang}en`));
  const known = new Map();
  const answerDictionary = dictionary.answerer();
  return async (request) => {
    if (!request.url.startsWith(ENGINE_ADDRESS)) return answerDictionary(request);
    const text = new URL(request.url).searchParams.get('q');
    if (!known.has(text)) known.set(text, translate([text])[0]);
    engineAnswered = Date.now();
    return [200, known.get(text)];
  };
}

/** With FIRST_PAGE_DOWNLOADED: store the language's dictionary as its download does, the parts first and the index last. */
const storeDictionary = (page, lang) =>
  page.evaluate(async (language) => {
    const folder = new URL(`dictionaries/${language}/`, location.href).href;
    const cache = await caches.open('hilight-dictionaries');
    const { parts } = await (await fetch(`${folder}index.json`)).json();
    await cache.addAll(parts.map(({ file }) => folder + file));
    await cache.add(`${folder}index.json`);
  }, lang);

async function checkLanguage(ctx, lang, dictionary, out) {
  const target = Number(process.env.FIRST_PAGE_WORDS ?? 230);
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false, formTables: 'real' });
  const engine = Boolean(process.env.FIRST_PAGE_ENGINE);
  page.answerOutside(engine ? await engineAnswerer(lang, dictionary) : dictionary.answerer());
  if (engine) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: ENGINE_STAND_IN });
  const translations = engine ? null : translationsFor(lang);
  if (translations) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: translatorStandIn(translations) });
  await page.goto(ctx.appUrl);
  await page.evaluate((l) => {
    localStorage.setItem('hilight-tap-changes-level', 'off');
    // Languages written without spaces take their language pack without the question.
    if (['ja', 'zh', 'ko', 'th'].includes(l)) localStorage.setItem('hilight-analysers', JSON.stringify({ [l]: 'yes' }));
    if (l === 'ja') localStorage.setItem('hilight-japanese-word-data', 'ipadic');
  }, lang);
  if (process.env.FIRST_PAGE_DOWNLOADED) await storeDictionary(page, lang);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(STARTER(lang), { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the language pack ready' });
  await page.settled({ atLeast: 800 });
  await dictionary.quiet(500);

  const keys = new Set();
  const printedSeen = new Set();
  const words = [];
  const phrasesWanted = new Set(out.phrases ?? []);
  const phrases = [];
  let chapter = 0;
  const chapters = Number(process.env.FIRST_PAGE_CHAPTERS ?? 40);
  const everyWord = Boolean(process.env.FIRST_PAGE_EVERY);
  while ((everyWord || keys.size < target) && chapter < chapters) {
    const spans = await page.evaluate(() =>
      window.__e2e.words().map((s) => ({ text: s.textContent, key: s.dataset.word, level: s.dataset.level, sentence: (s.closest('p,h1,h2,h3,h4,li,div')?.textContent ?? '').trim().slice(0, 200) })),
    );
    const chapterTitle = await page.evaluate(() => document.querySelector('#footline .footline-place')?.innerText.split('\n')[0] ?? '');
    // The book opens where its story starts (past a Gutenberg notice and title pages): the check starts there too.
    const opensAt = chapter > 0 ? 0 : await page.evaluate(() => Math.max(0, window.__e2e.words().findIndex((s) => s.getBoundingClientRect().bottom > 0)));
    for (let i = opensAt; i < spans.length && (everyWord || keys.size < target); i++) {
      const s = spans[i];
      const printed = s.text.toLowerCase();
      keys.add(s.key);
      // With FIRST_PAGE_EVERY every word on the page is opened, as a reader tapping one after another would.
      if (printedSeen.has(printed) && !everyWord) continue;
      printedSeen.add(printed);
      if (ONLY && !ONLY.has(printed)) continue;
      const before = page.requests.filter((u) => u.includes('wiktionary')).length;
      const started = Date.now();
      if (process.env.FIRST_PAGE_SPANS_ONLY) {
        words.push({ n: words.length + 1, chapter, index: i, printed: s.text, key: s.key, sentence: s.sentence });
        continue;
      }
      // A click can land while the panel before it is still closing: one more try.
      const opened = (await openWord(page, i)) || (await closePanel(page), await sleep(300), await openWord(page, i));
      const record = { n: words.length + 1, chapter, chapterTitle, index: i, printed: s.text, key: s.key, sentence: s.sentence };
      if (!opened) record.error = 'the panel did not open';
      else Object.assign(record, await readPanel(page, dictionary));
      if (opened && process.env.FIRST_PAGE_MARK) record.afterMark = await markAndReopen(page, dictionary, i, Number(process.env.FIRST_PAGE_MARK));
      record.requests = page.requests.filter((u) => u.includes('wiktionary')).length - before;
      record.ms = Date.now() - started;
      await closePanel(page);
      words.push(record);
      if (words.length % 20 === 0) {
        dictionary.save();
        console.log(`  ${lang}: ${words.length} words, ${keys.size} keys, ${dictionary.fetched} fetched, ${dictionary.missing.size} missing`);
      }
    }
    // Phrases on this chapter's page.
    const text = spans.map((s) => s.text).join(' ');
    for (const phrase of process.env.FIRST_PAGE_SPANS_ONLY ? [] : [...phrasesWanted]) {
      const letters = (s) => s.replace(/[^\p{L}\p{N}]/gu, '');
      if (!letters(spans.map((s) => s.text).join('')).includes(letters(phrase))) continue;
      phrasesWanted.delete(phrase);
      const found = await selectPhrase(page, phrase);
      const record = { phrase, chapter };
      if (!found) record.error = 'not found on the page';
      else if (found.error) Object.assign(record, found);
      else {
        record.context = await settledBody(page, dictionary);
        for (const [tab, key] of [
          ['Words', 'words'],
          ['Forms', 'forms'],
        ]) {
          if (await clickTab(page, tab)) record[key] = await settledBody(page, dictionary);
        }
        record.label = await page.evaluate(() => window.__e2e.popupLabel?.() ?? null);
        record.tabs = await page.evaluate(() => [...(window.__e2e.popup()?.querySelectorAll('[role="tab"]') ?? [])].map((t) => t.dataset.label));
      }
      await closePanel(page);
      phrases.push(record);
    }
    if (keys.size >= target && !everyWord) break;
    if (chapter + 1 >= chapters) break;
    // The top "Next chapter" is scrolled out of view by now: any of the chapter's Next chapter controls will do.
    const firstWord = spans[0]?.text + spans.length;
    const next = await page.evaluate(() => {
      const sel = 'button, a, [role="button"]';
      const all = [...(window.__e2e.root()?.querySelectorAll(sel) ?? []), ...document.querySelectorAll(sel)];
      const b = all.find((el) => /Next chapter/.test(el.getAttribute('aria-label') ?? el.textContent ?? ''));
      if (!b) return false;
      b.scrollIntoView({ block: 'center' });
      b.click();
      return true;
    });
    if (!next) break;
    chapter++;
    // A book shorter than the words wanted ends here: past its last chapter comes the book's end, with no words.
    const turned = await page
      .waitFor((was) => { const w = window.__e2e.words(); return w.length > 0 && w[0].textContent + w.length !== was && !window.__e2e.busy(); }, { timeout: 30_000, message: 'the next chapter' }, firstWord)
      .then(() => true, () => false);
    if (!turned) break;
    await page.settled({ atLeast: 600 });
    await dictionary.quiet(500);
  }
  for (const phrase of phrasesWanted) phrases.push({ phrase, error: 'not reached' });
  dictionary.save();
  const untranslated = await page.evaluate(() => [...new Set(window.__untranslated ?? [])]);
  writeFileSync(join(out.dir, `${lang}.json`), JSON.stringify({ lang, keys: keys.size, words, phrases, missing: [...dictionary.missing], untranslated, errors: page.errors }, null, 1));
  console.log(`  ${lang}: done, ${words.length} printed forms, ${keys.size} keys, ${phrases.length} phrases, ${dictionary.missing.size} answers missing`);
  await page.close();
}

export async function firstPageCheck(ctx) {
  const langs = process.env.FIRST_PAGE_LANGS;
  if (!langs) return;
  const dir = process.env.FIRST_PAGE_OUT ?? '/tmp/first-page';
  mkdirSync(dir, { recursive: true });
  const dictionary = new RecordedDictionary(process.env.FIRST_PAGE_CACHE ?? join(dir, 'wiktionary.json.gz'), { fetchMissing: process.env.FIRST_PAGE_FETCH === '1', fromRenderedPages: process.env.FIRST_PAGE_FETCH === 'render' });
  const phrases = process.env.FIRST_PAGE_PHRASES && existsSync(process.env.FIRST_PAGE_PHRASES) ? JSON.parse(readFileSync(process.env.FIRST_PAGE_PHRASES, 'utf8')) : {};
  for (const lang of langs.split(',')) {
    await checkLanguage(ctx, lang, dictionary, { dir, phrases: phrases[lang] });
  }
}
export const timeouts = { firstPageCheck: 4 * 60 * 60 * 1000 };
