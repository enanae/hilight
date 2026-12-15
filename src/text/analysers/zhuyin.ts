/**
 * Zhuyin (bopomofo, ㄅㄆㄇㄈ), the phonetic script taught in Taiwan, from
 * pinyin. Each pinyin syllable is an initial consonant (or none) and a final;
 * Zhuyin writes each with its own symbols, then the tone: no mark for tone 1,
 * ˊ ˇ ˋ after the symbols for tones 2 to 4, and ˙ before them for the neutral
 * tone (de5 → ˙ㄉㄜ).
 *
 * Pinyin spellings that Zhuyin writes differently:
 * - zhi chi shi ri zi ci si are the initial alone (ㄓ, ㄘ);
 * - after j q x and y, "u" is ü (ju → ㄐㄩ, yue → ㄩㄝ);
 * - y and w stand for i and u at the start (ya → ㄧㄚ, wo → ㄨㄛ, yi → ㄧ);
 * - iu ui un are short for iou uei uen (liu → ㄌㄧㄡ, gui → ㄍㄨㄟ, lun → ㄌㄨㄣ).
 */

const INITIALS: [string, string][] = [
  ['zh', 'ㄓ'], ['ch', 'ㄔ'], ['sh', 'ㄕ'],
  ['b', 'ㄅ'], ['p', 'ㄆ'], ['m', 'ㄇ'], ['f', 'ㄈ'], ['d', 'ㄉ'], ['t', 'ㄊ'], ['n', 'ㄋ'], ['l', 'ㄌ'],
  ['g', 'ㄍ'], ['k', 'ㄎ'], ['h', 'ㄏ'], ['j', 'ㄐ'], ['q', 'ㄑ'], ['x', 'ㄒ'], ['r', 'ㄖ'],
  ['z', 'ㄗ'], ['c', 'ㄘ'], ['s', 'ㄙ'],
];

/** Finals as spelled after an initial, in full (iou, uei, uen), with ü written v. */
const FINALS: Record<string, string> = {
  a: 'ㄚ', o: 'ㄛ', e: 'ㄜ', ê: 'ㄝ', ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ',
  an: 'ㄢ', en: 'ㄣ', ang: 'ㄤ', eng: 'ㄥ', ong: 'ㄨㄥ', er: 'ㄦ',
  i: 'ㄧ', ia: 'ㄧㄚ', io: 'ㄧㄛ', ie: 'ㄧㄝ', iai: 'ㄧㄞ', iao: 'ㄧㄠ', iou: 'ㄧㄡ', ian: 'ㄧㄢ', in: 'ㄧㄣ', iang: 'ㄧㄤ', ing: 'ㄧㄥ', iong: 'ㄩㄥ',
  u: 'ㄨ', ua: 'ㄨㄚ', uo: 'ㄨㄛ', uai: 'ㄨㄞ', uei: 'ㄨㄟ', uan: 'ㄨㄢ', uen: 'ㄨㄣ', uang: 'ㄨㄤ', ueng: 'ㄨㄥ',
  v: 'ㄩ', ve: 'ㄩㄝ', van: 'ㄩㄢ', vn: 'ㄩㄣ',
};

const TONES = ['', 'ˊ', 'ˇ', 'ˋ'];
const MARKED = 'āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ';
const PLAIN = 'aeiouü';

/** The final of a syllable written without y or w, the short spellings in full. */
function fullFinal(rest: string, initial: string): string {
  if (/^[jqxy]/.test(initial) && rest.startsWith('u')) rest = `v${rest.slice(1)}`;
  rest = rest.replace(/ü/g, 'v');
  if (rest === 'iu') return 'iou';
  if (rest === 'ui') return 'uei';
  if (rest === 'un') return 'uen';
  return rest;
}

/** One syllable without its tone (lower case, ü as ü, u: or v) in Zhuyin symbols, or null when it is not pinyin. */
function symbolsOf(syllable: string): string | null {
  let s = syllable.toLowerCase().replace(/u:|v/g, 'ü');
  if (s === 'r') return 'ㄦ';
  if (/^(zh|ch|sh|r|z|c|s)i$/.test(s)) return INITIALS.find(([p]) => s.startsWith(p))![1];
  if (s.startsWith('y')) {
    // yi yin ying stand for i in ing; ya ye yao you yan yang yong for ia ie ...; yu yue yuan yun for ü.
    s = /^yi/.test(s) ? s.slice(1) : /^yu/.test(s) ? `v${s.slice(2)}` : `i${s.slice(1)}`;
    return FINALS[s.replace(/ü/g, 'v')] ?? null;
  }
  if (s.startsWith('w')) {
    s = s === 'wu' ? 'u' : `u${s.slice(1)}`;
    return FINALS[s] ?? null;
  }
  const initial = INITIALS.find(([p]) => s.startsWith(p));
  const rest = initial ? s.slice(initial[0].length) : s;
  const final = FINALS[fullFinal(rest, initial?.[0] ?? '')];
  if (final === undefined) return null;
  return (initial?.[1] ?? '') + final;
}

/** One numbered pinyin syllable ("dian4", "lu:4", "de5") in Zhuyin; anything else is returned as is. */
function zhuyinOfNumbered(numbered: string): string {
  const match = /^([A-Za-züÜ:]+)([1-5])$/.exec(numbered);
  if (!match) return numbered;
  const symbols = symbolsOf(match[1]!);
  if (symbols === null) return numbered;
  const tone = Number(match[2]);
  return tone === 5 ? `˙${symbols}` : symbols + TONES[tone - 1];
}

/** CC-CEDICT pinyin with tone numbers ("dian4 hua4") in Zhuyin, syllables separated by spaces ("ㄉㄧㄢˋ ㄏㄨㄚˋ"). */
export function zhuyinOf(numbered: string): string {
  return numbered.trim().split(/\s+/).map(zhuyinOfNumbered).join(' ');
}

/** One pinyin syllable with a tone mark ("diàn", "le") with the tone as a number instead ("dian4", "le5"). */
export function numberedOf(marked: string): string {
  let tone = 5;
  let plain = '';
  for (const character of marked) {
    const lower = character.toLowerCase();
    const at = MARKED.indexOf(lower);
    if (at < 0) {
      plain += character;
      continue;
    }
    tone = (at % 4) + 1;
    const vowel = PLAIN[Math.floor(at / 4)]!;
    plain += character === lower ? vowel : vowel.toUpperCase();
  }
  return plain + tone;
}
