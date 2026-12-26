/**
 * The class of some Vietnamese words that are read two ways, from the words beside them (25 Dec 2026): a sentence's
 * translation often gives them no word of their own, or a word of the sentence around them.
 * - là is "is, was"; after a verb of saying or thinking it is "that" (nói là, nghĩ là).
 * - có is "have, there is"; only with không at the end of the clause does it ask yes or no.
 * - được before a verb is "is done" (được xây "was built"); at the end of its clause, or after a verb of seeing or
 *   doing, it is "can" (làm được "can do"). After không it may be either, and before a number or a thing it is "get".
 * - lại after verbs of returning and taking is "back" (trả lại); elsewhere "again".
 * - tối beside a day or a time is "evening", not "dark".
 * - về before a home, a village or a time is "go back" (về nhà), and at the end of its clause; elsewhere "about".
 * - cho at the start of a sentence is "give, let" (Cho tôi xem); elsewhere "for".
 * - Nào before a comma calls somebody to do something.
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
const THING_GOT = /^\s(?:\d|một|hai|ba|bốn|năm|nhiều|sự|tiền|điểm|giải|những|các|việc)(?![\p{L}\p{M}])/iu;
const BACK_AFTER = ENDS_WITH('trả|quay|trở|giành|lấy|đưa|gửi|mang|nhìn|gọi|đi|giữ|đòi|mua|lùi|ngoảnh');
const DAY_BEFORE_EVENING = ENDS_WITH('buổi|mỗi|hằng|hàng|đêm|sáng|chiều|giờ|một|vào|các|những');
const DAY_AFTER_EVENING = /^\s(?:thứ|chủ nhật|nay|qua|hôm|mai|mùng|ngày|đó|ấy|kia|\d)/iu;

const PLACE_GONE_BACK_TO = /^\s(?:nhà|quê|nước|làng|phòng|đến|tới|đây|đó|rồi|sớm|muộn|trễ|chưa|lúc|lại)(?![\p{L}\p{M}])/iu;
/** Before these thêm is "to add" (hãy thêm sữa); after another verb it is "more" (ăn thêm). */
const BEFORE_ADDING = ENDS_WITH('hãy|muốn|để|xin|vui lòng|và|có thể|cần|được|sẽ|đã|tôi|bạn');
const AT_START = /(?:^|[.!?…]["”']?\s)\s*["“'–—-]*\s*$/u;

/** The class (as sense-fit.ts names classes) of a Vietnamese `word`, in small letters, between `before` and `after`; undefined when they do not tell. */
export function vietnameseClassInContext(word: string, before: string, after: string): string | undefined {
  switch (word) {
    case 'là':
      return SAID_THAT.test(before) ? 'conjunction' : 'verb';
    case 'có':
      return ASKS_YES_OR_NO.test(after) ? undefined : 'verb';
    case 'được':
      if (CLAUSE_END.test(after) || NO_VERB_AFTER.test(after) || DONE_AND_CAN.test(before)) return 'auxiliary';
      return OPEN_BEFORE_DONE.test(before) || THING_GOT.test(after) ? undefined : 'particle';
    case 'lại':
      return BACK_AFTER.test(before) ? 'particle' : undefined;
    case 'tối':
      return DAY_BEFORE_EVENING.test(before) || DAY_AFTER_EVENING.test(after) ? 'noun' : undefined;
    case 'về':
      return PLACE_GONE_BACK_TO.test(after) || CLAUSE_END.test(after) ? 'verb' : undefined;
    case 'cho':
      return AT_START.test(before) ? 'verb' : undefined;
    case 'thêm':
      return AT_START.test(before) || BEFORE_ADDING.test(before) ? 'verb' : 'adverb';
    case 'nào':
      return /^\s*[,!]/u.test(after) && !/\p{L}\s*$/u.test(before) ? 'interjection' : 'determiner';
    default:
      return undefined;
  }
}
