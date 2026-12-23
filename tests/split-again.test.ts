import { describe, expect, it } from 'vitest';
import { runsHolding } from '../src/reader/split-again';
import { textRuns } from '../src/text/blocks';

const runsOf = (html: string) => {
  const root = document.createElement('div');
  root.innerHTML = html;
  return textRuns(root);
};

describe('runsHolding: the blocks split into words again', () => {
  const runs = runsOf('<p>Ginny  Ahora vino.</p><p>他们一起走到了河边。</p><p>Nada más.</p>');
  const held = (texts: string[]) => runsHolding(runs, texts).map((run) => run.text);

  it('finds a whole block by its text, and a correction inside a block', () => {
    expect(held(['他们一起走到了河边。'])).toEqual(['他们一起走到了河边。']);
    expect(held(['ginny ahora'])).toEqual(['Ginny  Ahora vino.']);
    expect(held(['Ginny Ahora vino.', 'nada'])).toEqual(['Ginny  Ahora vino.', 'Nada más.']);
  });

  it('finds a correction in every block that holds it, one that is nothing else too (a heading)', () => {
    const chapter = runsOf('<h2>Ginny Ahora</h2><p>Llegó Ginny Ahora.</p>');
    expect(runsHolding(chapter, ['Ginny Ahora'])).toEqual(chapter);
  });

  it('finds none for a text that is not there, or is empty', () => {
    expect(held(['otro libro', ' '])).toEqual([]);
  });
});
