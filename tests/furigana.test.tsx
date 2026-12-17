import { render } from '@testing-library/preact';
import { describe, expect, it } from 'vitest';
import { WordReading } from '../src/app/components/WordReading';
import { furigana, hasKanji } from '../src/text/furigana';

describe('furigana stand over kanji only (Ane, 17 Dec: "hiragana hints over the hiragana")', () => {
  it('tells words with kanji from words in kana', () => {
    expect(['変える', '一人', '三ヶ月', '時々'].every(hasKanji)).toBe(true);
    expect(['きっぱり', 'ハリー', 'ありがとう'].some(hasKanji)).toBe(false);
  });

  it('gives a word in kana no reading at all', () => {
    expect(furigana('きっぱり', 'きっぱり')).toEqual([{ text: 'きっぱり' }]);
    expect(furigana('ハリー', 'はりー')).toEqual([{ text: 'ハリー' }]);
  });

  it('leaves the kana after a kanji (okurigana) bare', () => {
    expect(furigana('変える', 'かえる')).toEqual([{ text: '変', reading: 'か' }, { text: 'える' }]);
    expect(furigana('言い聞かせた', 'いいきかせた')).toEqual([
      { text: '言', reading: 'い' },
      { text: 'い' },
      { text: '聞', reading: 'き' },
      { text: 'かせた' },
    ]);
    expect(furigana('お茶', 'おちゃ')).toEqual([{ text: 'お' }, { text: '茶', reading: 'ちゃ' }]);
  });

  it('gives a word all in kanji the whole reading', () => {
    expect(furigana('自分', 'じぶん')).toEqual([{ text: '自分', reading: 'じぶん' }]);
  });

  it('matches katakana in the word against a reading in hiragana', () => {
    expect(furigana('ガラス窓', 'がらすまど')).toEqual([{ text: 'ガラス' }, { text: '窓', reading: 'まど' }]);
  });

  it('still leaves the kana at the ends bare when the reading does not fit the kana inside', () => {
    expect(furigana('書きかけ帳', 'かきさしちょう')).toEqual([{ text: '書きかけ帳', reading: 'かきさしちょう' }]);
    expect(furigana('見る', 'まる')).toEqual([{ text: '見', reading: 'ま' }, { text: 'る' }]);
  });

  it('draws ruby over the kanji alone in the word panel, and none over a word in kana', () => {
    const { container, rerender } = render(<WordReading word="変える" reading="かえる" lang="ja" />);
    expect([...container.querySelectorAll('ruby')].map((ruby) => ruby.textContent)).toEqual(['変か']);
    expect(container.textContent).toBe('変かえる');
    rerender(<WordReading word="きっぱり" reading={undefined} lang="ja" />);
    expect(container.querySelector('ruby')).toBeNull();
    rerender(<WordReading word="电话" reading="diànhuà" lang="zh" />);
    expect(container.querySelector('rt')?.textContent).toBe('diànhuà');
  });
});
