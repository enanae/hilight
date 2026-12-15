/**
 * Likely personal names in a Chinese book, to offer the reader as joins.
 * Names are not in the analyser's dictionary, so 骆闻舟 comes out as 骆, 闻,
 * 舟. A candidate is a surname followed directly by:
 *
 * - one or two words that are single Han characters (骆 闻 舟, 费 渡), or
 * - exactly one two-character dictionary word (肖 + 海洋, 何 + 忠义).
 *
 * The character after the surname may not be a function character (的, 了,
 * 是 ...) or a title (骆队, 费总, 王老师: a surname with a title is not
 * offered), and a surname right after a number or 这, 那 is a measure word
 * (一张照片, 那段时间, 第3章). Whether one or two characters follow is
 * decided over the whole book: the three-character form wins when it occurs
 * at least half as often as the two characters with no single character
 * after them (骆闻舟 over 骆闻; 费渡 over 费渡笑). Only the commonest third
 * character competes, unless the two characters almost never stand alone,
 * as in two names that share them (周怀瑾, 周怀信); and the three-character
 * form loses when the two characters without it are at least twice as
 * common (王五 20 times, 王五笑 5 of them). Only candidates seen at
 * least `minCount` times are kept. Dropped are place names (ending in 城,
 * 区 ...) and a candidate that mostly occurs inside or overlapping another
 * (闻舟 inside 骆闻舟). A token that is not a word (punctuation, a space)
 * ends a candidate. Some of what this finds is still not a name, so the
 * reader confirms each one (spike 8.3).
 */
import type { Token } from './tokenizer';

export interface NameCandidate {
  text: string;
  /** Occurrences in the book. */
  count: number;
  /** About 20 characters of text around one occurrence, the candidate in the middle. */
  sample: string;
}

/** The single-character surnames of the 百家姓, plus 肖. */
const BAIJIAXING =
  '赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马' +
  '苗凤花方俞任袁柳酆鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝邬安常乐于时傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛' +
  '汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏' +
  '蔡田樊胡凌霍虞万支柯昝管卢莫经房裘缪干解应宗丁宣贲邓郁单杭洪包诸左石崔吉钮龚程嵇邢滑裴陆荣翁荀羊於惠甄' +
  '曲家封芮羿储靳汲邴糜松井段富巫乌焦巴弓牧隗山谷车侯宓蓬全郗班仰秋仲伊宫宁仇栾暴甘钭厉戎祖武符刘景詹束龙' +
  '叶幸司韶郜黎蓟薄印宿白怀蒲邰从鄂索咸籍赖卓蔺屠蒙池乔阴胥能苍双闻莘党翟谭贡劳逄姬申扶堵冉宰郦雍卻璩桑桂' +
  '濮牛寿通边扈燕冀郏浦尚农温别庄晏柴瞿阎充慕连茹习宦艾鱼容向古易慎戈廖庾终暨居衡步都耿满弘匡国文寇广禄阙' +
  '东欧殳沃利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚那简饶空曾毋沙乜养鞠须丰巢关蒯相查后荆红游竺权逯盖益桓公晋楚' +
  '闫法汝鄢涂钦岳帅缑亢况郈有琴商牟佘佴墨哈谯笪年爱阳佟肖';

/**
 * Surname characters that, at the start of a candidate, are far more often
 * an ordinary word than a surname. The first row came out as non-names in
 * chapters 1 to 30 of 默读 (那辆, 和他, 从兜, 能看见, 有良, 车停, 花市, 东区,
 * 双鞋, 后面的, 连二, 景西街, 怀信); the rest are common words whose surname
 * use is rare. Common surnames that are also words (王 张 黄 高 金 方 白 马 于
 * 叶) are kept: in that book they start names, or rules below catch the rest.
 * The last row came out as non-names in the whole book (暴跳, 仰面, 路段,
 * 包小包, 强行, 堵截).
 */
const NOT_SURNAMES =
  '那和从能有车花东双后连景怀都时' +
  '向等成明文万安常乐平元国关相公红空年爱阳云水山家全宁古易步居满广利师简冷沙须查游权盖益法干应解单宗左计' +
  '别终通尚富秋宫印宿习容越隆融养甘武幸司屠池苍党劳申扶边农充衡弘禄晋楚汝钦帅况琴商墨哈慎' +
  '暴仰路包强堵';

