/**
 * A phrase's definition in Practice leaves out the worked examples that show the words to be produced (break test,
 * 18 Dec 2026: "poder + infinitive" asked "can, be able to (puedo nadar: I can swim)" with "puedo" blanked).
 */
import { describe, expect, it, vi } from 'vitest';
import { parsePatterns, patternWords } from '../src/phrases/grammar-patterns';
import { threeChoices } from '../src/practice/choices';
import { practiceDefinition, practiceGloss } from '../src/practice/phrase-definition';
import { withoutExamples } from '../src/practice/without-examples';

const { readFileSync, readdirSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string; readdirSync(path: string): string[] }>('node:fs');

const asPrinted = { formOf: (word: string) => word };
const spanishForms: Record<string, string> = { puedo: 'poder', tengo: 'tener', me: 'me', gusta: 'gustar' };
const spanish = { formOf: (word: string) => spanishForms[word] ?? word };

/** A definition that is all example: nothing to keep, so it is shown whole. */
const allExample = (text: string) => !/\p{L}/u.test(text.replace(/\([^()]*\)/gu, '').replace(/:.*$/u, ''));

describe("a phrase's definition in Practice", () => {
  it('leaves out an example that shows a form of the pattern’s own word', () => {
    expect(withoutExamples('can, be able to (puedo nadar: I can swim)', { language: 'es', words: ['poder', '…'], ...spanish })).toBe('can, be able to');
  });

  it('leaves out an example after a colon, written in the language’s own script', () => {
    expect(withoutExamples('although it is …: 奴隷の身でありながら though she was a slave', { language: 'ja', words: ['〜でありながら'], ...asPrinted })).toBe('although it is …');
    expect(withoutExamples('song; tune (measure words: 首, 支)', { language: 'zh', words: ['歌'], ...asPrinted })).toBe('song; tune');
    expect(withoutExamples('【釘】 a nail', { language: 'ja', words: ['くぎ'], ...asPrinted })).toBe('a nail');
    expect(withoutExamples('取る: to pick up', { language: 'ja', words: ['採る'], ...asPrinted })).toBe('to pick up');
    expect(withoutExamples('(not) … at all, not a single …: 一個人也不認識 doesn’t know a single person', { language: 'zh', words: ['一', '…', '也'], ...asPrinted })).toBe('(not) … at all, not a single …');
  });

  it('keeps a description before the colon of a bracket that ends in an example', () => {
    expect(withoutExamples('(says how, or how well, something is done: 跑得很快 runs fast)', { language: 'zh', words: ['…', '得', '…'], ...asPrinted })).toBe('(says how, or how well, something is done)');
  });

  it('keeps brackets and colons that only describe', () => {
    expect(withoutExamples('(explains or stresses: it is that …, you see)', { language: 'ja', words: ['〜のだ'], ...asPrinted })).toBe('(explains or stresses: it is that …, you see)');
    expect(withoutExamples('too …, so … (!)', { language: 'zh', words: ['太', '…', '了'], ...asPrinted })).toBe('too …, so … (!)');
    expect(withoutExamples('to miss (someone)', { language: 'es', words: ['echar', 'de', 'menos'], ...asPrinted })).toBe('to miss (someone)');
  });

  it('keeps a definition that is nothing but an example', () => {
    expect(withoutExamples('(了 and 啊 together)', { language: 'zh', words: ['…', '啦'], ...asPrinted })).toBe('(了 and 啊 together)');
  });

  it('shows no example of any pattern of any language in Practice', () => {
    const dir = 'src/phrases/patterns';
    const leaks: string[] = [];
    let examples = 0;
    for (const file of readdirSync(dir)) {
      const language = file.replace(/^patterns-|\.txt$|-phrases/gu, '');
      for (const pattern of parsePatterns(readFileSync(`${dir}/${file}`, 'utf8'))) {
        if (!/[:(]/u.test(pattern.definition)) continue;
        const shown = withoutExamples(pattern.definition, { language, words: patternWords(pattern), ...asPrinted });
        if (shown !== pattern.definition) examples++;
        // What is left may not hold an example: a bracket with a colon and an example after it.
        const nonLatin = /[^\P{L}\p{Script=Latin}]/u;
        const latin = !nonLatin.test(pattern.shown);
        const exampleLeft = [...shown.matchAll(/\(([^()]*):([^()]*)\)/gu)].some(([, , after]) => latin || nonLatin.test(after!));
        const tailLeft = !latin && /:[^()]*$/u.test(shown.replace(/\([^()]*\)/gu, '')) && nonLatin.test(shown.slice(shown.lastIndexOf(':')));
        if (!allExample(pattern.definition) && (exampleLeft || tailLeft)) leaks.push(`${file} ${pattern.shown}: ${shown}`);
      }
    }
    expect(examples).toBeGreaterThan(600);
    expect(leaks).toEqual([]);
  });
});

describe("a grammar pattern's Recognise choices", () => {
  it('never puts the one meaning with a place for other words beside two plain ones', () => {
    // 趁……的時候 "while …" beside two idioms would give itself away by its "…".
    expect(threeChoices('while …, taking the chance when …', ['to miss someone', 'suddenly'], 'zh:趁')).toBeNull();
    const choices = threeChoices('while …, taking the chance when …', ['to miss someone', 'if … then …', 'suddenly', 'the more … the more …'], 'zh:趁');
    expect(choices?.filter((choice) => choice.includes('…'))).toHaveLength(3);
  });

  it('shows a pattern by its first meaning, without the example or the other forms it names', () => {
    const row = { language: 'es', words: ['haber', '…'], definition: { text: 'has done, have done; with había, had done (he comido: I have eaten)', from: 'dictionary' as const }, translation: null };
    expect(practiceGloss(row, (word) => word)).toBe('has done, have done');
    expect(practiceDefinition(row, (word) => word)).toBe('has done, have done; with había, had done');
  });
});
