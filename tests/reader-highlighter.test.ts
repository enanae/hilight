import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { highlightWords, paintLevels, unwrapWords, wordSpans } from '../src/reader/highlighter';
import { setCorrections } from '../src/text/corrections';
import { setAnalyser, type Analyser, type Token } from '../src/text/tokenizer';
import type { Level } from '../src/types';

const levels: Record<string, Level> = { cat: 2, dog: 1 };
const levelOf = (word: string): Level => levels[word] ?? 0;

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement('div');
});

describe('highlightWords', () => {
  it('wraps each word with its normalised form and level', () => {
    root.innerHTML = '<p>The Cat, the dog.</p>';
    highlightWords(root, 'en', levelOf);
    const spans = wordSpans(root);
    expect(spans.map((s) => [s.textContent, s.dataset.word, s.dataset.level])).toEqual([
      ['The', 'the', '0'],
      ['Cat', 'cat', '2'],
      ['the', 'the', '0'],
      ['dog', 'dog', '1'],
    ]);
    expect(root.textContent).toBe('The Cat, the dog.');
  });

  it('finds a word that the markup cuts in pieces', () => {
    root.innerHTML = '<p><b>O</b>nce upon</p>';
    highlightWords(root, 'en', levelOf);
    expect(wordSpans(root).map((s) => s.dataset.word)).toEqual(['once', 'upon']);
    const pieces = [...root.querySelectorAll<HTMLElement>('.hl-word')];
    expect(pieces.map((s) => [s.textContent, s.dataset.word, 'cont' in s.dataset])).toEqual([
      ['O', 'once', false],
      ['nce', 'once', true],
      ['upon', 'upon', false],
    ]);
    paintLevels(root, [{ word: 'once', level: 2 }]);
    expect(pieces.map((s) => s.dataset.level)).toEqual(['2', '2', '0']);
    unwrapWords(root);
    expect(root.innerHTML).toBe('<p><b>O</b>nce upon</p>');
  });

  it('does not join words across a line break or a block boundary', () => {
    root.innerHTML = '<p>One<br>two</p><p>three</p>';
    highlightWords(root, 'en', levelOf);
    expect(wordSpans(root).map((s) => s.dataset.word)).toEqual(['one', 'two', 'three']);
  });

  it('keeps a footnote mark apart from the word before it', () => {
    root.innerHTML = '<p>a primer<sup>ref</sup> here</p>';
    highlightWords(root, 'en', levelOf);
    expect(wordSpans(root).map((s) => s.dataset.word)).toEqual(['a', 'primer', 'ref', 'here']);
  });

  it('leaves furigana alone and keeps the word under it whole', () => {
    root.innerHTML = '<p><ruby>学<rt>がっ</rt></ruby><ruby>校<rt>こう</rt></ruby></p>';
    highlightWords(root, 'ja', levelOf);
    expect(wordSpans(root).map((s) => s.dataset.word)).toEqual(['学校']);
    expect(root.querySelectorAll('rt .hl-word')).toHaveLength(0);
    expect(root.querySelectorAll('.hl-word')).toHaveLength(2);
  });

  it('skips script and style text', () => {
    root.innerHTML = '<style>p { color: red }</style><script>var x</script><p>word</p>';
    highlightWords(root, 'en', levelOf);
    expect(wordSpans(root).map((s) => s.textContent)).toEqual(['word']);
  });

  it('leaves code and formulas unwrapped and keeps the words around them apart', () => {
    const html =
      '<p>use the <code>map</code>function</p><pre><code>(def x true)\n"four"</code></pre>' +
      '<p>where <math><mi>x</mi></math> holds</p>';
    root.innerHTML = html;
    highlightWords(root, 'en', levelOf);
    expect(wordSpans(root).map((s) => s.textContent)).toEqual(['use', 'the', 'function', 'where', 'holds']);
    expect(root.querySelectorAll('pre .hl-word, code .hl-word, math .hl-word')).toHaveLength(0);
    unwrapWords(root);
    expect(root.innerHTML).toBe(html);
  });

  it('does not wrap words twice', () => {
    root.innerHTML = '<p>one <em>two</em> three</p>';
    highlightWords(root, 'en', levelOf);
    const once = root.innerHTML;
    highlightWords(root, 'en', levelOf);
    expect(root.innerHTML).toBe(once);
    expect(wordSpans(root)).toHaveLength(3);
  });

  it('works inside a shadow root', () => {
    const host = document.createElement('div');
    const content = document.createElement('div');
    host.attachShadow({ mode: 'open' }).append(content);
    content.innerHTML = '<p>hello world</p>';
    highlightWords(content, 'en', levelOf);
    expect(wordSpans(content)).toHaveLength(2);
  });
});

