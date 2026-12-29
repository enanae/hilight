// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { compoundEntry, withCompoundEntry } from '../src/dictionary/compound-entry';
import type { DictionaryEntry } from '../src/types';

const entry = (word: string, text: string, partOfSpeech = 'Noun'): DictionaryEntry => ({ word, phonetic: '', definitions: [{ partOfSpeech, text }] });

describe('a compound defined by its parts', () => {
  it("joins the parts' first glosses, with the head's word class", () => {
    expect(compoundEntry('landsvei', [entry('land', 'country; land'), entry('vei', 'road, way')])).toEqual({
      word: 'landsvei',
      phonetic: '',
      definitions: [{ partOfSpeech: 'Noun', text: 'country + road' }],
    });
  });

  it("leaves out the explanations in brackets, and keeps a bracket that is part of the meaning", () => {
    const read = (first: string, last: string) => compoundEntry('x', [entry('a', first), entry('b', last)])?.definitions[0]?.text;
    expect(read('banana (fruit or tree)', 'leaf (part of a plant), sheet')).toBe('banana + leaf');
    expect(read('water', 'to fly (here)')).toBe('water + to fly (here)');
  });

  it('is none when a part has no meaning', () => {
    expect(compoundEntry('x', [entry('a', 'one'), { word: 'b', phonetic: '', definitions: [] }])).toBeNull();
  });

  it('turns a result found only as parts into an entry, and leaves the rest as they were', () => {
    const parts = { ok: false as const, reason: 'not-found' as const, parts: [entry('land', 'country'), entry('vei', 'road')] };
    expect(withCompoundEntry('landsveien', parts)).toMatchObject({ ok: true, entry: { word: 'landsveien', definitions: [{ text: 'country + road' }] } });
    const offline = { ok: false as const, reason: 'offline' as const };
    expect(withCompoundEntry('landsveien', offline)).toBe(offline);
  });
});
