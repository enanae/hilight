/**
 * What the ending of a Chinese verb adds, for the word panel's row, as japanese-endings.ts does for Japanese (17 Dec
 * 2026). CC-CEDICT has many verbs with their result or direction as one word (看見, 找到, 拿出來, 看不懂,
 * 說得過去), and the definition alone does not show the grammar inside: -見 "perceived", -不懂 "can't understand".
 * The judges missed these in modern text (嚇死, 上不去, 說得過去); the forms split into separate words are marked by
 * the grammar patterns instead.
 *
 * Only a verb with a verb before its ending is read this way: for a result or direction, the word's first definition
 * must start with "to" (過去 "the past" and 以上 "above" are left alone); for a form with 得 or 不 between, the shape is
 * enough. A one-character head must be a verb in the single-character table. Words whose sense is
 * not the sum of their parts (看不起 "to look down on", 對不起 "sorry") are listed apart.
 */
import { doubledEnding } from '../doubled-words';
import type { HanziEntry, HanziTable } from './hanzi-entries';

/** A result or direction after a verb: what it adds, and, after 得 or 不, what one can or can't do. */
interface Complement {
  result?: string;
  can?: string;
}

/** By simplified form; traditional forms point to the same entry (see COMPLEMENTS). */
const SIMPLIFIED: Record<string, Complement> = {
  懂: { result: 'understood', can: 'understand' },
  见: { result: 'perceived (seen, heard)', can: 'see or hear it' },
  到: { result: 'reached; managed to', can: 'manage to; reach' },
  完: { result: 'finished', can: 'finish' },
  好: { result: 'done properly, ready', can: 'do it well' },
  住: { result: 'firmly, in place', can: 'hold, keep in place' },
  掉: { result: 'away, off, gone', can: 'get rid of' },
  走: { result: 'away', can: 'take or get away' },
  开: { result: 'open, apart, away', can: 'open; get away' },
  清楚: { result: 'clearly', can: 'make out clearly' },
  错: { result: 'wrongly, by mistake' },
  死: { result: 'to death; extremely' },
  坏: { result: 'broken, ruined' },
  透: { result: 'through, thoroughly' },
  饱: { result: 'full (of food)', can: 'eat one\'s fill' },
  醒: { result: 'awake', can: 'wake up' },
  光: { result: 'all used up' },
  破: { result: 'broken, through', can: 'break it' },
  烂: { result: 'to pieces, ruined' },
  倒: { result: 'over, down', can: 'knock it over' },
  稳: { result: 'steady, firmly', can: 'keep steady' },
  晕: { result: 'until dizzy or knocked out' },
  扁: { result: 'flat' },
  紧: { result: 'tight' },
  翻: { result: 'over, upside down', can: 'turn it over' },
  碎: { result: 'to pieces' },
  断: { result: 'off, broken off', can: 'break it off' },
  满: { result: 'full' },
  成: { result: 'into, as', can: 'get it done' },
  干净: { result: 'clean', can: 'get it clean' },
  明白: { result: 'clearly, understood', can: 'figure out' },
  着: { can: 'succeed in it (睡不着 can\'t fall asleep)' },
  了: { can: 'manage it, be able to' },
  动: { result: 'moving', can: 'move it' },
  来: { result: 'toward here', can: 'come' },
  去: { result: 'away (from here)', can: 'go' },
  上: { result: 'up; on; reached', can: 'get up; reach' },
  下: { result: 'down; off', can: 'get down; fit in' },
  进: { result: 'in', can: 'get in' },
  出: { result: 'out', can: 'get out; come up with' },
  回: { result: 'back', can: 'get back' },
  过: { result: 'over, across; past', can: 'get past; beat' },
  起: { result: 'up', can: 'afford; stand up to it' },
  起来: { result: 'up; starts to; together (加起来 add up); comes back to mind (想起来 recall)', can: 'get up; manage it' },
  上来: { result: 'up (toward here)', can: 'come up' },
  上去: { result: 'up (away from here)', can: 'go up' },
  下来: { result: 'down (toward here); and it stays', can: 'come down; manage it' },
  下去: { result: 'down (away from here); goes on doing', can: 'go on' },
  进来: { result: 'in (toward here)', can: 'come in' },
  进去: { result: 'in (away from here)', can: 'go in' },
  出来: { result: 'out (toward here)', can: 'come out; tell, make out' },
  出去: { result: 'out (away from here)', can: 'go out' },
  回来: { result: 'back (here)', can: 'come back' },
  回去: { result: 'back (there)', can: 'go back' },
  过来: { result: 'over (toward here)', can: 'come over; manage it' },
  过去: { result: 'over (away from here)', can: 'get over, get by' },
};

