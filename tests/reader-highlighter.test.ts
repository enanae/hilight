import { beforeEach, describe, expect, it } from 'vitest';
import { highlightWords, paintLevels, unwrapWords, wordSpans } from '../src/reader/highlighter';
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

  it('skips script and style text', () => {
    root.innerHTML = '<style>p { color: red }</style><script>var x</script><p>word</p>';
    highlightWords(root, 'en', levelOf);
    expect(wordSpans(root).map((s) => s.textContent)).toEqual(['word']);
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
