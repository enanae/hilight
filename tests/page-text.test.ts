import { describe, expect, it } from 'vitest';
import { pageTextFrom } from '../src/reader/page-text';

function page(html: string): HTMLElement {
  const content = document.createElement('div');
  content.className = 'book-content';
  content.innerHTML = html;
  return content;
}

describe('the text of the page for Home', () => {
  it('goes on from the first word through the next paragraphs, with a space between them', () => {
    const content = page('<p>Antes. <span id="first">Era</span> una vez</p>\n<p>un rey.</p>');
    expect(pageTextFrom(content.querySelector('#first')!, 100)).toBe('Era una vez un rey.');
  });

  it('leaves out the reading aids over Japanese words', () => {
    const content = page('<p><span id="first"><ruby>漢字<rt>かんじ</rt></ruby></span>です</p>');
    expect(pageTextFrom(content.querySelector('#first')!, 100)).toBe('漢字です');
  });

  it('keeps the words of two lines of verse apart, and a word from its footnote mark', () => {
    const content = page('<p><span id="first">una</span> noche<br>oscura<sup>21</sup> y fría</p>');
    expect(pageTextFrom(content.querySelector('#first')!, 100)).toBe('una noche oscura 21 y fría');
  });

  it('stops at the length asked for', () => {
    const content = page('<p><span id="first">uno</span> dos tres</p>');
    expect(pageTextFrom(content.querySelector('#first')!, 5)).toBe('uno d');
  });
});