/** Traditional forms of the complements above. */
const TRADITIONAL: Record<string, string> = {
  見: '见', 開: '开', 穩: '稳', 暈: '晕', 緊: '紧', 斷: '断', 滿: '满', 乾淨: '干净', 爛: '烂', 錯: '错', 壞: '坏', 飽: '饱', 著: '着', 動: '动', 來: '来', 進: '进', 過: '过',
  起來: '起来', 上來: '上来', 下來: '下来', 進來: '进来', 進去: '进去', 出來: '出来', 回來: '回来', 過來: '过来', 過去: '过去',
};

const COMPLEMENTS: ReadonlyMap<string, Complement> = new Map([
  ...Object.entries(SIMPLIFIED),
  ...Object.entries(TRADITIONAL).map(([traditional, simplified]) => [traditional, SIMPLIFIED[simplified]!] as const),
]);

/** Words whose sense is not their parts', in both scripts. */
const OWN_SENSE = new Set([
  '看不起', '对不起', '對不起', '了不起', '来不及', '來不及', '来得及', '來得及', '怪不得', '舍不得', '捨不得', '不得了',
  '受不了', '说不定', '說不定', '差不多', '靠不住', '想不到', '料不到', '恨不得', '巴不得', '免不了', '少不了', '忍不住',
  '禁不住', '不见得', '不見得', '吃不消', '划不来', '劃不來', '合得来', '合得來', '用不着', '用不著', '要不得', '算不了',
  '过意不去', '過意不去', '犯不上', '犯不着', '犯不著', '沾光', '交错', '交錯', '怕死', '遭到', '受到',
]);

/**
 * The endings a two-character word is read with. Directions and the softer results are often a second verb of the same
 * sense in a two-character word (居住 "to reside", 行走 "to walk", 演出 "to perform", 用來 "used for"), so they count
 * only in longer words (拿出來, 站起來).
 */
const IN_TWO = new Set(['懂', '见', '見', '到', '完', '掉', '错', '錯', '死', '坏', '壞', '饱', '飽', '醒', '光', '破', '烂', '爛']);

/** Between a verb and its complement: 得 "can", 不 "can't". */
const POTENTIAL: Record<string, string> = { 得: 'can', 不: "can't" };

const startsVerb = (gloss: string | undefined) => gloss !== undefined && /^(\([^)]*\) )?to /u.test(gloss);

/** Whether a one-character head is a verb by its commonest reading in the single-character table. */
export function isVerbCharacter(entry: HanziEntry | undefined): boolean {
  const first = entry?.gloss.split('\n')[0]?.split('\t')[1];
  return startsVerb(first);
}

/** Whether `head` can be the verb before an ending: any head of two characters or more, or a one-character verb. */
function isVerbHead(head: string, table: HanziTable | undefined): boolean {
  if (head.length === 0) return false;
  return [...head].length > 1 || table === undefined || isVerbCharacter(table.get(head));
}

/**
 * The ending of a one-word Chinese verb, as "form/ZH" for Token.endings ("不懂/ZH" in 看不懂, "见/ZH" in 看见), or none.
 * `gloss` is the word's own CC-CEDICT gloss.
 */
export function chineseEndings(text: string, gloss: string | undefined, table?: HanziTable): string[] {
  const characters = [...text];
  if (characters.length < 2 || OWN_SENSE.has(text)) return [];
  // CC-CEDICT words a potential form by what it says ("unable to understand", "passable"), not always with "to".
  const isVerb = startsVerb(gloss);
  // The longest ending first: 拿出來 is 拿 + 出來, not 拿出 + 來.
  for (let length = Math.min(2, characters.length - 1); length >= 1; length--) {
    const ending = characters.slice(-length).join('');
    const complement = COMPLEMENTS.get(ending);
    if (!complement) continue;
    const before = characters.slice(0, -length);
    const middle = before.at(-1)!;
    if (POTENTIAL[middle] && complement.can && before.length >= 2 && isVerbHead(before.slice(0, -1).join(''), table)) {
      return [`${middle}${ending}/ZH`];
    }
    const counts = characters.length > 2 || IN_TWO.has(ending);
    if (isVerb && counts && complement.result && isVerbHead(before.join(''), table)) return [`${ending}/ZH`];
  }
  return [];
}

