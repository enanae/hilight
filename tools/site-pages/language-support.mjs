// What HiLight has for each reading language, read from the files the app itself loads, so that the Languages page
// changes as soon as a language gains a feature: run `node tools/site-pages/build.mjs` after adding a grammar table,
// a word family file, a voice or a translation model.
//
// Only what no file can say is written here by hand: which languages have words that never change form, and the
// few notes on a feature that a language has only in part. Check them against the app before changing them.
import { existsSync, readFileSync } from 'node:fs';

/** Languages whose words never change form (no endings, no conjugation), so a conjugation table has nothing to show. */
const WORDS_DO_NOT_CHANGE = new Set(['zh', 'th', 'vi']);

/**
 * A feature a language has only in part, with what the reader should expect. Arabic's tables (PR 1107, 17 Dec 2026)
 * cover about 56% of the words in a book.
 */
const PARTLY = {
  tables: { ar: 'For about half the words' },
};

/**
 * Each language's support, `{ code, beta, phraseHelp }` in, one record out per language:
 * definitions and phrases are 'yes' or 'beta'; translation 'yes' or 'not-english'; tables 'yes', 'unneeded' or 'no';
 * families 'yes' or 'no'; voice 'hilight', 'hilight-not-ios' or 'browser'; `notes` holds the partly-there notes by feature.
 */
export function languageSupport(root, languages) {
  const file = (path) => existsSync(new URL(path, root));
  const voices = JSON.parse(readFileSync(new URL('src/voice/voices.json', root), 'utf8'));
  const translationPairs = Object.keys(JSON.parse(readFileSync(new URL('src/translate/models.json', root), 'utf8')).pairs);

  return languages.map(({ code, beta, phraseHelp }) => {
    assertEveryLanguageHas(code, file);
    return {
      code,
      definitions: beta ? 'beta' : 'yes',
      phrases: phraseHelp ? 'yes' : file(`src/phrases/patterns/patterns-${code}.txt`) ? 'beta' : 'no',
      translation: translationPairs.includes(`${code}en`) ? 'yes' : 'not-english',
      tables: file(`public/forms/paradigms.${code}.txt.gz`) ? 'yes' : WORDS_DO_NOT_CHANGE.has(code) ? 'unneeded' : 'no',
      families: file(`public/families/${code}.json.gz`) ? 'yes' : 'no',
      voice: voiceOf(voices, code),
      notes: Object.fromEntries(Object.entries(PARTLY).flatMap(([feature, byCode]) => (byCode[code] ? [[feature, byCode[code]]] : []))),
    };
  });
}

/**
 * HiLight's own voice for a language, from the table the app reads (src/voice/voice-table.ts). The larger Supertonic
 * voices are not used on an iPhone or iPad, where they ran out of memory (fitsThisDevice there).
 */
function voiceOf(voices, code) {
  const id = voices.languages[code];
  if (!id) return 'browser';
  return voices.voices[id].engine === 'supertonic' ? 'hilight-not-ios' : 'hilight';
}

/** The page says every language has a free starter book and an offline dictionary; stop the build if one does not. */
function assertEveryLanguageHas(code, file) {
  if (!file(`public/starters/${code}.epub`)) throw new Error(`No starter book for ${code}: the Languages page promises one`);
  if (!file(`public/dictionaries/${code}/`)) throw new Error(`No offline dictionary for ${code}: the Languages page promises one`);
}
