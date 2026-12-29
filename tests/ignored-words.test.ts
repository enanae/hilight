// An ignored word is ignored in every form of it, in every language (Ane, 28 Dec 2026), with the real tables of word
// forms and the words of the starter books: what the page marks as ignored is what the counts and lists leave out.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync, strFromU8, unzipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import type { FormsManifest } from '../src/forms/download';
import { setFormTable, settleFormTable } from '../src/forms/registry';
import { followedByLevels, joinTables, parseFormTable } from '../src/forms/table';
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { setCorrections } from '../src/text/corrections';
import { wordKeyOf } from '../src/text/word-key';
import { ignoredForms, ignoredIn, ignoreInEveryForm, stopIgnoringForms } from '../src/vocab/ignored-words';
import { notForMe } from '../src/vocab/not-for-me';
import { vocabulary } from '../src/vocab/vocabulary';
import { savedWordCount } from '../src/vocab/word-count';
import { corrections, ignoreWord, isIgnoredHere, stopIgnoring } from '../src/app/corrections';
import { levels } from '../src/app/state';

const bytes = (path: string): Uint8Array => new Uint8Array(readFileSync(resolve(path)));
const MANIFEST = JSON.parse(strFromU8(bytes('public/forms/tables.json'))) as FormsManifest;
const STARTERS = Object.keys(MANIFEST.languages).filter((language) => {
  try {
    return bytes(`public/starters/${language}.epub`).length > 0;
  } catch {
    return false;
  }
});

function usualOf(language: string): ReadonlyMap<string, string> {
  try {
    return parseUsualForms(readFileSync(resolve(`src/forms/usual/${language}.txt`), 'utf8') as string);
  } catch {
    return new Map();
  }
}

function useRealTable(language: string): void {
  const files = MANIFEST.languages[language]!.files.map((file) => parseFormTable(strFromU8(gunzipSync(bytes(`public/forms/${file.path}`)))));
  setFormTable(language, followedByLevels(tableInUse(joinTables(files), language, usualOf(language))));
  settleFormTable(language);
}

function bookWords(language: string): string[] {
  const pages = Object.entries(unzipSync(bytes(`public/starters/${language}.epub`))).filter(([name]) => /x?html?$/u.test(name));
  const text = pages.map(([, page]) => strFromU8(page).replace(/<[^>]+>/gu, ' ')).join(' ');
  return [...new Set((text.match(/[\p{L}\p{M}]+/gu) ?? []).map((word) => wordKeyOf(word, language)))].slice(0, 600);
}

afterEach(() => {
  localStorage.clear();
  corrections.value = {};
  setCorrections('es', null);
});

describe('ignoring a word', () => {
  it.each(STARTERS)('takes all its forms with it on the page, in the counts and in the lists, and no other word (%s)', (language) => {
    useRealTable(language);
    const words = bookWords(language);
    for (const word of words.filter((_, at) => at % 12 === 0)) {
      ignoreInEveryForm(language, [word]);
      const onThePage = ignoredForms(language);
      const ignored = ignoredIn(language);
      const sameWord = (other: string) => vocabulary.levelWord(language, other) === vocabulary.levelWord(language, word);
      expect(words.filter((other) => onThePage.has(other)), `marked on the page after Ignore on “${word}”`).toEqual(words.filter(sameWord));
      expect(words.filter(ignored), `left out after Ignore on “${word}”`).toEqual(words.filter(sameWord));
      stopIgnoringForms(language, [word]);
      expect(notForMe(language).size).toBe(0);
    }
    setFormTable(language, null);
  });

  it('takes “quemar” out of the counts after Ignore on “quemó”, and Stop ignoring on any form gives its level back', async () => {
    useRealTable('es');
    await vocabulary.set('es', [{ word: 'quemar', level: 1 }, { word: 'casa', level: 1 }]);
    ignoreInEveryForm('es', ['quemó']);
    expect(savedWordCount('es', levels.value).total).toBe(1);
    expect(vocabulary.level('es', 'quemar')).toBe(1);
    stopIgnoringForms('es', ['quemaba']);
    expect(savedWordCount('es', levels.value).total).toBe(2);
  });

  it('ignores a name only as it is printed', () => {
    setCorrections('es', { joins: [], splits: [], forms: [], names: ['Rosa'] });
    expect(ignoredIn('es')('Rosa')).toBe(true);
    expect(ignoredIn('es')('rosa')).toBe(false);
  });

  it('counts “Rosa” again after Undo, also when it is ignored both as a name and as a form of “rosa”', () => {
    ignoreWord('es', 'Rosa', 'rosa', true);
    ignoreWord('es', 'rosa', 'rosa', false);
    expect(isIgnoredHere('es', 'Rosa', 'rosa')).toBe(true);
    stopIgnoring('es', 'Rosa', 'rosa');
    expect(isIgnoredHere('es', 'Rosa', 'rosa')).toBe(false);
  });

  it('keeps the name “Rosa” ignored when “rosa” is counted again', () => {
    ignoreWord('es', 'Rosa', 'rosa', true);
    ignoreWord('es', 'rosa', 'rosa', false);
    stopIgnoring('es', 'rosa', 'rosa');
    expect(isIgnoredHere('es', 'Rosa', 'rosa')).toBe(true);
    expect(isIgnoredHere('es', 'rosa', 'rosa')).toBe(false);
  });
});
