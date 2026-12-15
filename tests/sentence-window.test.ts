import { describe, expect, it } from 'vitest';
import { hintOver, WINDOW_WORDS, wholeSentence, windowInText, windowOver } from '../src/app/components/word-panel/sentence-window';

describe('the sentence window', () => {
  const words = Array.from({ length: 20 }, (_, i) => `w${i}`);
  const text = words.join(' ');

  it('cuts a long sentence to about 13 words around the word', () => {
    const shown = windowOver(text, words, 10, 10)!;
    expect(shown.before.startsWith('…')).toBe(true);
    expect(shown.after.endsWith('…')).toBe(true);
    expect(`${shown.before}${shown.word}${shown.after}`.replace(/…/g, '').trim().split(/\s+/)).toHaveLength(WINDOW_WORDS);
  });

  it('runs to the end of the sentence in Japanese and Chinese (story V1)', () => {
    expect(wholeSentence('ja')).toBe(true);
    expect(wholeSentence('zh-TW')).toBe(true);
    expect(wholeSentence('ko')).toBe(false);
    expect(wholeSentence('es')).toBe(false);
    const ja = ['ある', '日', '、', '隣', 'の', '席', 'に', '老人', 'が', '座っ', 'た', '。', '彼', 'は', '古い', '地図', 'を', '広げ', 'て'];
    const sentence = ja.join('');
    const shown = windowOver(sentence, ja, 7, 7, ja.length)!;
    expect(shown.before).toBe('ある日、隣の席に');
    expect(shown.after).toBe('が座った。彼は古い地図を広げて');
  });

  it('finds a Turkish word printed with a capital İ or I under its saved key', () => {
    expect(hintOver('İnek “Möö,” diyor.', ['inek'], 'tr')?.word).toBe('İnek');
    expect(hintOver('Işık yandı.', ['ışık'], 'tr')?.word).toBe('Işık');
  });

  it('marks the right letters of a saved Turkish phrase after a capital İ', () => {
    const shown = windowInText('İnek ve at diyor.', 'at diyor', 'tr')!;
    expect(shown.word).toBe('at diyor');
    expect(shown.before).toBe('İnek ve ');
  });
});
