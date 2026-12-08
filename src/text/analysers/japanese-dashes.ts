/**
 * Some Japanese books draw a dash with long-vowel marks (ーー, as in 羅生門: 「。ーー尤も今日は」). An analyser reads
 * those marks as letters glued to the word after them and cuts that word wrongly (尤も became 尤 + も). The text it
 * is given has each such run as the dash character ―, which has the same length in UTF-16 and in UTF-8, so every
 * place in the analysed text is the same place in the printed one.
 *
 * A run of two or more marks that does not follow kana is a dash; one mark, or marks after kana (ゴーール), are the
 * long vowel they are written as.
 */
const DRAWN_DASH = /(?<![\p{Script=Hiragana}\p{Script=Katakana}ー])ー{2,}/gu;

export function withDrawnDashes(text: string): string {
  return text.includes('ーー') ? text.replace(DRAWN_DASH, (marks) => '―'.repeat(marks.length)) : text;
}
