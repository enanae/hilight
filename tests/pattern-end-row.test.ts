import { describe, expect, it } from 'vitest';
import { withPattern } from '../src/app/components/word-panel/use-word-parts';

describe('the row of endings of a Japanese verb whose end is a grammar pattern', () => {
  it('names the pattern in place of the endings it is written with (変えなければ: must, not 〜ない + 〜ば)', () => {
    const must = { shown: '〜なければならない', definition: 'must, have to', end: 'なければ' };
    expect(withPattern([{ text: '〜ない', meaning: 'not' }, { text: '〜ば', meaning: 'if' }], must)).toEqual([{ text: '〜なければならない', meaning: 'must, have to' }]);
    // An ending before the pattern's stays: 変えられなければ is still done to someone.
    expect(withPattern([{ text: '〜られる', meaning: 'is done (to)' }, { text: '〜ない', meaning: 'not' }, { text: '〜ば', meaning: 'if' }], must).map((part) => part.text)).toEqual(['〜なければならない', '〜られる']);
  });

  it('keeps a longer ending that only starts like the end (〜ている before the て of 〜てもいい)', () => {
    const may = { shown: '〜てもいい', definition: 'may', end: 'て' };
    expect(withPattern([{ text: '〜ている', meaning: 'is doing' }, { text: '〜て', meaning: 'and (then)' }], may).map((part) => part.text)).toEqual(['〜てもいい', '〜ている']);
  });
});
