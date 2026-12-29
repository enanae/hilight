/**
 * Names found in the book itself (Chinese splitting, 8 Dec 2026). No dictionary lists the names of a story's people
 * and places, so lindera cuts each into single characters: 辛波薇亞 came out as four words on every one of its 51
 * times in the Chinese starter, and 諾孜貝兒, 瑪格威 and 阿南西 the same. Half of the words still cut in pieces in a
 * hand-split test text (UD Chinese GSD) were names like these.
 *
 * A name shows itself by how it sits in the book. It comes back again and again; lindera cuts it into single
 * characters only; it begins and ends with characters that are rare on their own; and the characters next to it vary
 * and are mostly common ones (說, 的, 和, the end of a sentence), since a name is used like any noun. A run of
 * characters inside a longer word or name fails the last test, because its neighbours are the rest of that word.
 * On the starter this finds 15 names and two whole words (指蜜鳥 "honeyguide", 柺杖 "walking stick") and nothing
 * else; on the test text it finds 隆美爾, 史瑞克 and 夏繼泉, and adds no word cut across another.
 */
import type { WordCounts } from '../best-split';
import { keyOf } from './chinese-words';
import { readPieces, type LinderaTokenizer } from './lindera';

/** How often a run must come back in the book to be taken for a name. */
const MIN_TIMES = 5;
/** How many different characters (or a line's edge) must stand before it, and after it. */
const MIN_NEIGHBOURS = 3;
/** The share of its times that a common character (or a line's edge) must stand before it, and after it. */
const COMMON_SIDE = 0.5;
/** The longest name looked for, in characters. */
const LONGEST = 5;
/** How many of the most used single characters count as common. */
const COMMON_COUNT = 150;
/** Characters that end a verb's phrase rather than a name (帶著, 走了, 去過), common or not. */
const NEVER_LAST = new Set(['着', '著', '了', '过', '過']);

const HAN_RUN = /\p{Script=Han}+/gu;

/** The most used single characters of the word counts, by their Simplified spelling. */
export function commonCharacters(list: WordCounts): Set<string> {
  const singles: [string, number][] = [];
  const counts = list.counts as ReadonlyMap<string, number>;
  if (typeof counts.entries !== 'function') return new Set();
  for (const [word, count] of counts.entries()) if (Array.from(word).length === 1) singles.push([word, count]);
  singles.sort((a, b) => b[1] - a[1]);
  return new Set(singles.slice(0, COMMON_COUNT).map(([character]) => character));
}

interface Seen {
  times: number;
  before: Set<string>;
  after: Set<string>;
  commonBefore: number;
  commonAfter: number;
}

/** The names in a book's text (see above), as printed. */
export function bookNames(texts: readonly string[], tokenizer: LinderaTokenizer, common: ReadonlySet<string>): Set<string> {
  const isCommon = (character: string | undefined) => character === undefined || common.has(keyOf(character));
  const seen = new Map<string, Seen>();
  for (const text of texts) {
    for (const run of text.match(HAN_RUN) ?? []) {
      const characters = Array.from(run);
      for (let size = 2; size <= LONGEST; size++) {
        for (let at = 0; at + size <= characters.length; at++) {
          const word = characters.slice(at, at + size).join('');
          const before = characters[at - 1];
          const after = characters[at + size];
          let entry = seen.get(word);
          if (!entry) seen.set(word, (entry = { times: 0, before: new Set(), after: new Set(), commonBefore: 0, commonAfter: 0 }));
          entry.times++;
          entry.before.add(before ?? '^');
          entry.after.add(after ?? '$');
          if (isCommon(before)) entry.commonBefore++;
          if (isCommon(after)) entry.commonAfter++;
        }
      }
    }
  }
  const names = new Set<string>();
  for (const [word, entry] of seen) {
    if (entry.times < MIN_TIMES) continue;
    const characters = Array.from(word);
    const first = keyOf(characters[0]!);
    const last = keyOf(characters[characters.length - 1]!);
    if (common.has(first) || common.has(last) || NEVER_LAST.has(characters[characters.length - 1]!)) continue;
    if (entry.before.size < MIN_NEIGHBOURS || entry.after.size < MIN_NEIGHBOURS) continue;
    if (entry.commonBefore < COMMON_SIDE * entry.times || entry.commonAfter < COMMON_SIDE * entry.times) continue;
    const pieces = readPieces(tokenizer, word);
    if (pieces.length < 2 || pieces.some((piece) => Array.from(piece.surface).length > 1)) continue;
    names.add(word);
  }
  return names;
}

/**
 * Characters Chinese spells foreign names with (Xinhua's transliteration table for names and places, in Simplified
 * spelling): 亨茨维尔 "Huntsville", 安德里亚 "Andrea". Few of them are used as words of their own, so a row of them that
 * no dictionary word covers is a spelled name. The ones readers meet as words alone every day (加 "add", 可 "can",
 * 多 "many", 里 "inside", 西 "west", 米 "rice", 不, 和, 的) are left out.
 */
