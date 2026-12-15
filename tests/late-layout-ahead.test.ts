import { describe, expect, it } from 'vitest';
import { layOutSome } from '../src/reader/late-layout';

/** jsdom lays nothing out: every box is empty, as a held-back block's is. */
function content(): HTMLElement {
  const div = document.createElement('div');
  div.innerHTML = '<p id="a" data-hl-laid>Ya.</p><p id="b">Bbbbbbbbbb</p><p id="c">Cccccccccc</p><p id="d">Dddddddddd</p>';
  return div;
}

const laid = (root: Element) => [...root.querySelectorAll('p[data-hl-laid]')].map((p) => p.id);
const scroller = document.createElement('div');

describe('layOutSome', () => {
  it('lays out the next unlaid paragraphs, about the characters asked for, and says more are left', () => {
    const root = content();
    expect(layOutSome(root, scroller, false, 15)).toBe(true);
    expect(laid(root)).toEqual(['a', 'b', 'c']);
  });

  it('says none are left once every paragraph is laid out', () => {
    const root = content();
    expect(layOutSome(root, scroller, false, 1000)).toBe(false);
    expect(laid(root)).toEqual(['a', 'b', 'c', 'd']);
    expect(layOutSome(root, scroller, false, 1000)).toBe(false);
  });

  it('leaves a paragraph above the screen to layOutUpTo, which keeps the text on screen still', () => {
    const root = content();
    const b = root.querySelector('#b')!;
    b.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: -500, width: 300, height: 100 });
    expect(layOutSome(root, scroller, false, 1000)).toBe(false);
    expect(laid(root)).toEqual(['a']);
  });
});
