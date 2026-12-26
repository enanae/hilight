/** The question about hanja comes at the first three words that have them, until it is answered. */
import { beforeEach, describe, expect, it } from 'vitest';
import { asksForHanja, noteAskedForHanja } from '../src/app/hanja-question';
import { showsHanja } from '../src/app/state';

describe('the hanja question', () => {
  beforeEach(() => {
    localStorage.removeItem('hilight-hanja-asked');
    showsHanja.value = null;
  });

  it('comes at three different words, and again at those words', () => {
    for (const word of ['동생', '학교', '시간']) {
      expect(asksForHanja(word)).toBe(true);
      noteAskedForHanja(word);
    }
    expect(asksForHanja('학교')).toBe(true);
    expect(asksForHanja('친구')).toBe(false);
  });

  it('never comes after an answer, whichever it was', () => {
    showsHanja.value = false;
    expect(asksForHanja('동생')).toBe(false);
    showsHanja.value = true;
    expect(asksForHanja('동생')).toBe(false);
  });
});
