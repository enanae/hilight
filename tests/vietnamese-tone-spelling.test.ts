import { describe, expect, it } from 'vitest';
import { otherToneSpelling } from '../src/text/vietnamese-tone-spelling';

describe('the two spellings of a Vietnamese tone mark', () => {
  it.each([
    ['hoà bình', 'hòa bình'],
    ['hòa bình', 'hoà bình'],
    ['uỷ viên', 'ủy viên'],
    ['khỏe', 'khoẻ'],
    ['tòa án', 'toà án'],
    ['Thủy', 'Thuỷ'],
  ])('%s is also %s', (word, other) => expect(otherToneSpelling(word)).toBe(other));

  it.each(['quý', 'xe đạp', 'hoàn toàn', 'của', 'hoa'])('%s has one spelling', (word) => expect(otherToneSpelling(word)).toBeNull());
});
