/**
 * Which character encoding a text or subtitle file uses. Most files are UTF-8 today, but many books and subtitles
 * passed around for years are in an older encoding of their language: Shift_JIS for Japanese (all of Aozora Bunko),
 * GBK or Big5 for Chinese, EUC-KR for Korean, Windows-1251 or KOI8-R for Russian, Windows-1256 for Arabic, TIS-620
 * for Thai, and the Windows code pages of Central Europe, Turkey and Vietnam. Read with the wrong one, the text comes
 * out as symbols ("Ïðèâåò" for "Привет").
 *
 * Each candidate encoding reads a sample of the file; the one whose text is made most of the letters each language
 * really uses most (and least of symbols, stray marks and mixed-up capitals) wins.
 */
import TRADITIONAL_PAIRS from '../text/simplified-table';

/** The older encodings tried, most widely used first: a tie goes to the earlier one. */
const LEGACY_ENCODINGS = [
  'windows-1252',
  'windows-1250',
  'iso-8859-2',
  'windows-1251',
  'koi8-r',
  'iso-8859-5',
  'windows-1254',
  'windows-1256',
  'iso-8859-6',
  'windows-1258',
  'windows-874',
  'windows-1257',
  'shift_jis',
  'euc-jp',
  'gbk',
  'big5',
  'euc-kr',
  'utf-16le',
  'utf-16be',
  'macintosh',
] as const;

/** Encodings of two or more bytes a character: a few characters they cannot read do not rule them out. */
const MULTI_BYTE = new Set(['shift_jis', 'euc-jp', 'gbk', 'big5', 'euc-kr']);

/** How much of a file is read to choose its encoding. */
const SAMPLE_BYTES = 64 * 1024;

/** Letters and marks the supported Latin-script languages use (Spanish to Vietnamese), apart from a-z. */
const LATIN_LETTERS =
  'àáâãäåæçèéêëìíîïñòóôõöøùúûüÿœßąćęłńśźżčďěňřšťůžőűğışăđơưÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜŸŒĄĆĘŁŃŚŹŻČĎĚŇŘŠŤŮŽŐŰĞİŞĂĐƠƯ';

/** About 500 of the most used Chinese characters (Simplified); their Traditional forms are added below. */
const COMMON_HAN_SIMPLIFIED =
  '的一是不了人我在有他这中大来上国个到说们为子和你地出道也时年得就那要下以生会自着去之过家学对可她里后小么心多天而能好都然没日于起还发成事只作当想看文无开手十用主行方又如前所本见经头面公同三已老从动两长知民样现分将外但身些与高意进把法此实回二理美点月明其种声全工己话儿者向情部正名定女问力机给等几很业最间新什打便位因重被走电四第门相次东政海口使教西再平真听世气信北少关并内加化由却代军产入先山五太水万市眼体别处总才场师书比住员九笑性通目华报立马命张活难神数件安表原车白应路期叫死常提感金何更反合放做系计或司利受光王果亲界及今京务制解各任至清物台象记边共风战干接它许八特觉望直服毛林题建南度统色字请交爱让认算论百吃义科怎元社术结六功指思非流每青管夫连远资队跟带花快条院变联言权往展该领传近留红治决周保达办运武半候七必城父强步完革深区即求品士转量空甚众技轻程告江语英基派满式李息写呢识极令黄德收脸钱党倒未持取设始版双历越史商千片容研像找友孩站广改议形委早房音火际则首单据导影失拿网香似斯专石若兵弟谁校读志飞观争究包组造落视济喜离虽坏兴急根';

