/**
 * The class of some Vietnamese words that are read two ways, from the words beside them (25 Dec 2026): a sentence's
 * translation often gives them no word of their own, or a word of the sentence around them.
 * - là is "is, was"; after a verb of saying or thinking it is "that" (nói là, nghĩ là).
 * - có is "have, there is"; only with không at the end of the clause does it ask yes or no.
 * - được before a verb is "is done" (được xây "was built"); at the end of its clause, or after a verb of seeing or
 *   doing, it is "can" (làm được "can do"). After không it may be either.
 * - lại after verbs of returning and taking is "back" (trả lại); elsewhere "again".
 * - về before a home, a village or a time is "go back" (về nhà), and at the end of its clause; elsewhere "about".
 * - cho at the start of a sentence is "give, let" (Cho tôi xem); elsewhere "for".
 * - mới at the end of its clause or before "of" is "new" (thị trấn mới); before anything else "just, only then".
 * - nổi after a verb it bounds is "can" (không chịu nổi); before "up", "on" or a sound it is "to float, to rise".
 * - bạn before "of", "my" or "of his", or after "a" or a number, is "friend" (bạn tôi, một người bạn); elsewhere "you".
 * - bò before a direction is "to crawl" (bò vào), but not after "herd" (đàn bò đi mất); elsewhere "cow".
 * - vàng after "colour", hair, a flower, a leaf... is "yellow"; elsewhere "gold".
 * - cây before a tool or a bridge, quả before a ball, an egg or a hill, and lá before a letter or a flag only count them.
 * - hơi after a word of letting out, taking in or having is "air, gas" (xì hơi, hết hơi); elsewhere "a little".
 * - nhỏ before a drop or a medicine is "to drip" (nhỏ giọt); elsewhere "small".
 * - ngọn before a candle, a mountain or a flame only counts it.
 * - nhà before what somebody works with names the person (nhà hoạt động "activist"); elsewhere "house".
 * - Nào before a comma, or at the end of an urging (Đẩy ra nào!), calls somebody to do something.
 * - đi is "go"; only at the end of an exclamation does it urge (Ăn đi!).
 * - rồi at the end of its clause is "already" (đã cháy hết rồi); before another clause it is "then".
 * - không asks yes or no only at the end of its clause; elsewhere "not".
 * - cuối cùng at the start of its clause is "finally"; after a noun it is "last" (cú sút cuối cùng).
 * - bác before "back" or a request is "to reject" (bác lại lời phê phán); elsewhere "uncle, aunt".
 * - học by itself is "to study"; as the end of a science's name it belongs to that name (sinh học).
 * - theo after a verb of moving is "follow" (chạy theo xe); elsewhere "according to".
 * - nghe is "to hear, to listen".
 *
 * Pure.
 */

const CLAUSE_END = /^\s*(?:$|[\p{P}])/u;
const ENDS_WITH = (words: string): RegExp => new RegExp(`(?:^|[^\\p{L}\\p{M}])(?:${words})\\s$`, 'iu');

const SAID_THAT = ENDS_WITH('nói|nghĩ|bảo|biết|tưởng|cho|tin|hiểu|thấy|kể|báo|nghe|đoán|hứa|sợ|mong|hy vọng|hi vọng|nhận ra|khẳng định|tuyên bố');
const ASKS_YES_OR_NO = /^[^\p{P}]*\skhông(?:\s*$|\s*[\p{P}])/u;
const DONE_AND_CAN = ENDS_WITH('thấy|làm|hiểu|tìm|nghe|biết|nói|giải quyết|chịu|tránh|sống');
const NO_VERB_AFTER = /^\s(?:trong|từ|hết|rõ|ở|với|trên|khi|bao|mà)(?![\p{L}\p{M}])/iu;
const OPEN_BEFORE_DONE = ENDS_WITH('không|chẳng|muốn|có|nhận|đạt|giành|lấy|mua|kiếm|thu|học');
const BACK_AFTER = ENDS_WITH('trả|quay|trở|giành|lấy|đưa|gửi|mang|nhìn|gọi|đi|giữ|đòi|mua|lùi|ngoảnh');

