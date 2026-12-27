import { describe, expect, it } from 'vitest';
import { vietnameseClassInContext } from '../src/text/vietnamese-class-in-context';

describe('Vietnamese words read two ways', () => {
  it.each([
    ['Đây ', 'là', ' một lời nói dối', 'verb', 'this is a lie'],
    ['', 'thêm', ' sữa vào danh sách', 'verb', 'add milk to the list'],
    ['Tôi muốn ăn ', 'thêm', '', 'adverb', 'I want to eat more'],
    ['Tôi nghĩ ', 'là', ' anh đúng', 'conjunction', 'I think that you are right'],
    ['trong đó ', 'có', ' cả anh', 'verb', 'you among them'],
    ['Anh ', 'có', ' biết không?', undefined, 'do you know?'],
    ['Tôi làm ', 'được', '.', 'auxiliary', 'I can do it'],
    ['Nhà đã ', 'được', ' xây', 'particle', 'the house was built'],
    ['Thông tin này ', 'được', ' tiết lộ', 'particle', 'this information was revealed'],
    ['Bạn sẽ thấy ', 'được', ' ý nghĩa', 'auxiliary', 'you can see the meaning'],
    ['Cô ấy ', 'được', ' hai điểm', undefined, 'she gets two points'],
    ['trả ', 'lại', ' tiền', 'particle', 'gives the money back'],
    ['Họ ', 'lại', ' đi', undefined, 'they go again'],
    ['tranh cử ', 'tối', ' thứ bảy', 'noun', 'campaign on Saturday evening'],
    ['Phòng này ', 'tối', ' quá', undefined, 'this room is so dark'],
    ['', 'nào', ', hãy đợi', 'interjection', 'come on, wait'],
    ['Người ', 'nào', ' đó', 'determiner', 'some person'],
    ['Tôi ', 'về', ' nhà', 'verb', 'I go back home'],
    ['Tôi muốn ', 'về', '.', 'verb', 'I want to go back'],
    ['Sách ', 'về', ' lịch sử', undefined, 'a book about history'],
    ['', 'cho', ' tôi xem', 'verb', 'let me see'],
    ['Quà ', 'cho', ' mẹ', undefined, 'a present for mother'],
    ['một thị trấn ', 'mới', '.', 'adjective', 'a new town'],
    ['Tôi ', 'mới', ' ăn xong', 'adverb', 'I have just eaten'],
    ['Con cá ', 'nổi', ' trên mặt nước', 'verb', 'the fish floats on the water'],
    ['không chịu ', 'nổi', '', undefined, 'cannot stand it'],
    ['xin lỗi ', 'bạn', ' tôi', 'noun', 'apologise to my friend'],
    ['', 'bạn', ' muốn gì?', 'pronoun', 'what do you want?'],
    ['Cậu ', 'bò', ' vào nhà', 'verb', 'he crawls into the house'],
    ['thịt ', 'bò', '', 'noun', 'beef'],
    ['màu ', 'vàng', '', 'adjective', 'the colour yellow'],
    ['Máy ', 'điều hòa', ' bị hỏng', 'noun', 'the air conditioner is broken'],
    ['Một cái ', 'cây', ' rơi', 'noun', 'a tree fell'],
    ['một ', 'cây', ' cầu', 'classifier', 'a bridge'],
    ['hai ', 'quả', ' trứng', 'classifier', 'two eggs'],
    ['một ', 'lá', ' thư', 'classifier', 'a letter'],
  ])('%s[%s]%s is %s (%s)', (before, word, after, wordClass, means) => {
    expect(vietnameseClassInContext(word, before, after), means).toBe(wordClass);
  });
});
