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
  起来: { result: 'up; starts to; together (加起来 add up)', can: 'get up; manage it' },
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
  見: '见', 開: '开', 錯: '错', 壞: '坏', 飽: '饱', 著: '着', 動: '动', 來: '来', 進: '进', 過: '过',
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
const IN_TWO = new Set(['懂', '见', '見', '到', '完', '掉', '错', '錯', '死', '坏', '壞', '饱', '飽', '醒', '光']);

/** Between a verb and its complement: 得 "can", 不 "can't". */
const POTENTIAL: Record<string, string> = { 得: 'can', 不: "can't" };

const startsVerb = (gloss: string | undefined) => gloss !== undefined && /^(\([^)]*\) )?to /u.test(gloss);

/** Whether a one-character head is a verb by its commonest reading in the single-character table. */
function isVerbCharacter(entry: HanziEntry | undefined): boolean {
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

/** What one of chineseEndings' pieces adds ("不懂/ZH": can't understand). */
export function chineseEndingMeaning(form: string): string | null {
  const potential = POTENTIAL[form[0]!];
  const rest = form.slice(1);
  if (potential && COMPLEMENTS.get(rest)?.can) return `${potential} ${COMPLEMENTS.get(rest)!.can}`;
  return COMPLEMENTS.get(form)?.result ?? null;
}