/**
 * Results and directions that, printed as a word of their own right after a verb, are not read as its ending: the aspect
 * words 過 (has done), 着 (is doing) and 了, and 來/去, which after a verb also means "comes to do" or "goes to do".
 */
const NOT_SPLIT = new Set(['过', '過', '着', '著', '了', '来', '來', '去']);

/**
 * Words whose dictionary first reading is a verb but that before a result word are something else: 有 and 是 (有好有壞),
 * modal verbs (需要好好, 能), and adverbs whose rarer reading is a verb (更好 "better", 云).
 */
const NOT_HEAD = new Set(['有', '是', '更', '云', '要', '需要', '會', '会', '能', '可以', '應該', '应该', '想要', '得', '沒有', '没有', '像', '叫', '讓', '让', '使']);

/**
 * The ending a verb printed apart from its result or direction is read with (17 Dec 2026): 吃 下, 量 好, 抓 住, 看 不 到.
 * The analyser cuts these into separate words, and a third of the Chinese misses in modern stories were such pairs:
 * each pattern listed the verbs it knew, so every verb it did not know was missed. Any verb now takes any result or
 * direction after it. `head` is the verb's text and gloss; `next` and `after` the words right after it, or null where
 * punctuation or a space comes first. Returns the ending as "form/ZH" for Token.endings, or null.
 */
export function splitEnding(head: { text: string; gloss?: string }, next: string | null, after: string | null, table?: HanziTable): string | null {
  if (next === null) return null;
  const isVerb = [...head.text].length === 1 ? table !== undefined && isVerbCharacter(table.get(head.text)) : startsVerb(head.gloss);
  if (!isVerb || NOT_HEAD.has(head.text) || OWN_SENSE.has(head.text + next) || head.text.includes([...next][0]!)) return null;
  if (POTENTIAL[next] && after !== null && COMPLEMENTS.get(after)?.can && !OWN_SENSE.has(head.text + next + after)) return `${next}${after}/ZH`;
  // 不到 or 得到 cut as one word after the verb: 看 不到.
  const [first, ...rest] = [...next];
  if (first && POTENTIAL[first] && COMPLEMENTS.get(rest.join(''))?.can && !OWN_SENSE.has(head.text + next)) return `${next}/ZH`;
  if (NOT_SPLIT.has(next)) return null;
  return COMPLEMENTS.get(next)?.result ? `${next}/ZH` : null;
}

/**
 * Aspect words right after a verb (18 Dec 2026, Ane: what changes the word next to it belongs in that word's row, as
 * Korean particles do): 吃了 "did eat", 站着 "standing", 去过 "has been".
 */
const ASPECT: Record<string, string> = {
  了: 'done: did, has done',
  着: 'is doing; in that state',
  著: 'is doing; in that state',
  过: 'has done before, has ever',
  過: 'has done before, has ever',
};

/** One-character verbs, and verbs with their object, that 一 before makes one quick move: 一摆手, 一愣. */
const QUICK_MOVES = new Set([
  ...'愣怔笑摆擺挥揮拍拉推抬指抿咬跺踢震惊驚抖歪扭甩伸缩縮皱皺眯瞇瞪瞥瞅扫掃摸按抓扯拽扔丢丟撇扬揚叹嘆吼喊怒慌闪閃碰撞晃转轉摊攤耸聳弯彎跪躺扑撲拧擰捏掐揉吸吹想挑拂戳敲踩蹬扶搂摟抱亮僵',
  ...['点头', '點頭', '摆手', '擺手', '挥手', '揮手', '抿嘴', '跺脚', '跺腳', '咬牙', '皱眉', '皺眉', '摇头', '搖頭', '低头', '低頭',
    '侧身', '側身', '摊手', '攤手', '耸肩', '聳肩', '瞪眼', '抬手', '扬手', '揚手', '拍手', '弯腰', '彎腰', '叹气', '嘆氣', '挑眉',
    '撇嘴', '歪头', '歪頭', '转头', '轉頭', '扭头', '扭頭', '抬眼', '闭眼', '閉眼', '眯眼', '瞇眼', '回神', '愣神', '拍桌子', '抬腿',
    '伸手', '招手', '甩手', '顿住', '頓住', '怔住', '愣住'],
]);

