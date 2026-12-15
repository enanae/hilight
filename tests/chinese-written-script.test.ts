// @vitest-environment node
/** A Chinese text's script, read off the characters written differently in the two, and the tag it is shown under. */
import { describe, expect, it } from 'vitest';
import { shownLanguageTag, writtenScript } from '../src/text/chinese-script';

describe('the script a Chinese text is printed in', () => {
  it('is Traditional or Simplified by the telling characters it uses', () => {
    expect(writtenScript('我們這個人說了很多話，他們都聽見了。')).toBe('traditional');
    expect(writtenScript('我们这个人说了很多话，他们都听见了。')).toBe('simplified');
  });

  it('is not said by a text of shared characters only, or too short', () => {
    expect(writtenScript('大人小人上下中山水火木')).toBeNull();
    expect(writtenScript('這個')).toBeNull();
  });
});

describe('the language tag a text is shown under', () => {
  it('is zh-Hant for a Traditional book read as Chinese, so it takes the Traditional face', () => {
    expect(shownLanguageTag('zh', '<p>我們這個人說了很多話，他們都聽見了。</p>')).toBe('zh-Hant');
  });

  it('stays as it is for a Simplified book, Taiwan Mandarin and other languages', () => {
    expect(shownLanguageTag('zh', '我们这个人说了很多话，他们都听见了。')).toBe('zh');
    expect(shownLanguageTag('zh-TW', '我们这个人说了很多话，他们都听见了。')).toBe('zh-TW');
    expect(shownLanguageTag('ja', '這個人說了很多話，他們都聽見了。')).toBe('ja');
  });
});
