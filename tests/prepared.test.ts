import { describe, expect, it } from 'vitest';
import { PreparedAnalyser } from '../src/text/analysers/prepared';
import type { Token } from '../src/text/tokenizer';

/** A stand-in analyser whose pieces are the text's runs of letters, each a word saved in lower case. */
function letterWords(): PreparedAnalyser<string> {
  const tokens = (text: string, pieces: readonly string[]): Token[] => {
    const out: Token[] = [];
    let position = 0;
    for (const piece of pieces) {
      const at = text.indexOf(piece, position);
      if (at > position) out.push({ text: text.slice(position, at), isWord: false });
      out.push({ text: piece, isWord: true, lemma: piece.toLowerCase() });
      position = at + piece.length;
    }
    if (position < text.length) out.push({ text: text.slice(position), isWord: false });
    return out;
  };
  const backend = { analyse: async (texts: string[]) => texts.map((text) => text.match(/\p{L}+/gu) ?? []) };
  return new PreparedAnalyser(backend, () => {}, { name: 'test', tokens, segments: () => [] });
}

describe('PreparedAnalyser', () => {
  it('uses the words of a block split with its white space collapsed for the page text it came from', async () => {
    const analyser = letterWords();
    // The book's block, as blockTexts gives it, and the page's text of the same paragraph.
    await analyser.prepare(['Ein Satz. Noch einer']);
    const page = '\n  Ein Satz.\n　Noch  einer \n';
    const tokens = analyser.tokenize(page);
    expect(tokens.map((t) => t.text).join('')).toBe(page);
    expect(tokens.filter((t) => t.isWord).map((t) => [t.text, t.lemma])).toEqual([
      ['Ein', 'ein'],
      ['Satz', 'satz'],
      ['Noch', 'noch'],
      ['einer', 'einer'],
    ]);
  });

  it('keeps characters outside the basic plane in place', async () => {
    const analyser = letterWords();
    await analyser.prepare(['𠮷野 家']);
    const page = '𠮷野\n家';
    expect(analyser.tokenize(page).map((t) => [t.text, t.isWord])).toEqual([
      ['𠮷野', true],
      ['\n', false],
      ['家', true],
    ]);
  });
});