const SPELLING = new Set(
  Array.from(
    '阿埃艾爱安昂奥巴拜班邦鲍贝本比彼宾波伯勃博布查达戴丹道德登迪蒂丁杜敦多厄恩尔法范菲斐芬费丰夫福弗盖甘冈戈哥格根贡古瓜圭哈海汉豪赫亨洪胡华霍基吉贾杰捷金津卡凯坎康柯科克肯库夸奎昆拉莱赖兰朗劳勒雷蕾黎李利莉林琳隆卢鲁路伦罗洛玛迈麦曼芒梅门蒙密明姆莫墨默穆纳娜奈南内尼妮宁纽努诺欧帕潘佩彭皮珀普奇齐恰乔琴丘屈萨塞赛桑瑟森沙莎尚舍什施史斯松苏索塔泰坦汤唐特滕提汀托图瓦旺威韦维温沃乌伍希锡夏谢辛休徐雅亚扬耶伊因英尤约泽扎詹兹茨珊薇娅黛璐琪丽' +
      // Counted in the names of UD Chinese GSD (14 Dec): characters used in spelled names far more than as words.
      '西美马瑞顿牙俄拿澳堡犹腊摩柏嘉坡佐丝荷甸翰缅廉匈葛逊涅芝迦喀琉埔撒仑伏匹陀卑弥稣歇噶狄挪伽茵芭芮楠瑙腓忒契',
  ),
);

/**
 * The shortest row of spelling characters taken for a name. Two: on held-out news (UD Chinese PUD, 14 Dec) two
 * cut 711 names into pieces fewer than three did, and joined three pairs of words that were not one.
 */
const SHORTEST = 2;

/**
 * Where a row of single characters spells a foreign name (see SPELLING): the [from, to) ranges, over `single` (each
 * character's key, or null where it is part of a longer word).
 */
export function spelledNames(single: readonly (string | null)[]): [number, number][] {
  const out: [number, number][] = [];
  for (let from = 0; from < single.length; ) {
    let to = from;
    while (to < single.length && single[to] !== null && SPELLING.has(single[to]!)) to++;
    if (to - from >= SHORTEST) out.push([from, to]);
    from = Math.max(to, from + 1);
  }
  return out;
}

/** The dot between the parts of a foreign name: 海莉‧歐欽加 "Hayley Ohchinga". */
const NAME_DOT = /[‧·・•]/u;
/**
 * More characters foreign names are spelled with, in Simplified spelling. Each is also an everyday word (加 "add") or is
 * used so in Taiwan only (强森 "Johnson"), and is read as part of a name only beside the dot between its parts.
 */
const SPELLING_BESIDE_DOT = new Set([...SPELLING, ...'加可多里西米钦强平区理天大高雪白立士茂蓓崔寇柴庞裴卓叶菈萝妲帝岗芳芙梦思欣珍瑞金文申甫历杭柳切钵果']);
/** Words spelled with these characters that stand before a name more often than in it: 瑞士罗杰·费德勒 "Switzerland's Roger Federer". */
const NEVER_IN_A_NAME = new Set('哥哥 瑞士 加拿大 西班牙 墨西哥 荷兰 波兰 芬兰 丹麦 希腊 巴西 秘鲁 古巴 伊朗 伊拉克 俄罗斯 乌克兰 澳大利亚 爱尔兰 苏格兰 英格兰 马来西亚 巴基斯坦 肯尼亚 利比亚 沙特 贝尔法斯特 多伦多 西雅图'.split(' '));
/** Words that are part of a name only beside a single character: 比爾 "Bill", but 比約翰·史密斯 "than John Smith". */
const WORDS_BESIDE_A_WHOLE_NAME = new Set('比爱高里可多大'.split(''));
/** The longest part of a foreign name that is made one word. */
const LONGEST_PART = 6;

/** Whether the text from `start` to `end` has the dot of a foreign name before it, and after it, with a Chinese character beyond the dot. */
export function dotsBeside(text: string, start: number, end: number): { before: boolean; after: boolean } {
  const isDot = (at: number, beyond: number) => NAME_DOT.test(text[at] ?? '') && /\p{Script=Han}/u.test(text[beyond] ?? '');
  return { before: isDot(start - 1, start - 2), after: isDot(end, end + 1) };
}

/**
 * The parts of a foreign name beside its dot, which were cut into characters or everyday words (法蘭 "flange", 強 "strong";
 * full review, 29 Dec 2026): the [from, to) ranges, over the keys of a run's words. A part that is one word already is left.
 */
