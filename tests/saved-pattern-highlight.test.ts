// A grammar pattern the word panel names at a word, given a level there, is highlighted at that word (Ane, 25 Dec 2026:
// "why does pressing w to see the full phrase and choosing a level … no longer leave the phrase highlighted?"). Each
// language's starter book is read with its real table of word forms, as the panel and as the page read it:
//   - a pattern saved alone marks the word it was opened from;
//   - with every pattern of the paragraph saved, that word still wears a mark: none hides another.
import { gunzipSync, strFromU8, unzipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import { lookUpForms } from '../src/forms/registry';
import { joinTables, parseFormTable, type FormTable } from '../src/forms/table';
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { chunkBlock, chunkPatterns, unwrapChunks } from '../src/phrases/chunks';
import { createFormStore, type FormStore } from '../src/phrases/forms';
import { formsForPatterns, loadPatterns, patternAt, patternWords, type GrammarPattern, type PatternWord } from '../src/phrases/grammar-patterns';
import { phraseId, type SavedPhrase } from '../src/phrases/store';
import { highlightWords } from '../src/reader/highlighter';
import { holdsStop } from '../src/text/sentence-stops';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
const bytes = (path: string) => new Uint8Array(readFileSync(path));
const MANIFEST = JSON.parse(strFromU8(bytes('public/forms/tables.json'))) as { languages: Record<string, { files: { path: string }[] }> };

const PARAGRAPHS = 120;
/** Headings and one-line pages hold hardly any pattern. */
const FEWEST_WORDS = 6;
/** Languages whose words the page finds without a language pack, with a table of word forms or without one (vi). */
const LANGUAGES = ['ar', 'da', 'de', 'en', 'es', 'fi', 'fr', 'hi', 'id', 'it', 'nb', 'nl', 'pl', 'pt', 'ru', 'sv', 'tr', 'uk', 'vi'];

function usualOf(language: string): ReadonlyMap<string, string> {
  try {
    return parseUsualForms(strFromU8(bytes(`src/forms/usual/${language}.txt`)));
  } catch {
    return new Map();
  }
}

function tableOf(language: string): FormTable | null {
  const files = MANIFEST.languages[language]?.files.map((file) => parseFormTable(strFromU8(gunzipSync(bytes(`public/forms/${file.path}`)))));
  return files ? tableInUse(joinTables(files), language, usualOf(language)) : null;
}

function formsOf(table: FormTable | null): FormStore {
  return createFormStore({
    read: async () => new Map(),
    write: async () => {},
    tables: { answer: (language, word) => (table ? lookUpForms(table, language, word) : null), formsOf: () => [], subscribe: () => () => {}, settled: () => true },
    readings: { read: () => new Map(), add: () => {} },
  });
}

function starterParagraphs(language: string): string[] {
  const pages = Object.entries(unzipSync(bytes(`public/starters/${language}.epub`))).filter(([name]) => /x?html?$/u.test(name));
  const paragraphs = pages.flatMap(([, page]) => [...strFromU8(page).matchAll(/<p[\s>][\s\S]*?<\/p>/gu)].map(([p]) => p.replace(/<[^>]+>/gu, '').replace(/&#?\w+;/gu, ' ').replace(/\s+/gu, ' ').trim()));
  return paragraphs.filter((p) => p.split(' ').length >= FEWEST_WORDS).slice(0, PARAGRAPHS);
}

const saved = (language: string, pattern: GrammarPattern): SavedPhrase => {
  const words = patternWords(pattern);
  return { language, id: phraseId(words), text: pattern.shown, words, translation: null, sentence: null, book: null, level: 1, saved: '' };
};

function paragraphOnPage(text: string, language: string): HTMLElement[] {
  const block = document.createElement('p');
  block.textContent = text;
  highlightWords(block, language, () => 0);
  return [...block.querySelectorAll<HTMLElement>('.hl-word')];
}

/** The words as the panel reads them, a sentence at a time (expression-here.ts), and the pattern it names at each. */
function patternsNamed(spans: readonly HTMLElement[], language: string, forms: FormStore, patterns: readonly GrammarPattern[]): Map<HTMLElement, GrammarPattern> {
  const named = new Map<HTMLElement, GrammarPattern>();
  let sentence: { span: HTMLElement; word: PatternWord }[] = [];
  const nameSentence = () => {
    sentence.forEach(({ span }, index) => {
      const at = patternAt(sentence.map(({ word }) => word), index, patterns);
      if (at && !at.pattern.setPhrase) named.set(span, at.pattern);
    });
    sentence = [];
  };
  spans.forEach((span, i) => {
    const between = i === 0 ? '' : textBetween(spans[i - 1]!, span);
    if (holdsStop(between)) nameSentence();
    const printed = span.textContent ?? '';
    const read = formsForPatterns(span.dataset.word ?? '', printed, language, (word) => forms.formOf(language, word), (word) => forms.candidates(language, word));
    sentence.push({ span, word: { printed, forms: read, before: sentence.length === 0 ? '' : between } });
  });
  nameSentence();
  return named;
}

function textBetween(from: Node, to: Node): string {
  const range = document.createRange();
  range.setStartAfter(from);
  range.setEndBefore(to);
  return range.toString();
}

describe('a grammar pattern saved from a word is highlighted at that word', () => {
  it.each(LANGUAGES)('%s', async (language) => {
    const forms = formsOf(tableOf(language));
    await forms.load(language);
    const patterns = await loadPatterns(language);
    const chunksFor = (chosen: Iterable<GrammarPattern>) =>
      chunkPatterns([...new Set(chosen)].map((p) => saved(language, p)), (word) => forms.formOf(language, word), language, (word) => forms.candidates(language, word))!;
    const highlighted = (span: HTMLElement) => span.closest<HTMLElement>('.hl-chunk');
    const missed: string[] = [];
    let checked = 0;
    for (const text of starterParagraphs(language)) {
      const spans = paragraphOnPage(text, language);
      const named = patternsNamed(spans, language, forms, patterns);
      if (named.size === 0) continue;
      checked += named.size;
      const block = spans[0]!.closest('p')!;
      for (const pattern of new Set(named.values())) {
        chunkBlock(spans, chunksFor([pattern]));
        for (const [span, at] of named) if (at === pattern && !highlighted(span)) missed.push(`${pattern.shown} at “${span.textContent}” in “${text}”`);
        unwrapChunks(block);
      }
      chunkBlock(spans, chunksFor(named.values()));
      for (const [span, at] of named) if (!highlighted(span)) missed.push(`${at.shown}, saved with others, at “${span.textContent}” in “${text}”`);
    }
    expect(checked).toBeGreaterThan(0);
    expect(missed).toEqual([]);
  }, 60_000);
});

describe('a word looked up and found on a page of its own', () => {
  it('keeps the highlight of its pattern: "voinut suunnitella", voida + infinitive (Ane, 25 Dec 2026)', async () => {
    const forms = formsOf(tableOf('fi'));
    await forms.load('fi');
    const pattern = (await loadPatterns('fi')).find((p) => p.shown === 'voida + infinitive')!;
    forms.learn('fi', 'voinut', 'voinut');
    expect(forms.formOf('fi', 'voinut')).toBe('voinut');
    const spans = paragraphOnPage('Jos olisin nuorempi, olisin voinut suunnitella tulevaisuuden.', 'fi');
    chunkBlock(spans, chunkPatterns([saved('fi', pattern)], (word) => forms.formOf('fi', word), 'fi', (word) => forms.candidates('fi', word))!);
    expect(spans.filter((span) => span.closest('.hl-chunk')).map((span) => span.textContent)).toEqual(['voinut']);
  });
});
