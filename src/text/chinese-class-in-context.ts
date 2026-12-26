/**
 * The class of a Chinese grammar character that is read two ways, from the characters around it (break test, 18 Dec
 * 2026). 得 after a verb links it to how it is done (跑得快), but after a subject or an adverb it is "must" (我得走);
 * 地 after a describing word makes an adverb (慢慢地走), but after 在 or before 上 it is "ground" (在地上); 过 after a
 * verb says it was done before (去过), but after a subject it is the verb "pass" (过马路). A sentence translation
 * chooses when it arrives; this reads the sentence alone, so that a card that cannot wait for the translation still
 * asks the sense its sentence uses.
 *
 * And of any character that is a measure word after a number (一張 "a sheet", not "to open"), or a verb before 著 or
 * after 會 (帶著 "taking along", not "belt"): the class says which of its senses is read first (25 Dec 2026).
 *
 * Pure.
 */

/** A subject or an adverb: what stands before a verb, never before a particle that follows one. */
const SUBJECT_OR_ADVERB = new Set([...'我你他她它们們咱您还還就也都总總非又可倒只才须須再不没沒要想能会會便']);

/** What the ground is before or after: 在地上, 一地, 地下, 地里. */
const BEFORE_GROUND = new Set([...'在到满滿一土草田这這那落倒等各']);
const AFTER_GROUND = new Set([...'上下里裡面方区區球']);

/** After 过 these make it the verb's direction, "over, past" (走过来, 转过身): the verb "pass, cross", not "has done before". */
const AFTER_ACROSS = new Set([...'去来來身头頭']);

/** The end of a number, or a word that points or counts: a measure word follows it (三張, 十多張, 一大張, 這張, 每張, 幾張, 整張). */
const BEFORE_MEASURE_WORD = /(?:[\d０-９〇零一二三四五六七八九十百千万萬亿億两兩][多餘余]?[大小整]?|[半几幾数數这這那哪每某整首多])\s?$/u;

/** Whether a measure word may follow the text. */
export const endsInNumber = (before: string): boolean => BEFORE_MEASURE_WORD.test(before);

/** What follows a verb: is doing, did, has done; 起 says it begins (下起雨). */
const AFTER_VERB = new Set([...'着著了过過起']);
/** What stands right before a verb: "want to", "can", "must", "did not". */
const BEFORE_VERB = new Set([...'想能会會须須必没沒']);

/**
 * Measure words that are a word of another kind as often after 這 or 那: 這對我來說 "to me this", 那把他嚇壞了. After a number
 * they are measure words.
 */
const AFTER_POINTING = new Set([...'對对把']);

/** Describing words that also have a sense as a verb. */
const DESCRIBING = new Set([...'對对滿满少長长死累']);

/** Words that stand between "want to" or "can" and its verb: 能在北京學習, 想給他打電話, 可能還會. */
const BETWEEN_HELPER_AND_VERB = new Set([...'在給给為为把跟往連连被從从向還还要']);
/** After 會 these follow a noun that ends in it: 音樂會上 "at the concert", 基金會等 "the foundation and others". */
const AFTER_NOUN_IN_HUI = new Set([...'上等']);

/** Whether "want to", "can" or "must" stands before the character and makes it the verb. */
const helpedVerb = (word: string, last: string): boolean =>
  BEFORE_VERB.has(last) && !DESCRIBING.has(word) && !BETWEEN_HELPER_AND_VERB.has(word) && !('會会'.includes(last) && AFTER_NOUN_IN_HUI.has(word));

/** Whether the text says that something is being done or was done; 了 in 了解 is no such sign. */
const saysHowDone = (after: string): boolean => AFTER_VERB.has([...after][0] ?? '') && !after.startsWith('了解');

/**
 * What is said of a character with no number before it: whatever it is, no measure word. A translation that gives it no
 * word of its own took it for one: 行 in 还真行啊 "that works" was "line, row" (25 Dec 2026).
 */
export const NO_MEASURE_WORD = 'no measure word';

/** The class of a character that is no grammar word: a measure word, a verb, or else only that it is no measure word. */
function contentClass(word: string, before: string, last: string, after: string): string {
  if (AFTER_FAMILY_NAME.test(after)) return 'proper noun';
  if (endsInNumber(before) && !(AFTER_POINTING.has(word) && '这這那'.includes(last))) return 'classifier';
  // 對了 is "right!", 滿了 "full", 好了 "all right": there 了 says something is new.
  const describes = after.startsWith('了') && DESCRIBING.has(word);
  return (saysHowDone(after) && !describes) || helpedVerb(word, last) ? 'verb' : NO_MEASURE_WORD;
}

