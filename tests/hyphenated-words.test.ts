// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { parseHyphenatedWords, setHyphenatedWords } from '../src/text/hyphenated-words';
import { tokenize } from '../src/text/tokenizer';

const words = (text: string, language: string) => tokenize(text, language).filter((t) => t.isWord);

describe('hyphenated words the dictionary lists', () => {
  afterEach(() => {
    setHyphenatedWords('fr', null);
    setHyphenatedWords('pt', null);
  });

  it('reads the list', () => {
    expect([...parseHyphenatedWords('# c\ngrand-mère\n\narc-en-ciel\n')]).toEqual(['grand-mère', 'arc-en-ciel']);
  });

  it('joins a listed word, with its pieces as parts, and leaves a verb and its pronoun apart', () => {
    setHyphenatedWords('fr', ['grand-mère', 'arc-en-ciel', 'arc-en']);
    const found = words('Ma Grand-mère voit un arc-en-ciel, dit-il.', 'fr');
    expect(found.map((t) => t.text)).toEqual(['Ma', 'Grand-mère', 'voit', 'un', 'arc-en-ciel', 'dit', 'il']);
    expect(found[1]?.parts).toEqual(['grand', 'mère']);
  });

  it('joins in Portuguese too, before its pronouns are read', () => {
    setHyphenatedWords('pt', ['arco-íris']);
    expect(words('Vi um arco-íris e disse-lhe.', 'pt').map((t) => t.text)).toEqual(['Vi', 'um', 'arco-íris', 'e', 'disse', 'lhe']);
  });

  it('cuts at the hyphen as before without a list', () => {
    expect(words('Ma grand-mère', 'fr').map((t) => t.text)).toEqual(['Ma', 'grand', 'mère']);
  });
});