/** About 500 of the most used Hangul syllables, counted in stories and in web pages. */
const COMMON_HANGUL =
  '어요는그이을고가아에들다지나니를리은의하마서했었기게라있로시해습자위도한사무머야부녀주할만말와레았수날때물으것스바내소오집버러여대래보일우심구거너려네모노선저과단생작불계안갔베난새셨진즈달되번않키께면없제람질처닭동두식상돌음누였행정엄개느세장더르역남났살당신속렸출문데좋타운까침히귀돈걸완배토글전먹른길며왔큰인각떠치익씨빠많중꿀비책늘벌린름화케죠피쳤잘독잠힘찾알학교읽복카벨외곳못차웠결드매함후님졌든같금조줘워칼갈올끼항답밀방입밖파따져미던깨실앉털잡친테프울랑열겠줄루혼왜냐렇강공성넣겨뭐손톰터밤곤받랐농쳐봤얘용담준틴걀팡발망직산간떻놀또떤옆란악혜락추뜨분디천유싶법팔웃적긴막뒤칸녁멈염포봐건앗원점초록명멀목림채몇랍풀짚늦뭇옛태병렌뜻빨줬년경크맛슨틱런렀언먼픈휴짓잎높쓰확땅볼관숲릴골숨표꼭창코엇슬눈향얼딸통씀삶렴군빛됐탁몰냈밭설득임끝축승례헤섯삼특력찍듣접움갑객편색뛰민곡욕잃덩약놓곧떨꺼붕착될족영트국북예술품페등현환연체호료양회업반종잔재필김메플백판징평애립된황최검권클변솔욱론감절능증별블';

function commonSet(): Set<string> {
  const set = new Set([...LATIN_LETTERS, ...COMMON_HAN_SIMPLIFIED, ...COMMON_HANGUL]);
  // The Traditional forms of the common characters (the table holds pairs: Traditional, then Simplified).
  const pairs = [...TRADITIONAL_PAIRS];
  for (let i = 0; i + 1 < pairs.length; i += 2) if (set.has(pairs[i + 1]!)) set.add(pairs[i]!);
  return set;
}

let common: Set<string> | null = null;

/** Letters that belong to a language as it is written, whatever the file: a-z, Cyrillic, Arabic, Thai, kana... */
const SCRIPT_LETTER = /[a-zA-ZА-яЁёء-يً-ْ٠-٩ก-๛ऀ-ॿぁ-ヿẠ-ỹ̀-̣]/u;

/** Signs a reading went wrong: replacement marks, control characters, box lines and symbols that only turn up by mistake. */
const WRONG = /[\uFFFD\u0080-\u009F\u0000-\u0008\u000E-\u001F\u00A6\u00A8\u00B6\u00AA-\u00AC\u00AF\u00B2-\u00B4\u00B8-\u00BA\u00BC-\u00BE\u00D7\u00F7\u2190-\u23FF\u2500-\u25FF\uFF61-\uFF9F\uE000-\uF8FF]/u;

