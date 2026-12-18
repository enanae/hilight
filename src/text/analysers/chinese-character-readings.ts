/**
 * The reading of a single character of several readings where the words around it tell which (Ane, 18 Dec 2026: 水 and
 * 和 showed no pinyin at all). The analyser's own reading of a lone character is CC-CEDICT's first, which is often wrong
 * (的 dì, 那 nuó, 了 liào, 車 jū), so a lone character takes the table's commonest reading, and these rules where the
 * next word says otherwise. Checked by hand on the zh starter: 長成 and 長大 are zhǎng, 種出 and 種滿 zhòng, 數了數 shǔ.
 */
/** Where the table's first reading is not the one most often meant when the character stands alone. */
const USUAL: Readonly<Record<string, string>> = {
  更: 'gèng',
  累: 'lèi',
  為: 'wèi',
  为: 'wèi',
};

/** A character read otherwise before one of these words: 長 grows, 種 plants, 數 counts. */
const BEFORE: readonly { characters: string; reading: string; next: ReadonlySet<string> }[] = [
  { characters: '長长', reading: 'zhǎng', next: new Set(['大', '成', '出', '高', '得', '了', '滿', '满', '著', '着', '起來', '起来', '大了']) },
  { characters: '種种', reading: 'zhòng', next: new Set(['出', '滿', '满', '了', '在', '下', '上', '樹', '树', '花', '菜', '田', '地', '著', '着', '起', '過', '过']) },
  { characters: '數数', reading: 'shǔ', next: new Set(['了', '數', '数', '一', '著', '着', '到', '完', '過', '过']) },
];

/**
 * The reading, tone-marked, of a lone character here: by the word after it, or the first character of that word (長 成了),
 * else as it is most often read; undefined to keep the table's.
 */
export function characterReadingHere(character: string, next: string | null, readings: readonly string[]): string | undefined {
  const rule = BEFORE.find((one) => one.characters.includes(character));
  const before = rule && next !== null && (rule.next.has(next) || rule.next.has([...next][0]!));
  const reading = before ? rule.reading : USUAL[character];
  return reading !== undefined && readings.includes(reading) ? reading : undefined;
}
