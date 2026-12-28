// What HiLight has for each reading language, read from the files the app itself loads, so that the Languages page
// changes as soon as a language gains a feature: run `node tools/site-pages/build.mjs` after adding a grammar table,
// a word family file, a voice or a translation model.
//
// Only what no file can say is written here by hand: which languages do not conjugate verbs, and the
// few notes on a feature that a language has only in part. Check them against the app before changing them.
import { existsSync, readFileSync } from 'node:fs';

/**
 * Languages whose verbs are not conjugated, so a conjugation table has nothing to show. Words there still change in
 * smaller ways (doubled words such as 看看, tones of 一 and 不), so the page says only that verbs are not conjugated
 * (interview round 18 Dec 2026, /mnt/project-files/languages-page/interviews.md).
 */
const VERBS_NOT_CONJUGATED = new Set(['zh', 'th', 'vi', 'id']);

/**
 * A feature a language has only in part, with what the reader should expect. Arabic's tables (PR 1107, 17 Dec 2026)
 * cover about 56% of the words in a book.
 */
const PARTLY = {
  tables: { ar: 'For about half the words' },
};

/**
 * Each language's support, `{ code, beta, phraseHelp }` in, one record out per language:
 * definitions and phrases are 'yes' or 'beta'; translation 'yes' or 'not-english', with translationMb its download; tables 'yes', 'unneeded' or 'no';
 * families 'yes' or 'no'; voice 'hilight', 'hilight-not-ios' or 'browser'; `notes` holds the partly-there notes by feature.
 */
export function languageSupport(root, languages) {
  const file = (path) => existsSync(new URL(path, root));
  const voices = JSON.parse(readFileSync(new URL('src/voice/voices.json', root), 'utf8'));
  const translationPairs = JSON.parse(readFileSync(new URL('src/translate/models.json', root), 'utf8')).pairs;

  return languages.map(({ code, beta, phraseHelp }) => {
    assertEveryLanguageHas(code, file);
    return {
      code,
      definitions: beta ? 'beta' : 'yes',
      phrases: phraseHelp ? 'yes' : file(`src/phrases/patterns/patterns-${code}.txt`) ? 'beta' : 'no',
      translation: translationPairs[`${code}en`] ? 'yes' : 'not-english',
      translationMb: downloadMb(translationPairs[`${code}en`]),
      tables: file(`public/forms/paradigms.${code}.txt.gz`) ? 'yes' : VERBS_NOT_CONJUGATED.has(code) ? 'unneeded' : 'no',
      families: file(`public/families/${code}.json.gz`) ? 'yes' : 'no',
      voice: voiceOf(voices, code),
      notes: Object.fromEntries(Object.entries(PARTLY).flatMap(([feature, byCode]) => (byCode[code] ? [[feature, byCode[code]]] : []))),
    };
  });
}

/**
 * The download for a language's Bergamot translation model into English (src/translate/models.json, the models
 * Firefox uses), in whole MB, or null when there is none.
 */
function downloadMb(pair) {
  if (!pair) return null;
  return Math.round(pair.files.reduce((sum, file) => sum + file.size, 0) / 1e6);
}

/**
 * HiLight's own voice for a language, from the table the app reads (src/voice/voice-table.ts). The larger Supertonic
 * voices are not used on an iPhone or iPad, where they ran out of memory (fitsThisDevice there); some languages have a
 * Piper voice there instead.
 */
function voiceOf(voices, code) {
  const id = voices.languages[code];
  if (!id) return 'browser';
  if (voices.voices[id].engine !== 'supertonic') return 'hilight';
  return voices.onIPhone[code] ? 'hilight-smaller-on-ios' : 'hilight-not-ios';
}

/** The page says every language has a free starter book and an offline dictionary; stop the build if one does not. */
function assertEveryLanguageHas(code, file) {
  if (!file(`public/starters/${code}.epub`)) throw new Error(`No starter book for ${code}: the Languages page promises one`);
  if (!file(`public/dictionaries/${code}/`)) throw new Error(`No offline dictionary for ${code}: the Languages page promises one`);
}
