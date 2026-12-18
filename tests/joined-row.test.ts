import { describe, expect, it } from 'vitest';
import { joinedRow, joinedSplit } from '../src/app/components/word-panel/joined-row';

const text = (parts: ReturnType<typeof joinedRow>) => (parts?.kind === 'parts' ? parts.parts.map((p) => `${p.text}${p.meaning ? ` ${p.meaning}` : ''}`) : null);

describe('the row of what is written onto a word (Ane, 18 Dec 2026)', () => {
  it('puts what the word\'s own form adds in the word\'s place', () => {
    const split = joinedSplit('fi', 'talossanikin', 'talossanikin', 'talo')!;
    expect(split.core).toBe('talossa');
    expect(text(joinedRow(split, { kind: 'parts', parts: [{ text: '', meaning: 'in (inessive)' }] }))).toEqual(['talossa in (inessive)', '-ni my', '-kin too, also']);
    expect(text(joinedRow(split, null))).toEqual(['talossa', '-ni my', '-kin too, also']);
  });

  it('leaves the Turkish row as its endings say it', () => {
    const split = joinedSplit('tr', 'evlerden', 'evlerden', 'ev')!;
    expect(text(joinedRow(split, { kind: 'parts', parts: [{ text: '', meaning: 'off, from (ablative plural)' }] }))).toEqual(['ev', '-ler more than one', '-den from']);
  });

  it('names Arabic pieces around the word', () => {
    const split = joinedSplit('ar', 'وَجَدَّتِي', 'جدة', 'جدة')!;
    expect(text(joinedRow(split, null))).toEqual(['وَـ and', 'جَدَّة', 'ـي my']);
  });

  it('has nothing for a language without joined words', () => {
    expect(joinedSplit('de', 'Hauses', 'Haus', 'Haus')).toBeNull();
  });
});
