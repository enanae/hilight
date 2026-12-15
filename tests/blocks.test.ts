import { describe, expect, it } from 'vitest';
import { blockTexts } from '../src/text/blocks';

function body(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

describe('blockTexts', () => {
  it('leaves out code listings, inline code and formulas', () => {
    const root = body(
      '<p>Call it like this:</p><pre><code>(map inc [1 2])</code></pre>' +
        '<p>Press <kbd>Ctrl</kbd> and <samp>ok</samp> or <tt>tt</tt>.</p>' +
        '<p>where <math><mi>x</mi></math> is small</p>',
    );
    expect(blockTexts(root)).toEqual(['Call it like this:', 'Press and or .', 'where is small']);
  });

  it('keeps the words on either side of inline code apart', () => {
    expect(blockTexts(body('<p>use the <code>map</code>function</p>'))).toEqual(['use the function']);
  });

  it('keeps a paragraph whole around a listing inside it', () => {
    expect(blockTexts(body('<div>before<pre>x = 1</pre>after</div>'))).toEqual(['before after']);
  });

  it('leaves out listing lines that a publisher marks with a class', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>A vector:</p><table><tr><td class="codeline">[1 "two" 3]</td></tr></table>';
    expect(blockTexts(root)).toEqual(['A vector:']);
  });
});