/** Characters that say nothing either way: spaces, digits and the punctuation of every script. */
const NEUTRAL = /[\s\p{N}\p{P}\u3000-\u303F\uFF01-\uFF5E\u00A0$+<=>^`|~€£¥©®°]/u;

/** Which family of writing a letter belongs to, so that two letters side by side from different ones stand out. */
function scriptOf(char: string): string | null {
  if (/\p{Script=Latin}/u.test(char)) return 'latin';
  if (/\p{Script=Cyrillic}/u.test(char)) return 'cyrillic';
  if (/\p{Script=Arabic}/u.test(char)) return 'arabic';
  if (/\p{Script=Thai}/u.test(char)) return 'thai';
  if (/\p{Script=Hangul}/u.test(char)) return 'hangul';
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u30FC]/u.test(char)) return 'cjk';
  if (/\p{Script=Greek}/u.test(char)) return 'greek';
  return null;
}

/** Thai letters seldom used, which text of another language read as Thai has as often as any other. */
const THAI_UNCOMMON = /[\u0E06\u0E0C\u0E0E\u0E0F\u0E10\u0E11\u0E12\u0E24\u0E26\u0E2C\u0E2F]/u;

const KANA = /[\u3041-\u30FF]/u;

const THAI_CONSONANT = /[\u0E01-\u0E2E]/u;
/** Thai vowels written above or below a consonant. */
const THAI_ON_CONSONANT = /[\u0E31\u0E34-\u0E3A\u0E47]/u;
/** Thai tone marks, written over a consonant or over the vowel above it. */
const THAI_TONE = /[\u0E48-\u0E4C]/u;
/** Thai vowels written before their consonant. */
const THAI_LEADING = /[\u0E40-\u0E44]/u;
/** Thai signs and old letters a modern text almost never has. */
const THAI_RARE = /[\u0E03\u0E05\u0E3F\u0E4F\u0E5A\u0E5B]/u;

/** Whether a Thai character sits where Thai spelling cannot put it. */
function misplacedThai(char: string, before: string, after: string): boolean {
  if (THAI_RARE.test(char)) return true;
  if (THAI_ON_CONSONANT.test(char)) return !THAI_CONSONANT.test(before);
  if (THAI_TONE.test(char)) return !(THAI_CONSONANT.test(before) || /[\u0E31\u0E34-\u0E39]/u.test(before));
  if (THAI_LEADING.test(char)) return !THAI_CONSONANT.test(after);
  return false;
}

/**
 * Thai is written without spaces between its words, so its runs of letters are long. Text of another language read
 * as Thai breaks at that language's spaces every few letters; those short runs do not count as Thai.
 */
const THAI_SHORTEST_RUN = 8;

/** How many Thai characters the run holding chars[i] has. */
function thaiRun(chars: string[], i: number): number {
  let start = i;
  let end = i;
  while (start > 0 && scriptOf(chars[start - 1]!) === 'thai') start--;
  while (end + 1 < chars.length && scriptOf(chars[end + 1]!) === 'thai') end++;
  return end - start + 1;
}

/**
 * How much the text looks like real writing, from about -1 to 1: the share of its characters (spaces, digits and
 * punctuation aside) that are letters its language really uses, less the signs of a wrong reading:
 *  - symbols that only turn up by mistake, and letters of two kinds of writing side by side ("ฐตSEO");
 *  - signs inside words ("zauwa¿yli"), and Latin letters that are mostly not a to z;
 *  - small letters right before capitals ("рХЫЛПЧ") and text mostly in capitals, as a Cyrillic file read with the
 *    wrong Cyrillic encoding has;
 *  - Thai marks where Thai spelling cannot put them, and Thai in runs too short for Thai, as other text read as Thai
 *    has.
 */
export function plausibility(text: string): number {
  common ??= commonSet();
  const chars = [...text];
  let counted = 0;
  let good = 0;
  let wrong = 0;
  let plainLatin = 0;
  let otherLatin = 0;
  let small = 0;
  let capitals = 0;
  for (const [i, char] of chars.entries()) {
    const before = chars[i - 1] ?? '';
    const after = chars[i + 1] ?? '';
    if (NEUTRAL.test(char)) {
      // A sign inside a word ("zauwa¿yli", "Wroc³aw") is a letter read with the wrong code page.
      if (!/[\s'’.,:;·\-‐_/\d]/u.test(char) && /\p{L}/u.test(before) && /\p{L}/u.test(after)) {
        counted++;
        wrong++;
      }
      continue;
    }
    counted++;
    const script = scriptOf(char);
    const beforeScript = before ? scriptOf(before) : null;
    if (script === 'latin') /[a-zA-Z]/u.test(char) ? plainLatin++ : otherLatin++;
    if (/\p{Ll}/u.test(char)) small++;
    else if (/\p{Lu}/u.test(char)) capitals++;
    if (WRONG.test(char)) wrong++;
    else if (script === 'thai' && misplacedThai(char, before, after)) wrong++;
    else if (script && beforeScript && script !== beforeScript) wrong++;
    else if (script === 'thai' && (thaiRun(chars, i) < THAI_SHORTEST_RUN || THAI_UNCOMMON.test(char))) continue;
    else if (SCRIPT_LETTER.test(char) || common.has(char)) good++;
    // Japanese writes its words in Chinese characters with kana endings: a character beside kana is Japanese.
    else if (script === 'cjk' && (KANA.test(before) || KANA.test(after))) good++;
  }
  if (counted === 0) return 0;
  // Every language written in the Latin alphabet uses mostly plain a to z.
  wrong += Math.max(0, otherLatin - plainLatin);
  // A small letter right before a capital inside a word ("рХЫЛПЧ"), and text mostly in capitals, are the signs of
  // a Cyrillic file read with the wrong Cyrillic encoding, which swaps small letters and capitals.
  wrong += (text.match(/\p{Ll}\p{Lu}/gu) ?? []).length;
  if (capitals > small) wrong += (capitals - small) / 2;
  return (good - 2 * wrong) / counted;
}

function decoded(bytes: Uint8Array, encoding: string): string | null {
  try {
    // A character a multi-byte encoding cannot read becomes a replacement mark, which counts against it. The sample
    // can end in the middle of a character: read as a stream, that unfinished last character is left out.
    return new TextDecoder(encoding, { fatal: !MULTI_BYTE.has(encoding) }).decode(bytes, { stream: true });
  } catch {
    return null;
  }
}

/** Valid UTF-8 that is not text: UTF-16 without its mark can pass as UTF-8 full of control characters. */
function controlHeavy(text: string): boolean {
  const controls = (text.match(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/gu) ?? []).length;
  return controls > text.length * 0.02;
}

/** UTF-16 written without its starting mark: one byte of each pair is zero in most of the text. */
function utf16WithoutMark(bytes: Uint8Array): 'utf-16le' | 'utf-16be' | null {
  const length = Math.min(bytes.length, 4096) & ~1;
  if (length < 8) return null;
  let evenZeros = 0;
  let oddZeros = 0;
  for (let i = 0; i < length; i += 2) {
    if (bytes[i] === 0) evenZeros++;
    if (bytes[i + 1] === 0) oddZeros++;
  }
  const pairs = length / 2;
  if (oddZeros > pairs * 0.3 && evenZeros < pairs * 0.05) return 'utf-16le';
  if (evenZeros > pairs * 0.3 && oddZeros < pairs * 0.05) return 'utf-16be';
  return null;
}

/**
 * The sample's end moved back to a line's end (\n, or \r alone as old Mac files have), so that it does not cut a
 * character of a multi-byte encoding. A file with no line break that early is cut where it is.
 */
function sampleOf(bytes: Uint8Array): Uint8Array {
  if (bytes.length <= SAMPLE_BYTES) return bytes;
  const end = Math.max(bytes.lastIndexOf(0x0a, SAMPLE_BYTES), bytes.lastIndexOf(0x0d, SAMPLE_BYTES));
  return bytes.subarray(0, end > 0 ? end : SAMPLE_BYTES);
}

/** The encoding the file is written in, as a TextDecoder label. */
export function textEncoding(bytes: Uint8Array): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  const wide = utf16WithoutMark(bytes);
  if (wide) return wide;
  const sample = sampleOf(bytes);
  const utf8 = decoded(sample, 'utf-8');
  if (utf8 !== null && !controlHeavy(utf8)) return 'utf-8';
  let best: { encoding: string; score: number } = { encoding: 'windows-1252', score: -Infinity };
  for (const encoding of LEGACY_ENCODINGS) {
    const text = decoded(encoding.startsWith('utf-16') ? sample.subarray(0, sample.length & ~1) : sample, encoding);
    if (text === null) continue;
    const score = plausibility(text.normalize('NFC'));
    if (score > best.score) best = { encoding, score };
  }
  return best.encoding;
}

/** The file's text, in whichever encoding it was written. */
export function decodeText(bytes: Uint8Array): string {
  const encoding = textEncoding(bytes);
  const text = new TextDecoder(encoding).decode(bytes);
  // Vietnamese in Windows-1258 writes tone marks as separate characters: put them on their letters.
  return encoding === 'windows-1258' ? text.normalize('NFC') : text;
}
