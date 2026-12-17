/**
 * One spelling for the Japanese words grammar patterns are written with, so that a pattern matches however a book
 * spells them (17 Dec 2026). A quarter of the Japanese misses in modern stories were patterns that already existed
 * but met another spelling: 無かった for なかった, 度に for たびに, ダメ for だめ, 比べ物 for 比べもの. Both the
 * pattern's words and the book's words are folded the same way before they are compared: katakana to hiragana, and the
 * kanji of common grammar words to their kana.
 *
 * Text without kana or these kanji is left as it is. A word whose kanji is in WHOLE is folded only when it is that word
 * alone (事, never 事故); a stem in STEMS only when kana follow it, as its ending (無かった, never 無理).
 */

/** Grammar words written in kanji, folded only as whole words. */
const WHOLE: Record<string, string> = {
  事: 'こと', 物: 'もの', 時: 'とき', 度: 'たび', 為: 'ため', 所: 'ところ', 頃: 'ころ', 程: 'ほど', 筈: 'はず', 訳: 'わけ',
  迄: 'まで', 又: 'また', 未だ: 'まだ', 全く: 'まったく', 決して: 'けっして', 沢山: 'たくさん', 一緒: 'いっしょ', 是非: 'ぜひ',
  色々: 'いろいろ', 駄目: 'だめ', 様々: 'さまざま', 殆ど: 'ほとんど', 既に: 'すでに', 矢張り: 'やはり', 流石: 'さすが', 勿論: 'もちろん',
};

/** Stems of verbs and adjectives written in kanji, folded when kana follow them. */
const STEMS: Record<string, string> = {
  無: 'な', 出来: 'でき', 下さ: 'くださ', 頂: 'いただ', 致: 'いた', 有: 'あ', 成: 'な', 遣: 'や', 貰: 'もら', 呉: 'く',
  仕舞: 'しま', 言: 'い', 云: 'い', 良: 'よ', 宜し: 'よろし', 見: 'み', 比べ物: 'くらべもの', 比べもの: 'くらべもの',
  欲し: 'ほし', 頼: 'たの', 御: 'お',
};

const KATAKANA = /[\u30a1-\u30f6]/gu;
const KANA_AFTER = /^[\u3041-\u309f]/u;
const STEM_KEYS = Object.keys(STEMS).sort((a, b) => b.length - a.length);
const HAS_JAPANESE = /[\u3041-\u30ff\u4e00-\u9fff]/u;

/** `text` in the one spelling patterns are compared in (see above); with `katakana` false, its katakana kept. */
export function foldSpelling(text: string, katakana = true): string {
  if (!HAS_JAPANESE.test(text)) return text;
  const kana = katakana ? text.replace(KATAKANA, (letter) => String.fromCharCode(letter.charCodeAt(0) - 0x60)) : text;
  const whole = WHOLE[kana];
  if (whole) return whole;
  for (const stem of STEM_KEYS) {
    if (kana === stem && stem.length > 1) return STEMS[stem]!;
    if (kana.startsWith(stem) && KANA_AFTER.test(kana.slice(stem.length))) return STEMS[stem]! + kana.slice(stem.length);
  }
  return kana;
}
