// @vitest-environment node
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { WordCounts } from '../src/text/best-split';
import { tokenize, wordKey, wordsOf } from '../src/text/tokenizer';
import { hasVietnameseWords, joinVietnameseWords, loadVietnameseWords, parseVietnameseWords, setVietnameseWords } from '../src/text/vietnamese-words';

const words = (text: string) => tokenize(text, 'vi').filter((token) => token.isWord).map((token) => token.text);

describe('Vietnamese words of more than one syllable', () => {
  let list: WordCounts;

  beforeAll(async () => {
    expect(await loadVietnameseWords()).toBe(true);
    list = parseVietnameseWords((await import('../src/text/vietnamese-words-list')).default);
  });

  afterEach(() => setVietnameseWords(list));

  it('joins the syllables of a word in the list, from a Global Storybooks story', () => {
    expect(words('Xe đạp của anh thấp tè.')).toEqual(['Xe đạp', 'của', 'anh', 'thấp tè']);
    expect(words('Anh rời khỏi nhà và chuyển vào rừng sống. Và sống như vậy nhiều năm nữa.')).toEqual([
      'Anh', 'rời khỏi', 'nhà', 'và', 'chuyển', 'vào', 'rừng', 'sống', 'Và', 'sống', 'như vậy', 'nhiều', 'năm', 'nữa',
    ]);
  });

  it('joins three syllables where they make one word', () => {
    expect(list.counts.has('học sinh')).toBe(true);
    expect(list.counts.has('trường trung học')).toBe(true);
    expect(words('Em là học sinh trường trung học.')).toEqual(['Em', 'là', 'học sinh', 'trường trung học']);
  });

  it('joins the rarer of two words that share a syllable: "có hạn" is limited, and "hạn hán" drought', () => {
    expect(words('trên mặt đất có hạn hán')).toEqual(['trên', 'mặt đất', 'có', 'hạn hán']);
  });

  it('has everyday words that Wiktionary lacks', () => {
    expect(words('Không ai bị thương khi việc đó xảy ra.')).toEqual(['Không ai', 'bị thương', 'khi', 'việc', 'đó', 'xảy ra']);
  });

  it('keeps the text exactly, and saves the word in lower case', () => {
    const text = 'Cô giáo đi xe đạp đến trường học.';
    const tokens = tokenize(text, 'vi');
    expect(tokens.map((token) => token.text).join('')).toBe(text);
    expect(wordsOf(text, 'vi')).toEqual(['cô giáo', 'đi', 'xe đạp', 'đến', 'trường học']);
  });

  it('matches text stored with letters and marks apart (NFD), keeping it as printed', () => {
    const text = 'Xe đạp của anh.'.normalize('NFD');
    const [bicycle] = tokenize(text, 'vi');
    expect(bicycle!.text).toBe('Xe đạp'.normalize('NFD'));
    expect(wordKey(bicycle!, 'vi')).toBe('xe đạp');
  });

  it('joins across a line break, saved with a plain space; not across punctuation', () => {
    const [bicycle] = tokenize('xe\nđạp', 'vi');
    expect(bicycle).toEqual({ text: 'xe\nđạp', isWord: true, lemma: 'xe đạp' });
    expect(words('Đó là xe, đạp mạnh!')).toEqual(['Đó', 'là', 'xe', 'đạp', 'mạnh']);
    expect(words('xe  đạp')).toEqual(['xe', 'đạp']);
  });

  it('leaves each syllable a word without the list, and other languages alone', () => {
    setVietnameseWords(null);
    expect(hasVietnameseWords()).toBe(false);
    expect(words('Xe đạp của anh thấp tè.')).toEqual(['Xe', 'đạp', 'của', 'anh', 'thấp', 'tè']);
    setVietnameseWords(list);
    expect(wordsOf('học sinh', 'fr')).toEqual(['học', 'sinh']);
  });

  it('keeps a name of several capitalised syllables whole, and a title before it apart (Round 5, 14 Dec)', () => {
    expect(words('Họ đến Hà Nội vào mùa hè.')).toContain('Hà Nội');
    expect(words('Ông Nguyễn Văn Chương đi làm.')).toEqual(['Ông', 'Nguyễn Văn Chương', 'đi làm']);
    expect(words('Chị Lan về nhà.')).toEqual(['Chị', 'Lan', 'về', 'nhà']);
  });

  it('finds a word the list has with its tone mark on the other vowel, and looks it up as the list spells it', () => {
    const tokens = joinVietnameseWords(tokenize('trở thành ủy viên', 'en'), parseVietnameseWords('trở thành\t19\nthành ủy\t2\nuỷ viên\t1\n'));
    expect(tokens.filter((token) => token.isWord).map((token) => [token.text, token.lemma])).toEqual([['trở thành', undefined], ['ủy viên', 'uỷ viên']]);
  });

  it('keeps "former" before an office apart from it', () => {
    expect(words('Cựu Thư ký Báo chí của Nhà trắng')).toEqual(['Cựu', 'Thư ký', 'Báo chí', 'của', 'Nhà trắng']);
  });

  it('joins with a given list', () => {
    const tokens = tokenize('ba con mèo', 'en');
    expect(joinVietnameseWords(tokens, parseVietnameseWords('con mèo\n')).map((token) => token.text)).toEqual(['ba', ' ', 'con mèo']);
  });

  it('loads the list once', async () => {
    expect(await loadVietnameseWords()).toBe(false);
  });
});