const SURNAMES = new Set(Array.from(BAIJIAXING).filter((c) => !NOT_SURNAMES.includes(c)));

/** Two-character surnames; a name with one has three or four characters (欧阳雪, 诸葛子瑜). */
const DOUBLE_SURNAMES = new Set([
  '万俟', '司马', '上官', '欧阳', '夏侯', '诸葛', '闻人', '东方', '赫连', '皇甫', '尉迟', '公羊', '澹台', '公冶',
  '宗政', '濮阳', '淳于', '单于', '太叔', '申屠', '公孙', '仲孙', '轩辕', '令狐', '钟离', '宇文', '长孙', '慕容',
  '鲜于', '闾丘', '司徒', '司空', '亓官', '司寇', '端木', '呼延', '南宫', '西门', '东郭', '百里', '拓跋', '独孤',
]);

/** Characters that do not begin a given name: grammar words, pronouns and the like. */
const FUNCTION_CHARS =
  '的了是在不一这那说也都就和与又还把被让给对从到会能要为很更最只才再已将向跟却着过吗呢吧啊呀嘛哦么' +
  '他她它我你们个地得而及或但并等于以之所其此去来上下里中没便刚正仍先后每各些啦哪谁什怎几两';

/** Characters that do not end a three-character name. */
const PARTICLES = '的了着过们吗呢吧啊呀么地得和与说是在也都就又还却把被让给对从到向跟将上下里一二三四五六七八九十';

/** Titles and kin terms after a surname (骆队, 张局, 费总, 何母, 赵家), also as the first character of a word (队长, 老师, 律师). */
const TITLE_CHARS = '队局总母父妈爸哥姐妹弟叔姨婶伯爷奶婆嫂家氏某副老警律医董师公兄主院所处科府';
const TITLE_WORDS = new Set([
  '先生', '女士', '小姐', '同学', '阿姨', '太太', '夫人', '同志', '书记', '经理', '教授', '大夫', '少爷', '大爷',
  '大妈', '大姐', '大哥', '姐姐', '哥哥', '妹妹', '弟弟', '叔叔', '奶奶', '爷爷', '妈妈', '爸爸', '同事', '一家',
  '助理', '秘书',
]);

/** A surname right after one of these is a measure word or a chapter number: 一张, 那段, 第3章. */
const COUNTED = /[0-9０-９一二三四五六七八九十百千万几两半这那每哪第某]$/u;
/** The last character of a place name: 燕城, 东区, 景西街. */
const PLACE_ENDINGS = '城市区街路省县镇村巷楼河';

const HAN = /^\p{Script=Han}+$/u;
const SAMPLE_LENGTH = 20;
/** A candidate is dropped when another inside or overlapping it has at least this share of its count. */
const SAME_SHARE = 0.8;
/** Two characters stand alone seldom when at most 1 in this many of their occurrences has no single character after it. */
const SELDOM_ALONE = 10;
/** A three-character form is not taken when the two characters without it are at least this many times as common. */
const OUTWEIGHED = 2;

const isWord = (token: Token | undefined): token is Token => token?.isWord === true;
const isHan = (token: Token, length: number): boolean => token.text.length === length && HAN.test(token.text);
const opensName = (char: string): boolean => !FUNCTION_CHARS.includes(char) && !TITLE_CHARS.includes(char);

interface Place {
  /** The block's whole text. */
  text: string;
  /** Where the candidate starts in it. */
  at: number;
}

/** Likely names in a book, most frequent first. `blocks` are the tokens of each block of text, after the reader's corrections. */
export function findNames(blocks: Iterable<Token[]>, minCount = 5): NameCandidate[] {
  const counter = new NameCounter();
  for (const tokens of blocks) counter.add(tokens);
  return counter.names(minCount);
}

/** findNames in steps, for a book read one section at a time: add each block's tokens, then ask for the names. */
export class NameCounter {
  // Surname + one character: how often, and how often each single character followed it.
  private readonly short = new Map<string, number>();
  private readonly thirds = new Map<string, Map<string, number>>();
  private readonly followed = new Map<string, number>();
  // Surname + a two-character word.
  private readonly withWord = new Map<string, number>();
  private readonly places = new Map<string, Place>();

