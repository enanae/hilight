// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { withLastVerbs } from '../src/forms/last-verb';
import type { Paradigm, ParadigmTable } from '../src/forms/paradigms';

function table(paradigms: Paradigm[]): ParadigmTable {
  return { of: (word) => paradigms.filter((p) => p.word === word), lemmasOf: () => [] };
}

const GADA: Paradigm = { word: '가다', kind: 'verb', cells: new Map([['st.past.plain', '갔다'], ['dict', '가다']]) };
const MAWARU: Paradigm = { word: 'まわる', kind: 'verb', cells: new Map([['plain.past', 'まわった']]) };
const BADA: Paradigm = { word: '바다', kind: 'noun', cells: new Map([['topic', '바다는']]) };

describe('a verb the file has no row for, made from its last verb', () => {
  it('takes a Korean compound verb\'s forms from its last verb (돌아가다 like 가다)', () => {
    const [made] = withLastVerbs('ko', table([GADA])).of('돌아가다');
    expect(made?.word).toBe('돌아가다');
    expect(made?.cells.get('st.past.plain')).toBe('돌아갔다');
  });

  it('takes a Japanese compound verb\'s forms from its last verb (飛びまわる like まわる)', () => {
    expect(withLastVerbs('ja', table([MAWARU])).of('飛びまわる')[0]?.cells.get('plain.past')).toBe('飛びまわった');
  });

  it('keeps a word\'s own row, and finds none from a noun or a single letter', () => {
    const korean = withLastVerbs('ko', table([GADA, BADA]));
    expect(korean.of('가다')).toEqual([GADA]);
    expect(korean.of('큰바다')).toEqual([]);
    expect(korean.of('나다')).toEqual([]);
  });

  it('leaves other languages\' tables as they are', () => {
    const spanish = table([]);
    expect(withLastVerbs('es', spanish)).toBe(spanish);
  });
});
