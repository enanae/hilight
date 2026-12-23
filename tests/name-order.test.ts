// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { nameOrder } from '../src/vocab/name-order';

describe('nameOrder', () => {
  const words = ['zoo', 'år', 'arm', 'Bok', 'bok', 'ål', 'éte', 'ete'];

  it("sorts as the language's collator does", () => {
    for (const language of ['nb', 'es', 'de']) {
      const collator = new Intl.Collator(language);
      expect([...words].sort(nameOrder(words, language))).toEqual([...words].sort(collator.compare));
    }
  });

  it('keeps a tie a tie: words the collator counts as the same compare as 0', () => {
    const order = nameOrder(['ﬁn', 'ﬁn'.normalize('NFKC'), 'fin'], 'en');
    expect(Math.sign(order('fin', 'fin'))).toBe(0);
    expect(Math.sign(order('á', 'á'))).toBe(Math.sign(new Intl.Collator('en').compare('á', 'á')));
  });

  it('compares words it was not given by the collator', () => {
    const order = nameOrder(['bok'], 'nb');
    expect(order('år', 'zoo')).toBeGreaterThan(0);
    expect(order('bok', 'arm')).toBeGreaterThan(0);
  });
});

describe('the order kept from one list to the next', () => {
  it('orders words added since as the collator does, and puts the order together again once they are many', async () => {
    const { keptNameOrder } = await import('../src/vocab/name-order');
    const first = keptNameOrder(['b', 'd', 'f'], 'nb');
    const again = keptNameOrder(['b', 'd', 'f', 'c'], 'nb');
    expect(again).toBe(first);
    expect(['f', 'c', 'b', 'd'].sort(again)).toEqual(['b', 'c', 'd', 'f']);
    const many = Array.from({ length: 60 }, (_, i) => `w${String(i).padStart(2, '0')}`);
    expect(keptNameOrder(many, 'nb')).not.toBe(first);
  });
});