  add(tokens: Token[]): void {
    let blockText: string | null = null;
    let offset = 0;
    const note = (key: string, at: number): void => {
      if (this.places.has(key)) return;
      blockText ??= tokens.map((t) => t.text).join('');
      this.places.set(key, { text: blockText, at });
    };
    for (let i = 0; i < tokens.length; offset += tokens[i]!.text.length, i++) {
      const token = tokens[i]!;
      if (!token.isWord || (i > 0 && COUNTED.test(tokens[i - 1]!.text))) continue;
      let surname: string;
      let next = i + 1;
      const after = tokens[next];
      if (DOUBLE_SURNAMES.has(token.text)) {
        surname = token.text;
      } else if (isWord(after) && DOUBLE_SURNAMES.has(token.text + after.text)) {
        surname = token.text + after.text;
        next++;
      } else if (SURNAMES.has(token.text)) {
        surname = token.text;
      } else {
        continue;
      }
      const first = tokens[next];
      if (!isWord(first) || !opensName(first.text[0]!) || first.text === surname) continue;
      if (isHan(first, 1)) {
        const two = surname + first.text;
        bump(this.short, two);
        note(two, offset);
        const second = tokens[next + 1];
        if (isWord(second) && isHan(second, 1)) {
          bump(this.followed, two);
          if (!PARTICLES.includes(second.text)) {
            let counts = this.thirds.get(two);
            if (!counts) this.thirds.set(two, (counts = new Map()));
            bump(counts, second.text);
            note(two + second.text, offset);
          }
        }
      } else if (isHan(first, 2) && !TITLE_WORDS.has(first.text)) {
        const name = surname + first.text;
        bump(this.withWord, name);
        note(name, offset);
      }
    }
  }

  /** The candidates seen at least `minCount` times, most frequent first. */
  names(minCount = 5): NameCandidate[] {
    const counts = new Map(this.withWord);
    const add = (text: string, count: number) => counts.set(text, (counts.get(text) ?? 0) + count);
    for (const [two, total] of this.short) {
      // How often the two characters stand alone, with no single character after them.
      const alone = total - (this.followed.get(two) ?? 0);
      const thirds = [...(this.thirds.get(two) ?? [])].sort(([, m], [, n]) => n - m);
      // Only the commonest third competes, unless the two characters seldom stand alone (周怀瑾 and 周怀信).
      const seldomAlone = alone * SELDOM_ALONE <= total;
      let taken = thirds.filter(([, count], i) => count * 2 >= alone && (i === 0 || seldomAlone));
      let rest = total - taken.reduce((sum, [, count]) => sum + count, 0);
      // A name followed by a verb (王五笑) is rarer than the name without it.
      const outweighed = taken.filter(([, count]) => rest >= count * OUTWEIGHED);
      taken = taken.filter((third) => !outweighed.includes(third));
      rest += outweighed.reduce((sum, [, count]) => sum + count, 0);
      for (const [third, count] of taken) add(two + third, count);
      add(two, rest);
    }
    const kept = [...counts].filter(([text, count]) => count >= minCount && !PLACE_ENDINGS.includes(text.at(-1)!));
    return kept
      .filter(([text, count]) => !kept.some(([other, n]) => other !== text && n >= count * SAME_SHARE && overlaps(text, other)))
      .sort(([a, m], [b, n]) => n - m || (a < b ? -1 : a > b ? 1 : 0))
      .map(([text, count]) => ({ text, count, sample: sampleOf(this.places.get(text), text.length) }));
  }
}

const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);

/** Whether `other` contains `text`, or one ends with what the other begins with (韦尔霍, 霍文斯). */
function overlaps(text: string, other: string): boolean {
  if (other.length > text.length && other.includes(text)) return true;
  for (let n = 1; n < Math.min(text.length, other.length); n++) {
    if (text.endsWith(other.slice(0, n)) || other.endsWith(text.slice(0, n))) return true;
  }
  return false;
}

/** About SAMPLE_LENGTH characters of the block around the candidate, with … where the block was cut. */
function sampleOf(place: Place | undefined, length: number): string {
  if (!place) return '';
  const { text, at } = place;
  const start = Math.max(0, Math.min(at - Math.floor((SAMPLE_LENGTH - length) / 2), text.length - SAMPLE_LENGTH));
  const end = Math.min(text.length, start + SAMPLE_LENGTH);
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}
