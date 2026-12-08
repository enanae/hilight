import { describe, expect, it } from 'vitest';
import { layOutUpTo } from '../src/reader/late-layout';

function content(): HTMLElement {
  const div = document.createElement('div');
  div.innerHTML = '<h1>Uno</h1><p id="a">Primera.</p><div><p id="b">Segunda <b id="in">frase</b>.</p></div><p id="c">Tercera.</p><p id="d">Cuarta.</p>';
  return div;
}

const laid = (root: Element) => [...root.querySelectorAll('p[data-hl-laid]')].map((p) => p.id);

describe('layOutUpTo', () => {
  it('lays out the paragraphs before the node and the one that holds it, not those after', () => {
    const root = content();
    layOutUpTo(root, root.querySelector('#in'));
    expect(laid(root)).toEqual(['a', 'b']);
  });

  it('lays out a paragraph that is the node itself', () => {
    const root = content();
    layOutUpTo(root, root.querySelector('#c'));
    expect(laid(root)).toEqual(['a', 'b', 'c']);
  });

  it('lays out every paragraph with no node', () => {
    const root = content();
    layOutUpTo(root, null);
    expect(laid(root)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('keeps what an earlier call laid out', () => {
    const root = content();
    layOutUpTo(root, root.querySelector('#c'));
    layOutUpTo(root, root.querySelector('h1'));
    expect(laid(root)).toEqual(['a', 'b', 'c']);
  });
});

describe('layOutUpTo says whether it laid out anything new', () => {
  it('is true the first time and false when all were laid out already', () => {
    const root = content();
    expect(layOutUpTo(root, root.querySelector('#c'))).toBe(true);
    expect(layOutUpTo(root, root.querySelector('#b'))).toBe(false);
  });
});
