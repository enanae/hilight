// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { numberedOf, zhuyinOf } from '../src/text/analysers/zhuyin';

describe('zhuyinOf', () => {
  it('writes initials, finals and tones', () => {
    expect(zhuyinOf('dian4 hua4')).toBe('ㄉㄧㄢˋ ㄏㄨㄚˋ');
    expect(zhuyinOf('ma1 ma2 ma3 ma4 ma5')).toBe('ㄇㄚ ㄇㄚˊ ㄇㄚˇ ㄇㄚˋ ˙ㄇㄚ');
    expect(zhuyinOf('Tai2 wan1')).toBe('ㄊㄞˊ ㄨㄢ');
    expect(zhuyinOf('zhong1 guo2 ren2')).toBe('ㄓㄨㄥ ㄍㄨㄛˊ ㄖㄣˊ');
  });

  it('writes zhi chi shi ri zi ci si as the initial alone', () => {
    expect(zhuyinOf('zhi1 chi1 shi4 ri4 zi4 ci2 si1')).toBe('ㄓ ㄔ ㄕˋ ㄖˋ ㄗˋ ㄘˊ ㄙ');
  });

  it('reads u after j q x y as ü, and ü written u: or v', () => {
    expect(zhuyinOf('ju2 qu4 xue2 yue4 yuan2 yun2')).toBe('ㄐㄩˊ ㄑㄩˋ ㄒㄩㄝˊ ㄩㄝˋ ㄩㄢˊ ㄩㄣˊ');
    expect(zhuyinOf('lu:4 nu:3 lv4')).toBe('ㄌㄩˋ ㄋㄩˇ ㄌㄩˋ');
  });

  it('reads y and w as i and u, and iu ui un in full', () => {
    expect(zhuyinOf('yi1 ya1 ye3 you3 yan2 yin1 ying1 yang2 yong3')).toBe('ㄧ ㄧㄚ ㄧㄝˇ ㄧㄡˇ ㄧㄢˊ ㄧㄣ ㄧㄥ ㄧㄤˊ ㄩㄥˇ');
    expect(zhuyinOf('wu3 wo3 wai4 wei4 wan3 wen4 wang2 weng1')).toBe('ㄨˇ ㄨㄛˇ ㄨㄞˋ ㄨㄟˋ ㄨㄢˇ ㄨㄣˋ ㄨㄤˊ ㄨㄥ');
    expect(zhuyinOf('liu2 gui4 lun4 xiong2')).toBe('ㄌㄧㄡˊ ㄍㄨㄟˋ ㄌㄨㄣˋ ㄒㄩㄥˊ');
  });

  it('writes er and erhua r', () => {
    expect(zhuyinOf('er4 r5')).toBe('ㄦˋ ˙ㄦ');
  });

  it('keeps what is not pinyin', () => {
    expect(zhuyinOf('A B C')).toBe('A B C');
    expect(zhuyinOf('hm5')).toBe('hm5');
  });
});

describe('numberedOf', () => {
  it('gives a tone-marked syllable its tone as a number', () => {
    expect(['diàn', 'le', 'lǜ', 'Zhōng', 'nǚ'].map(numberedOf)).toEqual(['dian4', 'le5', 'lü4', 'Zhong1', 'nü3']);
    expect(zhuyinOf(numberedOf('lǜ'))).toBe('ㄌㄩˋ');
  });
});
