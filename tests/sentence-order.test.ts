import { describe, expect, it } from 'vitest';
import { CARDS_REMEMBERED, sameSentence, withAnotherSentenceNext } from '../src/practice/sentence-order';

/** Items named by their sentence: a1 and a2 show sentence "a". */
const byLetter = (item: string) => `The sentence ${item[0]}.`;

/** The order a round of `items` is asked in, every answer right. */
function asked(items: string[], sentenceOf: (item: string) => string | null = byLetter): string[] {
  const order = [items[0]!];
  let queue = items.slice(1);
  while (queue.length > 0) {
    const left = order.slice(-CARDS_REMEMBERED).reverse().map((item) => ({ item, sentence: sentenceOf(item) }));
    queue = withAnotherSentenceNext(queue, left, sentenceOf);
    order.push(queue.shift()!);
  }
  return order;
}

describe('the card after another', () => {
  it('keeps the order where no two near each other share a sentence', () => {
    expect(asked(['a1', 'b1', 'c1', 'd1', 'e1', 'a2'])).toEqual(['a1', 'b1', 'c1', 'd1', 'e1', 'a2']);
  });

  it('puts several cards between two that share a sentence, when the round has them', () => {
    expect(asked(['a1', 'b1', 'a2', 'c1', 'd1', 'e1'])).toEqual(['a1', 'b1', 'c1', 'd1', 'e1', 'a2']);
    expect(asked(['a1', 'b1', 'a2', 'c1'])).toEqual(['a1', 'b1', 'c1', 'a2']);
  });

  it('lets a missed card come back with its own sentence', () => {
    const left = [{ item: 'b1', sentence: byLetter('b1') }, { item: 'a1', sentence: byLetter('a1') }];
    expect(withAnotherSentenceNext(['a1', 'c1'], left, byLetter)).toEqual(['a1', 'c1']);
  });

  it('is the next one with another sentence', () => {
    expect(asked(['a1', 'a2', 'b1', 'c1'])).toEqual(['a1', 'b1', 'c1', 'a2']);
  });

  it('does not leave the cards of one sentence over for the end', () => {
    // Three of the four cards left after b1 show sentence a: one of them comes at once.
    expect(asked(['b1', 'c1', 'a1', 'a2', 'a3'])).toEqual(['b1', 'a1', 'c1', 'a2', 'a3']);
    expect(asked(['b1', 'c1', 'd1', 'a1', 'a2', 'a3'])).toEqual(['b1', 'a1', 'c1', 'a2', 'd1', 'a3']);
  });

  it('keeps the order with nothing else to ask, and where sentences are not known', () => {
    expect(asked(['a1', 'a2', 'a3'])).toEqual(['a1', 'a2', 'a3']);
    expect(asked(['a1', 'a2', 'a3'], () => null)).toEqual(['a1', 'a2', 'a3']);
  });
});

describe('the same sentence', () => {
  it('is also two pieces of one long sentence, and a piece and the whole', () => {
    const whole = 'Al amanecer el viejo pescador recogió su red mientras las gaviotas gritaban sobre el puerto.';
    expect(sameSentence('Al amanecer el viejo pescador recogió su red…', '…el viejo pescador recogió su red mientras las gaviotas gritaban…')).toBe(true);
    expect(sameSentence('…pescador recogió su red…', whole)).toBe(true);
    expect(sameSentence('El perro come.', 'El gato come.')).toBe(false);
    expect(sameSentence(null, null)).toBe(false);
  });
});
