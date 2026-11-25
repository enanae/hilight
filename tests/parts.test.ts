import { describe, expect, it } from 'vitest';
import { highlightWords, wordSpans } from '../src/reader/highlighter';
import { entriesIn, partAt, sectionParts } from '../src/reader/parts';
import type { TocItem } from '../src/types';

function section(html: string) {
  const root = document.createElement('div');
  root.innerHTML = html;
  highlightWords(root, 'en', () => 0);
  const spans = wordSpans(root);
  /** The parts as their labels and words. */
  const parts = (entries: { label: string; fragment: string | null }[]) =>
    sectionParts(root, spans, entries).map((part) => [part.label, spans.slice(part.from, part.to).map((s) => s.textContent).join(' ')]);
  return { root, spans, parts };
}

const TWO = '<p>Chapter one</p><p>alpha beta</p><h2 id="c2">Chapter two</h2><p>gamma <span id="c3">delta</span> epsilon</p>';

describe('the parts of a section', () => {
  it('divides at the elements of the entries that point into it, a top entry first', () => {
    const { parts } = section(TWO);
    expect(parts([{ label: 'One', fragment: null }, { label: 'Two', fragment: 'c2' }])).toEqual([
      ['One', 'Chapter one alpha beta'],
      ['Two', 'Chapter two gamma delta epsilon'],
    ]);
  });

  it('starts a part at an element inside a paragraph, and keeps the words before the first element in the first part', () => {
    const { parts } = section(TWO);
    expect(parts([{ label: 'Two', fragment: 'c2' }, { label: 'Three', fragment: 'c3' }])).toEqual([
      ['Two', 'Chapter one alpha beta Chapter two gamma'],
      ['Three', 'delta epsilon'],
    ]);
  });

  it('orders the parts by where their elements are, not by the order of the entries', () => {
    const { parts } = section(TWO);
    expect(parts([{ label: 'Three', fragment: 'c3' }, { label: 'One', fragment: null }]).map(([label]) => label)).toEqual(['One', 'Three']);
  });

  it('is the whole section, named by its entry, when fewer than two places are marked', () => {
    const { parts, spans } = section(TWO);
    expect(parts([{ label: 'One', fragment: null }])).toEqual([['One', spans.map((s) => s.textContent).join(' ')]]);
    expect(parts([])).toEqual([[null, spans.map((s) => s.textContent).join(' ')]]);
    // A fragment whose element is missing is ignored.
    expect(parts([{ label: 'One', fragment: null }, { label: 'Lost', fragment: 'nowhere' }]).map(([label]) => label)).toEqual(['One']);
  });

  it('makes one part of entries at the same place, named by the last of them', () => {
    const { parts } = section(TWO);
    expect(
      parts([
        { label: 'Part One', fragment: null },
        { label: 'Chapter 1', fragment: null },
        { label: 'Chapter 2', fragment: 'c2' },
      ]).map(([label]) => label),
    ).toEqual(['Chapter 1', 'Chapter 2']);
  });

  it('finds the part that holds a word from its place in document order', () => {
    const { root, spans } = section(TWO);
    const parts = sectionParts(root, spans, [{ label: 'One', fragment: null }, { label: 'Two', fragment: 'c2' }]);
    const index = (text: string) => partAt(parts, spans.findIndex((s) => s.textContent === text));
    expect([index('Chapter'), index('beta'), index('two'), index('epsilon')]).toEqual([0, 0, 1, 1]);
  });
});

describe('the contents entries in a section', () => {
  it('are found at any depth, in reading order', () => {
    const toc: TocItem[] = [
      { label: 'Part One', location: { sectionIndex: 1, fragment: null }, children: [
        { label: 'Chapter 1', location: { sectionIndex: 2, fragment: null }, children: [] },
        { label: 'Chapter 2', location: { sectionIndex: 2, fragment: 'c2' }, children: [] },
      ] },
      { label: 'Notes', location: null, children: [] },
    ];
    expect(entriesIn(toc, 2)).toEqual([
      { label: 'Chapter 1', fragment: null },
      { label: 'Chapter 2', fragment: 'c2' },
    ]);
  });
});