/** One-character verbs said twice for "a little, give it a go": 问问, 聊聊 (not 等等 "and so on", nor names). */
export const SAID_TWICE = new Set([...'问問聊看想试試走说說听聽谈談找玩歇坐摸尝嘗洗帮幫学學练練查讲講算揉敲逛转轉笑动動']);

/** The ending form for 一 before a quick move (一摆手): shown before the verb, not after. */
export const QUICK_MOVE_FORM = '一…';

/**
 * 过 before a body part is the direction "over" (转 过 头 "turned his head over"), not "has done before"; the form
 * marks it apart from the aspect word, which is spelled the same.
 */
const OVER_FORM = '+';
const BODY_PARTS = new Set([...'头頭身脸臉']);
const turnsOver = (after: readonly (string | null)[]): boolean => (after[0] === '过' || after[0] === '過') && BODY_PARTS.has(after[1] ?? '');

/**
 * Describing words said twice for "very, vividly" (慢慢, 好好, 轻轻): a curated list, since many doubled characters are
 * words of their own whose sense is not the single character's (往往 "often", 刚刚 "just now", 偷偷 "secretly").
 */
const DESCRIBING_TWICE = new Set([...'慢快好早大高红紅轻輕远遠静靜满滿亮白黑长長深细細小暖热熱冷软軟甜香胖瘦圆圓弯彎直短厚薄']);

const NUMERALS = new Set([...'一二三四五六七八九十百千万萬两兩']);

/** Nouns said twice for "every": 天天 every day, 人人 everyone. */
const EVERY_TWICE = new Set([...'天人家年月日处處事样樣']);

/**
 * What a one-word doubled form is (doubled-words.ts), as an ending for Token.endings, or null: 看看 and 走走 "have a look,
 * take a walk", from a listed verb; 慢慢 "slowly", from a listed describing word; 天天 "every day"; 高高兴兴 (AABB) from
 * 高兴 "very happy", 说说笑笑 "talking and laughing" over and over; 研究研究 (ABAB) "look into it a little". `gloss` is
 * the word's own gloss: one that starts with "to" is a verb's.
 */
export function doubledWord(text: string, gloss: string | undefined, listed: (word: string) => boolean = () => true): string | null {
  const c = [...text];
  if (c.length === 2 && c[0] === c[1]) {
    const one = c[0]!;
    if (SAID_TWICE.has(one)) return doubledEnding(one, 'V');
    if (DESCRIBING_TWICE.has(one)) return doubledEnding(one, 'A');
    if (EVERY_TWICE.has(one)) return doubledEnding(one, 'E');
    return null;
  }
  // Numbers said twice are a word of their own: 三三两两 "in twos and threes". So is AABB with no word AB: 大大咧咧.
  if (c.length !== 4 || c.some((one) => NUMERALS.has(one)) || !listed(c[0]! + c[2]!)) return null;
  const verb = startsVerb(gloss);
  if (c[0] === c[1] && c[2] === c[3] && c[0] !== c[2]) return doubledEnding(c[0]! + c[2]!, verb ? 'R' : 'A');
  if (c[0] === c[2] && c[1] === c[3] && c[0] !== c[1]) return doubledEnding(c[0]! + c[1]!, verb ? 'V' : 'A');
  return null;
}

/**
 * The endings a verb takes from the words printed around it: a result or direction (splitEnding), then 了, 着 or 过
 * after that; 一 before a quick move; the verb said twice. `before` is the word right before the verb, `after` the
 * words after it, null where punctuation comes first. Returns "form/ZH" pieces for Token.endings, and how many of the
 * words after the verb they stand for (看 不 到 了: 3), so that those are not read as verbs of their own.
 */
