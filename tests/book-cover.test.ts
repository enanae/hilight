import { describe, expect, it } from 'vitest';
import { titleScale } from '../src/app/components/BookCover';

describe('the title on a cover', () => {
  it('is a little smaller when its longest word is just too wide', () => {
    expect(titleScale('Opiskelijan hetkiä')).toBeCloseTo(10 / 11);
  });

  it('keeps its full size when every word fits, or when the longest has to be hyphenated anyway', () => {
    expect(titleScale('Cuentos de Global Storybooks')).toBe(1);
    expect(titleScale('Lentokonesuihkuturbiinimoottori')).toBe(1);
  });

  it('keeps its full size in a script written without spaces', () => {
    expect(titleScale('アフリカのおはなしのほん')).toBe(1);
  });
});