const PLACE_GONE_BACK_TO = /^\s(?:nhà|quê|nước|làng|phòng|đến|tới|đây|đó|rồi|sớm|muộn|trễ|chưa|lúc|lại)(?![\p{L}\p{M}])/iu;
/** Before these thêm is "to add" (hãy thêm sữa); after another verb it is "more" (ăn thêm). */
const BEFORE_ADDING = ENDS_WITH('hãy|muốn|để|xin|vui lòng|và|có thể|cần|được|sẽ|đã|tôi|bạn');
const AT_START = /(?:^|[.!?…]["”']?\s)\s*["“'–—-]*\s*$/u;

/** After these mới is "new": the end of the clause, or whose, where and for whom the new thing is. */
const AFTER_NEW = /^\s(?:đã|sẽ|đang|của|này|đó|ấy|kia|cho|và|hoặc|hay|nhất|toanh|tinh|mẻ|hơn|ở|tại|trong|với)(?![\p{L}\p{M}])/iu;
const RISES = /^\s(?:lên|trên|bật|tiếng|dậy|giận|loạn|cơn|bong bóng)(?![\p{L}\p{M}])/iu;
const WHOSE_FRIEND = /^\s(?:tôi|mình|của|bè|thân|anh|em|cô|cậu|chị|ông|bà|nó|họ|gái|trai|học|cũ|đời|đồng hành)(?![\p{L}\p{M}])/iu;
const A_FRIEND = ENDS_WITH('một|người|hai|ba|bốn|những người|vài|mấy|nhiều|tình|làm|kết|đám|cô|cậu|anh');
const CRAWLS = /^\s(?:vào|ra|lên|xuống|qua|đến|tới|trên|quanh|trong|về|dưới|đi|lại|từ)(?![\p{L}\p{M}])/iu;
const ANIMAL_COUNTED = ENDS_WITH('đàn|con|bầy');
const THINGS_OF_COLOUR = ENDS_WITH('màu|tóc|hoa|lá|áo|da|sơn|đèn|ánh|nắng|sắc|thẻ|răng|mắt|bụi|cờ|đỏ|vỏ|bông|cúc');
const AFTER_A_COLOUR = /(?:xanh|đỏ|trắng|đen|nâu|cam|hồng|tím|xám),\s$/iu;
const LETS_AIR = ENDS_WITH('xì|hết|bơm|đầy|bốc|xả|nén|đứt|hụt|lấy|nín|tắc|bằng|lò|xông');
const BREATH_OR_STEAM = /^\s(?:thở|nước|dư)(?![\p{L}\p{M}])/iu;
const DRIPS = /^\s(?:giọt|thuốc|nước mắt|mắt|mũi|xuống|vào)(?![\p{L}\p{M}])/iu;
const WORKS_WITH = /^\s(?:hoạt động|nhân đạo|nghiên cứu|khoa học|lãnh đạo|sản xuất|đầu tư|phân tích|phê bình|thiết kế|tổ chức|cung cấp|ngoại giao|kinh tế|phát triển|sáng lập|bán lẻ|bảo vệ|vận động|cải cách|quản lý|lập pháp|xuất bản|phát minh|thám hiểm|chính trị|vật lý|toán học|hóa học|sinh học|tâm lý|văn hóa|giáo dục|truyền giáo|tư tưởng|soạn nhạc|làm phim|điều hành|tài trợ|thầu|vô địch|địa chất|địa chính trị)(?![\p{L}\p{M}])/iu;
const COUNTED_BY: Readonly<Record<string, RegExp>> = {
  cây: /^\s(?:cầu|bút|gậy|kiếm|súng|đàn|nến|cột|kem|thước|kéo|vàng|số|chổi|dù)(?![\p{L}\p{M}])/iu,
  quả: /^\s(?:trứng|bóng|bom|đồi|núi|tim|đấm|cầu|lựu đạn|mìn|tên lửa|chuông|đất|địa cầu|cam|táo|chuối|xoài|dưa|chanh|bí)(?![\p{L}\p{M}])/iu,
  ngọn: /^\s(?:nến|núi|lửa|đèn|đuốc|đồi|cờ|cỏ|gió|giáo|hải đăng|tháp|sóng)(?![\p{L}\p{M}])/iu,
  lá: /^\s(?:thư|cờ|phiếu|bài|đơn|bùa|chắn|phổi)(?![\p{L}\p{M}])/iu,
};

const MOVES = ENDS_WITH('chạy|đuổi|đi|bay|bước|học|hát|dọc|nhìn|lắc lư');
const FIRST_IN_CLAUSE = /(?:^|[\p{P}]\s*|(?:^|\s)(?:nhưng|và|rồi|thì|mà)\s)$/iu;
const TURNED_DOWN = /^\s(?:lại|bỏ|đơn|đề nghị|yêu cầu)(?![\p{L}\p{M}])/iu;
const EXCLAIMED = /^\s*!/u;

const isFriend = (before: string, after: string): boolean => WHOSE_FRIEND.test(after) || A_FRIEND.test(before);

/** The class of a word that is mostly another thing (see the list at the top): undefined where nothing beside it tells. */
function byNeighbours(word: string, before: string, after: string): string | undefined {
  switch (word) {
    case 'mới':
      return CLAUSE_END.test(after) || AFTER_NEW.test(after) ? 'adjective' : 'adverb';
    case 'nổi':
      return RISES.test(after) ? 'verb' : undefined;
    case 'bạn':
      return isFriend(before, after) ? 'noun' : 'pronoun';
    case 'bò':
      return CRAWLS.test(after) && !ANIMAL_COUNTED.test(before) ? 'verb' : 'noun';
    case 'hơi':
      return LETS_AIR.test(before) || BREATH_OR_STEAM.test(after) ? 'noun' : 'adverb';
    case 'nhỏ':
      return DRIPS.test(after) ? 'verb' : 'adjective';
    case 'nhà':
      return WORKS_WITH.test(after) ? 'prefix' : 'noun';
    case 'vàng':
      return THINGS_OF_COLOUR.test(before) || AFTER_A_COLOUR.test(before) ? 'adjective' : undefined;
    case 'cây':
    case 'quả':
    case 'lá':
    case 'ngọn':
      return COUNTED_BY[word]!.test(after) ? 'classifier' : 'noun';
    default:
      return undefined;
  }
}

/** The class (as sense-fit.ts names classes) of a Vietnamese `word`, in small letters, between `before` and `after`; undefined when they do not tell. */
export function vietnameseClassInContext(word: string, before: string, after: string): string | undefined {
  switch (word) {
    case 'là':
      return SAID_THAT.test(before) ? 'conjunction' : 'verb';
    case 'có':
      return ASKS_YES_OR_NO.test(after) ? undefined : 'verb';
    case 'được':
      if (CLAUSE_END.test(after) || NO_VERB_AFTER.test(after) || DONE_AND_CAN.test(before)) return 'auxiliary';
      return OPEN_BEFORE_DONE.test(before) ? undefined : 'particle';
    case 'lại':
      return BACK_AFTER.test(before) ? 'particle' : undefined;
    case 'về':
      return PLACE_GONE_BACK_TO.test(after) || CLAUSE_END.test(after) ? 'verb' : undefined;
    case 'cho':
      return AT_START.test(before) ? 'verb' : undefined;
    case 'thêm':
      return AT_START.test(before) || BEFORE_ADDING.test(before) ? 'verb' : 'adverb';
    case 'nào':
      return EXCLAIMED.test(after) || (/^\s*,/u.test(after) && !/\p{L}\s*$/u.test(before)) ? 'interjection' : 'determiner';
    case 'đi':
      return EXCLAIMED.test(after) ? 'particle' : 'verb';
    case 'rồi':
      return CLAUSE_END.test(after) ? 'adverb' : 'conjunction';
    case 'không':
      return CLAUSE_END.test(after) ? undefined : 'adverb';
    case 'cuối cùng':
      return FIRST_IN_CLAUSE.test(before) ? 'adverb' : 'adjective';
    case 'bác':
      return TURNED_DOWN.test(after) ? 'verb' : 'noun';
    case 'học':
    case 'nghe':
      return 'verb';
    case 'theo':
      return MOVES.test(before) ? 'verb' : undefined;
    default:
      return byNeighbours(word, before, after);
  }
}
