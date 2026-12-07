import { describe, expect, it } from 'vitest';
import { ReadPast, wordsToMark } from '../src/app/read-past';
import { isVocabularySpan } from '../src/reader/highlighter';
import { vocabulary } from '../src/vocab/vocabulary';

function span(word: string, data: Record<string, string> = {}): HTMLElement {
  const el = document.createElement('span');
  el.className = 'hl-word';
  el.dataset.word = word;
  for (const [k, v] of Object.entries(data)) el.dataset[k] = v;
  document.body.append(el);
  return el;
}

describe('words read past', () => {
  it('returns the words seen on screen once they lie before it, each once', () => {
    const t = new ReadPast();
    const w = [0, 1, 2, 3, 4, 5].map((i) => span(`w${i}`));
    expect(t.move(0, [{ span: w[0]!, at: 0 }, { span: w[1]!, at: 1 }, { span: w[2]!, at: 2 }])).toEqual([]);
    expect(t.move(0, [{ span: w[2]!, at: 2 }, { span: w[3]!, at: 3 }])).toEqual([w[0], w[1]]);
    // Back up: nothing new is passed; down again past the same words gives only those seen and not yet given.
    expect(t.move(0, [{ span: w[1]!, at: 1 }, { span: w[2]!, at: 2 }])).toEqual([]);
    expect(t.move(0, [{ span: w[4]!, at: 4 }, { span: w[5]!, at: 5 }])).toEqual([w[2], w[3], w[1]]);
  });

  it('never counts words jumped over, nor carries words into another chapter', () => {
    const t = new ReadPast();
    const a = span('a');
    const b = span('b');
    t.move(0, [{ span: a, at: 0 }]);
    expect(t.move(1, [{ span: b, at: 50 }])).toEqual([]);
    expect(t.move(1, [{ span: span('c'), at: 900 }])).toEqual([b]);
  });

  it('marks only words with no level that are not names, skipped text or opened words', async () => {
    await vocabulary.set('es', [{ word: 'perro', level: 1 }]);
    const plain = span('casa');
    const learning = span('perro', { level: '1' });
    const name = span('Marta', { name: '' });
    const looked = span('río');
    const again = span('casa');
    expect(wordsToMark('es', [plain, learning, name, looked, again], (w) => w === 'río', isVocabularySpan)).toEqual(['casa']);
  });

  it('goes by the saved level, not the level the page was painted with', () => {
    // Painted Unknown before the saved words were read, saved as Learning: stays.
    const painted = span('perro', { level: '0' });
    expect(wordsToMark('es', [painted], () => false, isVocabularySpan)).toEqual([]);
  });
});
