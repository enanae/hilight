import { afterEach, describe, expect, it } from 'vitest';
import { textBoxes } from '../src/phrases/outline';

const had = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');

function measureRuns(): void {
  // jsdom lays nothing out: each run of characters gets a box that names it, so the test sees which runs were measured.
  Object.defineProperty(Range.prototype, 'getClientRects', {
    configurable: true,
    value(this: Range) {
      const text = this.toString();
      return [{ left: 0, right: text.length, top: 0, bottom: 10, width: text.length, height: 10, x: 0, y: 0, text }];
    },
  });
}

afterEach(() => {
  if (had) Object.defineProperty(Range.prototype, 'getClientRects', had);
  else delete (Range.prototype as { getClientRects?: unknown }).getClientRects;
});

const measured = (boxes: DOMRect[]) => boxes.map((box) => (box as unknown as { text: string }).text);

describe('textBoxes', () => {
  it('measures one word only, when what follows it holds no text (R23 margit-11)', () => {
    measureRuns();
    const root = document.createElement('div');
    root.innerHTML = '<h2>Att räkna <span id="w">djur</span></h2><!-- a comment --><img alt=""><p>Nivå 1</p><p>En elefant</p>';
    document.body.append(root);
    const word = root.querySelector<HTMLElement>('#w')!;
    expect(measured(textBoxes(word, word))).toEqual(['djur']);
    root.remove();
  });

  it('measures one word only, when an empty element follows it', () => {
    measureRuns();
    const root = document.createElement('div');
    root.innerHTML = '<p><span id="w">djur</span><span class="end"></span></p><p>Nivå 1</p>';
    document.body.append(root);
    const word = root.querySelector<HTMLElement>('#w')!;
    expect(measured(textBoxes(word, word))).toEqual(['djur']);
    root.remove();
  });

  it('measures every word from the first to the last of a phrase', () => {
    measureRuns();
    const root = document.createElement('div');
    root.innerHTML = '<p><span id="a">vivía</span> en <span id="b">una</span> casa</p>';
    document.body.append(root);
    expect(measured(textBoxes(root.querySelector('#a')!, root.querySelector('#b')!))).toEqual(['vivía', 'en', 'una']);
    root.remove();
  });
});
