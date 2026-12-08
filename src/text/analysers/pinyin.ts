/**
 * Pinyin with tone marks and short glosses from CC-CEDICT senses. Used by the
 * Chinese analyser and by scripts/build-hanzi-table.mjs, which Node runs with
 * --experimental-strip-types; so this file imports nothing and uses only
 * types that can be stripped.
 */

const MARKS: Record<string, string[]> = {
  a: ['ā', 'á', 'ǎ', 'à'],
  e: ['ē', 'é', 'ě', 'è'],
  i: ['ī', 'í', 'ǐ', 'ì'],
  o: ['ō', 'ó', 'ǒ', 'ò'],
  u: ['ū', 'ú', 'ǔ', 'ù'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

/** Put the tone mark of tone 1 to 4 on the vowel at index i, keeping its case. */
function markVowel(syllable: string, i: number, tone: number): string {
  const vowel = syllable[i]!;
  const lower = vowel.toLowerCase();
  let marked = MARKS[lower]![tone - 1]!;
  if (vowel !== lower) marked = marked.toUpperCase();
  return syllable.slice(0, i) + marked + syllable.slice(i + 1);
}

/**
 * One numbered syllable ("zhuang1", "lu:4", "Zhong1", "men5") with its tone
 * mark: on a or e when there is one, on the o of ou, else on the last vowel.
 * Tone 5 (neutral) gets no mark. Anything that is not a syllable is returned as is.
 */
function markSyllable(numbered: string): string {
  const match = /^([A-Za-züÜ:]+)([1-5])$/.exec(numbered.replace(/u:|v/g, 'ü').replace(/U:|V/g, 'Ü'));
  if (!match) return numbered.replace(/u:/g, 'ü').replace(/U:/g, 'Ü');
  const letters = match[1]!;
  const tone = Number(match[2]);
  if (tone === 5) return letters;
  const lower = letters.toLowerCase();
  let at = lower.search(/[ae]/);
  if (at < 0) at = lower.indexOf('ou');
  if (at < 0) {
    for (let i = lower.length - 1; i >= 0; i--) {
      if ('iouü'.includes(lower[i]!)) {
        at = i;
        break;
      }
    }
  }
  return at < 0 ? letters : markVowel(letters, at, tone);
}

/**
 * CC-CEDICT pinyin ("dian4 hua4") with tone marks and the syllables joined
 * ("diànhuà"). A syllable after the first that starts with a, o or e gets an
 * apostrophe before it (xi1 an1 → xī'ān), as standard pinyin writes it.
 */
export function pinyinWithToneMarks(numbered: string): string {
  let out = '';
  for (const part of numbered.trim().split(/\s+/)) {
    const syllable = markSyllable(part);
    if (out !== '' && /^[aoeāáǎàōóǒòēéěè]/i.test(syllable) && /\p{L}$/u.test(out)) out += "'";
    out += syllable;
  }
  return out;
}

/** A CC-CEDICT entry's senses as shown: classifier items (CL:部[bu4]) dropped, pinyin in square brackets given tone marks. */
export function shownSenses(senses: readonly string[]): string[] {
  return senses
    .map((sense) => sense.trim())
    .filter((sense) => sense !== '' && !sense.startsWith('CL:'))
    .map((sense) => sense.replace(/\[([^\]]+)\]/g, (_, pinyin: string) => `[${pinyinWithToneMarks(pinyin)}]`));
}

/**
 * The first senses joined with "; " (see shownSenses), at most `maxSenses` senses
 * or about `maxLength` characters (the first sense is always kept).
 */
export function glossOfSenses(senses: readonly string[], maxSenses: number, maxLength: number): string | undefined {
  const cleaned = shownSenses(senses);
  const kept: string[] = [];
  let length = 0;
  for (const sense of cleaned) {
    if (kept.length === maxSenses) break;
    const added = (kept.length > 0 ? 2 : 0) + sense.length;
    if (kept.length > 0 && length + added > maxLength) break;
    kept.push(sense);
    length += added;
  }
  return kept.length > 0 ? kept.join('; ') : undefined;
}