export function aroundEndings(head: { text: string; gloss?: string }, before: string | null, after: readonly (string | null)[], table?: HanziTable): { endings: string[]; covered: number } {
  const endings: string[] = [];
  if (before === '一' && QUICK_MOVES.has(head.text)) endings.push(`${QUICK_MOVE_FORM}/ZH`);
  // Said twice, not three times (早早早 "morning, morning!", 好好好 "OK, OK"), and not the second of a pair.
  const twice = after[0] === head.text && after[1] !== head.text && before !== head.text;
  // A describing word said twice, cut in two: 慢 慢 "slowly".
  if (twice && DESCRIBING_TWICE.has(head.text)) return { endings: [...endings, doubledEnding(head.text, 'A')], covered: 1 };
  // A verb of two characters said twice: 研究 研究 "look into it a little"; CC-CEDICT gives 研究 "research; a study; to
  // research", so any "to" counts. Not a verb with its result or direction (坐下 坐下! "sit down, sit down!").
  const characters = [...head.text];
  if (twice && characters.length === 2 && /(^|; )to /u.test(head.gloss ?? '') && !COMPLEMENTS.has(characters[1]!)) return { endings: [...endings, doubledEnding(head.text, 'V')], covered: 1 };
  const isVerb = [...head.text].length === 1 ? table !== undefined && isVerbCharacter(table.get(head.text)) : startsVerb(head.gloss);
  if (!isVerb || NOT_HEAD.has(head.text)) return { endings, covered: 0 };
  let at = 0;
  if (twice && SAID_TWICE.has(head.text)) {
    // 问 问 "ask a little".
    endings.push(doubledEnding(head.text, 'V'));
    at = 1;
  } else if (
    (after[0] === '一' || after[0] === '了') &&
    after[1] === head.text &&
    characters.length === 1 &&
    // Not 一抽一抽 "in jerks, again and again", nor 完了完了 "it's over, it's over!".
    before !== '一' &&
    !(after[0] === '了' && after[2] === '了')
  ) {
    // 想 一 想 "think a little"; 笑 了 笑 "gave a little smile", whose 了 says it is done.
    endings.push(doubledEnding(head.text, 'V'));
    if (after[0] === '了') endings.push('了/ZH');
    return { endings, covered: 2 };
  } else if (turnsOver(after)) {
    endings.push(`${OVER_FORM}${after[0]}/ZH`);
    at = 1;
  } else if (!(after[0] === after[1] && SAID_TWICE.has(after[0] ?? ''))) {
    // Not 去 走走: 走 said twice is a verb of its own, not 去's direction.
    const result = splitEnding(head, after[0] ?? null, after[1] ?? null, table);
    if (result) {
      endings.push(result);
      // 看 不 到 is three words, 看 不到 and 吃 下 two.
      at = POTENTIAL[after[0]!] ? 2 : 1;
    }
  }
  if (aspectAt(after, at)) {
    endings.push(`${after[at]}/ZH`);
    at++;
    // 伸 了 过来 "reached over": a direction may follow 了 when no result came before it.
    const direction = at === 1 && !POTENTIAL[after[at] ?? ''] ? splitEnding(head, after[at] ?? null, after[at + 1] ?? null, table) : null;
    if (direction) {
      endings.push(direction);
      at++;
    }
  }
  return { endings, covered: at };
}

/**
 * Whether after[at] is 了, 着 or 过 said of the verb. 了 at the end of a clause (吃了。) says the news "now" as much as
 * "done", and its own grammar mark tells that, so it is left to the mark.
 */
export function aspectAt(after: readonly (string | null)[], at: number): boolean {
  const word = after[at];
  if (!word || !ASPECT[word]) return false;
  return !(word === '了' && after[at + 1] === null);
}

/** What one of chineseEndings' pieces adds ("不懂/ZH": can't understand). */
export function chineseEndingMeaning(form: string): string | null {
  if (form === QUICK_MOVE_FORM) return 'one quick move; as soon as';
  if (form.startsWith('=')) return 'said twice: a little, give it a go';
  if (form.startsWith(OVER_FORM)) return COMPLEMENTS.get('过')?.result ?? null;
  if (ASPECT[form]) return ASPECT[form];
  const potential = POTENTIAL[form[0]!];
  const rest = form.slice(1);
  if (potential && COMPLEMENTS.get(rest)?.can) return `${potential} ${COMPLEMENTS.get(rest)!.can}`;
  return COMPLEMENTS.get(form)?.result ?? null;
}
