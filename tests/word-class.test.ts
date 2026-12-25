// @vitest-environment node
import { TokenizerBuilder } from "lindera-wasm-ipadic-nodejs";
import { describe, expect, it } from "vitest";
import { fittingSense, type SenseLine } from "../src/dictionary/sense-fit";
import { entryFittingSentence } from "./helpers/entry-fitting-sentence";
import {
  japaneseAnalyser,
  type LinderaTokenizer,
} from "../src/text/analysers/japanese";
import {
  kiwiTokens,
  type KiwiMorpheme,
} from "../src/text/analysers/korean-kiwi";
import { japaneseWordClass } from "../src/text/analysers/japanese-word-class";
import type { DictionaryEntry } from "../src/types";

const builder = new TokenizerBuilder();
builder.setDictionary("embedded://ipadic");
builder.setMode("normal");
const japanese = japaneseAnalyser(
  builder.build() as unknown as LinderaTokenizer,
);

const morphemes = (...pieces: [string, string][]): KiwiMorpheme[] => {
  let position = 0;
  return pieces.map(([str, tag]) => ({
    str,
    tag,
    position: (position += str.length) - str.length,
    length: str.length,
  }));
};

describe("the word's class, as the analyser reads it in its sentence", () => {
  it("Japanese: each word of a sentence, named as Wiktionary names its sections", () => {
    const classes = japanese
      .tokenize("私はこの本を静かに読んだ。しかし、とても美しい。")
      .filter((t) => t.isWord)
      .map((t) => [t.text, t.wordClass]);
    expect(classes).toEqual([
      ["私", "Pronoun"],
      ["は", "Particle"],
      ["この", "Determiner"],
      ["本", "Noun"],
      ["を", "Particle"],
      ["静か", "Adjective"],
      ["に", "Particle"],
      ["読んだ", "Verb"],
      ["しかし", "Conjunction"],
      ["とても", "Adverb"],
      ["美しい", "Adjective"],
    ]);
  });

  it("Japanese: Sudachi's UniDic parts of speech too", () => {
    expect(japaneseWordClass("代名詞", "*")).toBe("Pronoun");
    expect(japaneseWordClass("形状詞", "一般")).toBe("Adjective");
    expect(japaneseWordClass("名詞", "数詞")).toBe("Numeral");
    expect(japaneseWordClass("補助記号", "句点")).toBeUndefined();
  });

  it("Korean: the class of the word the morphemes make, a noun with 하다 a verb", () => {
    const classOf = (text: string, ...pieces: [string, string][]) =>
      kiwiTokens(text, morphemes(...pieces))[0]!.wordClass;
    expect(classOf("해님을", ["해", "NNG"], ["님", "XSN"], ["을", "JKO"])).toBe(
      "Noun",
    );
    expect(
      classOf(
        "공부했다",
        ["공부", "NNG"],
        ["하", "XSV"],
        ["었", "EP"],
        ["다", "EF"],
      ),
    ).toBe("Verb");
    expect(classOf("예쁘고", ["예쁘", "VA"], ["고", "EC"])).toBe("Adjective");
    expect(classOf("이", ["이", "MM"])).toBe("Determiner");
    expect(classOf("그는", ["그", "NP"], ["는", "JX"])).toBe("Pronoun");
  });
});

describe("the sense of the class the analyser gave", () => {
  const 이: SenseLine[] = [
    { text: "tooth", partOfSpeech: "Noun" },
    { text: "louse", partOfSpeech: "Noun" },
    { text: "this", partOfSpeech: "Determiner" },
    { text: "this one", partOfSpeech: "Pronoun" },
  ];

  it("takes the first sense of that class, with no translation at all", () => {
    expect(fittingSense(이, null, "Determiner")).toBe(2);
    expect(fittingSense(이, null, "Pronoun")).toBe(3);
  });

  it("lets the translation choose among the senses of the class", () => {
    const ha: SenseLine[] = [
      { text: "sun", partOfSpeech: "Noun" },
      { text: "year", partOfSpeech: "Noun" },
      { text: "harm, damage", partOfSpeech: "Noun" },
      { text: "to do", partOfSpeech: "Verb" },
    ];
    expect(
      fittingSense(
        ha,
        { whole: "Go find the sun.", own: ["sun"], to: "en" },
        "Noun",
      ),
    ).toBe(0);
    expect(
      fittingSense(
        ha,
        { whole: "A year went by.", own: ["year"], to: "en" },
        "Noun",
      ),
    ).toBe(1);
  });

  it("reads a proper noun's class as its proper-noun senses, or its noun senses when it has none", () => {
    const 한강: SenseLine[] = [
      { text: "a Korean river", partOfSpeech: "Proper noun" },
      { text: "a large river", partOfSpeech: "Noun" },
    ];
    expect(fittingSense(한강, null, "Proper noun")).toBe(0);
    expect(fittingSense(이, { whole: "a louse", own: ["louse"], to: "en" }, "Proper noun")).toBe(1);
  });

  it("weighs every sense when the dictionary has none of that class, or no class is known", () => {
    expect(fittingSense(이, null, "Verb")).toBe(-1);
    expect(fittingSense(이, null, undefined)).toBe(-1);
  });

  it("puts that sense first in the entry every card shows, translated or not", () => {
    const entry: DictionaryEntry = {
      word: "이",
      phonetic: "",
      definitions: 이.map((s) => ({ ...s, group: 0 })),
    };
    expect(
      entryFittingSentence(entry, null, "Determiner").definitions[0]!.text,
    ).toBe("this");
    // Told nothing, the word is read as the grammar word it mostly is, here as in the word panel.
    expect(entryFittingSentence(entry, null, null, "ko").definitions[0]!.text).toBe("this");
  });
});
