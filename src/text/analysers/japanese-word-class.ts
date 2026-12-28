/** "I hear that" where the same word is also an ending, "looks": そう (降るそうだ, 降りそうだ). */
export const HELPER_NOT_ENDING = "auxiliary, not suffix";

/**
 * The class of a Japanese word, from the part of speech its analyser gives its first piece, as Wiktionary names its
 * sections (see Token.wordClass). Both dictionaries are read: IPADIC (lindera) and UniDic (Sudachi), which differ in
 * where they put pronouns, numbers and na-adjectives.
 */
const TOP: Record<string, string> = {
  動詞: "Verb",
  形容詞: "Adjective",
  形状詞: "Adjective",
  副詞: "Adverb",
  助詞: "Particle",
  助動詞: "Auxiliary",
  連体詞: "Determiner",
  接続詞: "Conjunction",
  感動詞: "Interjection",
  代名詞: "Pronoun",
  接頭詞: "Prefix",
  接頭辞: "Prefix",
  接尾辞: "Suffix",
};

const NOUN_KINDS: Record<string, string> = {
  代名詞: "Pronoun",
  数: "Numeral",
  数詞: "Numeral",
  形容動詞語幹: "Adjective",
  接尾: "Suffix",
};

/** `pos`: the part of speech, `kind`: its first subdivision (名詞, 代名詞); undefined when they name no class. */
export function japaneseWordClass(
  pos: string | undefined,
  kind: string | undefined,
): string | undefined {
  // UniDic's の that stands for a thing (赤いの "the red one"), a dependent noun in IPADIC: not the の of 私の "my".
  if (kind === "準体助詞") return "Noun";
  // そう "I hear that" (降るそうだ): 特殊 in IPADIC, 助動詞語幹 in UniDic, which has the "looks" of 降りそう under 形状詞.
  if (pos === "名詞" && (kind === "特殊" || kind === "助動詞語幹")) return HELPER_NOT_ENDING;
  if (pos === "名詞") return NOUN_KINDS[kind ?? ""] ?? "Noun";
  return pos ? TOP[pos] : undefined;
}