export function namesBesideDots(words: readonly string[], { before, after }: { before: boolean; after: boolean }): [number, number][] {
  // `nearer`: the word between this one and the dot, if any.
  const spelled = (word: string | undefined, nearer = '') =>
    word !== undefined && !NEVER_IN_A_NAME.has(word) && !(nearer.length > 1 && WORDS_BESIDE_A_WHOLE_NAME.has(word)) && [...word].every((character) => SPELLING_BESIDE_DOT.has(character));
  const fits = (from: number, to: number) => words.slice(from, to).join('').length <= LONGEST_PART;
  let to = 0;
  while (before && spelled(words[to], words[to - 1]) && fits(0, to + 1)) to++;
  let from = words.length;
  while (after && from > to && spelled(words[from - 1], words[from]) && fits(from - 1, words.length)) from--;
  return ([[0, to], [from, words.length]] as [number, number][]).filter(([start, end]) => end - start > 1);
}

/**
 * Family names a person's name starts with, most used first, in Simplified spelling. Those that begin many other words
 * (高 "tall", 白 "white", 方, 石, 万, 文, 金, 于) are left out.
 */
const FAMILY_NAMES = new Set(
  Array.from('王李张刘陈杨赵黄周吴徐孙胡朱林何郭罗梁宋郑谢韩唐冯董萧肖程曹袁邓许傅沈曾彭吕苏卢蒋蔡贾丁魏薛叶阎潘杜戴夏钟汪姜范姚谭廖邹熊陆郝孔崔康邱秦江顾侯邵孟龙段雷钱汤尹黎乔贺赖龚齐霍聂宁裴庄颜俞章鲁葛韦毕倪严牛温芦季樊兰殷施陶洪翟骆谷尤虞柳梅祝霍耿焦庞佟'),
);
/** The longest name of a person that starts with a family name: 諸葛 and other family names of two are rare. */
const LONGEST_PERSON = 3;

/** Family names that begin more phrases than names where they stand alone: 曾任 "once held (a post)", 戴著紅帽 "wearing a red hat". */
const ALSO_A_VERB = new Set(['曾', '戴']);
/** What a place's name ends with (龙台镇, 韩浜村) and no person's does. */
const PLACE_ENDS = new Set(Array.from('村镇乡站屯湾园陵寺第'));

/**
 * Where a family name and two more single characters are a person's name: the [from, to) ranges, over `single` (as in
 * spelledNames). Only where no dictionary word covers them and neither is among the characters used most alone, so a
 * family name that is also a word (何 "what", 谢 "to thank") keeps it. bookNames needs a name five times: one met less
 * often was cut, and 虞知言 read as "surname Yu", "to participate in", "to write down" (novels, 25 Dec 2026).
 */
export function personNames(single: readonly (string | null)[], common: ReadonlySet<string>): [number, number][] {
  const given = (at: number) => at < single.length && single[at] !== null && !common.has(single[at]!);
  const out: [number, number][] = [];
  for (let at = 0; at < single.length; at++) {
    if (single[at] === null || !FAMILY_NAMES.has(single[at]!) || ALSO_A_VERB.has(single[at]!)) continue;
    if (!given(at + 1) || !given(at + 2) || PLACE_ENDS.has(single[at + 2]!)) continue;
    out.push([at, at + LONGEST_PERSON]);
    at += LONGEST_PERSON - 1;
  }
  return out;
}

/**
 * Every name among a run's single characters: [from, to) ranges in their order. A foreign name of three characters or
 * more comes before a person's (雷切尔 "Rachel" also starts with a family name), a person's before a foreign name of
 * two (杜泽宇 is not 杜泽 and 宇).
 */
export function namesAmong(single: readonly (string | null)[], common: ReadonlySet<string>): [number, number][] {
  const free = [...single];
  const take = (ranges: [number, number][]) => {
    for (const [from, to] of ranges) free.fill(null, from, to);
    return ranges;
  };
  const long = take(spelledNames(free).filter(([from, to]) => to - from >= LONGEST_PERSON));
  const persons = take(personNames(free, common));
  return [...long, ...persons, ...spelledNames(free)].sort((a, b) => a[0] - b[0]);
}

const FOREIGN_NAME = 'a foreign name, written as it sounds';

/**
 * What to say of a word no dictionary has, kept whole because it is a name (spelledNames, bookNames); undefined where
 * nothing tells. Its characters' own meanings said "together, complete + lucky + ordinary" of 齐瑞凡 (25 Dec 2026).
 * `besideDot`: it was found beside the dot of a foreign name.
 */
export function nameGloss(word: string, besideDot = false): string | undefined {
  if (besideDot) return FOREIGN_NAME;
  const characters = Array.from(keyOf(word));
  if (characters.length < SHORTEST) return undefined;
  if (FAMILY_NAMES.has(characters[0]!) && characters.length <= LONGEST_PERSON) return "probably a person's name";
  return characters.every((character) => SPELLING.has(character)) ? FOREIGN_NAME : undefined;
}