describe('highlightWords with names', () => {
  afterEach(() => setCorrections('en', null));

  it('writes data-name on every piece of a name and keeps its level', () => {
    setCorrections('en', { joins: [], splits: [], forms: [], names: ['albus', 'cat'] });
    root.innerHTML = '<p><b>A</b>lbus and the Cat</p>';
    highlightWords(root, 'en', levelOf);
    const pieces = [...root.querySelectorAll<HTMLElement>('.hl-word')];
    expect(pieces.map((s) => [s.textContent, 'name' in s.dataset, s.dataset.level])).toEqual([
      ['A', true, '0'],
      ['lbus', true, '0'],
      ['and', false, '0'],
      ['the', false, '0'],
      ['Cat', true, '2'],
    ]);
  });
});

describe('unwrapWords', () => {
  it('restores the original HTML', () => {
    const html = '<h1>Title</h1><p>Some <b>bold</b> text, and more.</p>';
    root.innerHTML = html;
    highlightWords(root, 'en', levelOf);
    unwrapWords(root);
    expect(root.innerHTML).toBe(html);
    expect(root.querySelector('p')?.childNodes).toHaveLength(3);
  });
});

describe('paintLevels', () => {
  it('sets the level on every span of the given words only', () => {
    root.innerHTML = '<p>dog cat dog bird</p>';
    highlightWords(root, 'en', levelOf);
    paintLevels(root, [{ word: 'dog', level: 2 }]);
    expect(wordSpans(root).map((s) => s.dataset.level)).toEqual(['2', '2', '2', '0']);
  });
});

describe('highlightWords with an analyser', () => {
  // Knows two words: 開けた (dictionary form 開ける) and 目; the rest is one non-word token per character.
  const fake: Analyser = {
    tokenize(text) {
      const tokens: Token[] = [];
      for (let i = 0; i < text.length; ) {
        if (text.startsWith('開けた', i)) {
          tokens.push({ text: '開けた', isWord: true, lemma: '開ける', reading: 'あけた', gloss: 'opened' });
          i += 3;
        } else if (text.startsWith('目', i)) {
          tokens.push({ text: '目', isWord: true, lemma: '目', reading: 'め' });
          i += 1;
        } else {
          tokens.push({ text: text[i]!, isWord: false });
          i += 1;
        }
      }
      return tokens;
    },
  };
  beforeEach(() => setAnalyser('ja', fake));
  afterEach(() => setAnalyser('ja', null));

  it('keys spans by the dictionary form and carries the reading and gloss', () => {
    root.innerHTML = '<p>目を開けた。</p>';
    highlightWords(root, 'ja', (word) => (word === '開ける' ? 2 : 0));
    expect(wordSpans(root).map((s) => [s.textContent, s.dataset.word, s.dataset.reading, s.dataset.gloss, s.dataset.level])).toEqual([
      ['目', '目', 'め', undefined, '0'],
      ['開けた', '開ける', 'あけた', 'opened', '2'],
    ]);
  });

  it('gives every piece of a word cut by markup the same key, and the reading to the first', () => {
    const html = '<p>目を<ruby>開<rt>あ</rt></ruby>けた</p>';
    root.innerHTML = html;
    highlightWords(root, 'ja', levelOf);
    const pieces = [...root.querySelectorAll<HTMLElement>('.hl-word')];
    expect(pieces.map((s) => [s.textContent, s.dataset.word, s.dataset.reading, 'cont' in s.dataset])).toEqual([
      ['目', '目', 'め', false],
      ['開', '開ける', 'あけた', false],
      ['けた', '開ける', undefined, true],
    ]);
    unwrapWords(root);
    expect(root.innerHTML).toBe(html);
  });

  it('writes data-grammar on every piece of a grammar word and keeps its level', () => {
    const particle: Analyser = {
      tokenize: (text) => [
        { text: '目', isWord: true, lemma: '目' },
        { text: text.slice(1), isWord: true, lemma: 'を', isGrammar: true },
      ],
    };
    setAnalyser('ja', particle);
    root.innerHTML = '<p>目<b>を</b></p>';
    highlightWords(root, 'ja', (word) => (word === 'を' ? 2 : 0));
    expect(wordSpans(root).map((s) => [s.textContent, 'grammar' in s.dataset, s.dataset.level])).toEqual([
      ['目', false, '0'],
      ['を', true, '2'],
    ]);
  });

  it('writes the lookup form on the first piece and keeps the key', () => {
    const chinese: Analyser = {
      tokenize: (text) => [
        { text: '电', isWord: true, lemma: '电话', reading: 'diànhuà', lookup: '電話' },
        { text: text.slice(1), isWord: true, lemma: '电话' },
      ],
    };
    setAnalyser('zh', chinese);
    root.innerHTML = '<p><b>电</b>话</p>';
    highlightWords(root, 'zh', levelOf);
    expect(wordSpans(root).map((s) => [s.textContent, s.dataset.word, s.dataset.lookup])).toEqual([
      ['电', '电话', '電話'],
      ['话', '电话', undefined],
    ]);
    setAnalyser('zh', null);
  });

  it('leaves other languages to the browser splitter', () => {
    root.innerHTML = '<p>Opened eyes</p>';
    highlightWords(root, 'en', levelOf);
    expect(wordSpans(root).map((s) => [s.dataset.word, 'reading' in s.dataset])).toEqual([
      ['opened', false],
      ['eyes', false],
    ]);
  });
});