/** After 上 or 下 these make it "last" or "next": 上周六 "last Saturday", 下個月 "next month". */
const BEFORE_LAST_OR_NEXT = /^(?:一?[周週次]|[个個]?(?:月|星期|礼拜|禮拜|学期|學期|世纪|世紀))/u;
/** What a person is called by after their family name: 江少, 林總, 李老師. */
const AFTER_FAMILY_NAME = /^(?:先生|小姐|太太|女士|老师|老師|教授|医生|醫生|公公|某|[少总總](?:$|[\s\p{P}]))/u;

/** The words for "not", which 並 stands before to say "at all". */
const BEFORE_NOT = new Set([...'不沒没非未無无']);

/** What one learns to do: 會說中文 "can speak Chinese", 會游泳 "can swim"; elsewhere 會 is mostly "will". */
const LEARNED_SKILL = /^(?:[说說讲講写寫][\p{Script=Han}]{0,2}[语語文话話字]|游泳|开车|開車|做饭|做飯|做菜|煮|唱歌|跳舞|骑|騎|弹|彈|用电脑|用電腦)/u;
/** Before these 會 is "to know how to": 我學會了, 我很會. */
const isLearnedSkill = (last: string, after: string): boolean => LEARNED_SKILL.test(after) || '很最真'.includes(last || ' ');

/** Someone, then how much: 給我一杯茶 "give me a cup of tea"; 給我打電話 is "for me, to me". */
const GIVES_SOMEONE = /^(?:[我你您他她它][们們]?|大家)(?:[一两兩三几幾点點些\d]|$|[\p{P}])/u;
/** Whom one waits for, or how long: 等一下, 等我, 等到; at the end of a list it is "and so on". */
const WAITS = /^(?:一下|一会|一會|[我你您他她它](?!们|們)|到|待|着|著|了|不)/u;
/** What stands before a new sentence or clause, not before the next thing in a list, nor a space after a foreign name. */
const STARTS_SENTENCE = /^$|[，。！？：“「]/u;
/** Paper and flat things after 張 with no number: 拍張照片 "take a photo", 買張票. */
const FLAT_THING = /^(?:照片|相片|票|纸|紙|桌|椅|床|图|圖|画|畫|脸|臉|卡|地图|地圖|支票)/u;

/** Punctuation, a space or nothing: the start or end of a clause. */
const CLAUSE_EDGE = /^$|[\s\p{P}]/u;

/** Whether the text ends with a character said twice, as 慢慢 or 悄悄; not 一一 or 地地. */
function saidTwice(before: string): boolean {
  const [first, second] = [...before].slice(-2);
  return first !== undefined && first === second && /\p{Script=Han}/u.test(first) && first !== '一' && first !== '地';
}

/** The class (as sense-fit.ts names classes) of `word` between `before` and `after`; undefined when the word is not one of these. */
export function chineseClassInContext(word: string, before: string, after: string): string | undefined {
  const last = [...before].at(-1) ?? '';
  const next = [...after][0] ?? '';
  const startsClause = CLAUSE_EDGE.test(last);
  switch (word) {
    case '得':
      if (next === '了' || next === '到') return 'verb';
      return startsClause || SUBJECT_OR_ADVERB.has(last) ? 'auxiliary' : 'particle';
    case '地':
      // After a describing word said twice (慢慢地、悄悄地去) it makes an adverb whatever follows: a list of such
      // adverbs is parted by 、 (Ane, 18 Dec 2026: 慢慢地 showed "ground").
      if (saidTwice(before)) return 'particle';
      return startsClause || CLAUSE_EDGE.test(next) || BEFORE_GROUND.has(last) || AFTER_GROUND.has(next) ? 'noun' : 'particle';
    case '过':
    case '過':
      return startsClause || SUBJECT_OR_ADVERB.has(last) || AFTER_ACROSS.has(next) ? 'verb' : 'particle';
    case '上':
    case '下':
      if (BEFORE_LAST_OR_NEXT.test(after)) return 'adjective';
      return contentClass(word, before, last, after);
    case '会':
    case '會':
      if (isLearnedSkill(last, after)) return 'verb';
      return contentClass(word, before, last, after) === 'verb' ? 'auxiliary' : contentClass(word, before, last, after);
    case '给':
    case '給':
      return GIVES_SOMEONE.test(after) ? 'verb' : contentClass(word, before, last, after);
    case '等':
      return WAITS.test(after) || (STARTS_SENTENCE.test(last) && !CLAUSE_EDGE.test(next)) ? 'verb' : contentClass(word, before, last, after);
    case '张':
    case '張':
      return !startsClause && FLAT_THING.test(after) ? 'classifier' : contentClass(word, before, last, after);
    case '并':
    case '並':
      // 並不, 並沒有: "not at all", never "and".
      return BEFORE_NOT.has(next) ? 'adverb' : undefined;
    default:
      return [...word].length === 1 ? contentClass(word, before, last, after) : undefined;
  }
}
