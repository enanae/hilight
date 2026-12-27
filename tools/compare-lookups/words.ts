/**
 * Writes the words and phrases compare.mjs looks up in a language: the first different words of the starter book, each
 * as the reader meets it (printed form, whether it starts a sentence, the text before it); the words of hard-words.json,
 * chosen by hand because each is found in a way of its own (two words joined, a pronoun joined to a verb, Arabic with
 * its vowels, a name with an ending); and the phrases of the first-page check. Kept in words/<language>.json, so that both versions are asked for the same words.
 *
 *   npm run kiwi-model   (once, for Korean)
 *   TOOL=compare-lookups/words npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/compare-lookups/words.mjs <language> ...
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { opensSentence } from '../../src/dictionary/casing';
import { isVocabulary, wordKey, type Token } from '../../src/text/tokenizer';
import { bookTokens } from '../book-words';

const WORDS = 300;
const BEFORE_CHARS = 40;
/** One word in so many is asked for as the Vocabulary list does, which does not know how it was printed. */
const FROM_LIST_ONE_IN = 6;

interface WordToLookUp {
  word: string;
  printed?: string;
  opening?: boolean;
  before?: string;
}

function wordAt(token: Token, before: string, language: string): WordToLookUp {
  if (token.lookup !== undefined) return { word: token.lookup };
  return { word: wordKey(token, language), printed: token.text, opening: opensSentence(before), before };
}

function firstWords(paragraphs: readonly Token[][], language: string): WordToLookUp[] {
  const found = new Map<string, WordToLookUp>();
  for (const paragraph of paragraphs) {
    let text = '';
    for (const token of paragraph) {
      if (isVocabulary(token) && /\p{L}/u.test(token.text)) {
        const word = wordAt(token, text.slice(-BEFORE_CHARS), language);
        if (!found.has(word.word)) found.set(word.word, found.size % FROM_LIST_ONE_IN === 0 ? { word: word.word } : word);
      }
      text += token.text;
      if (found.size === WORDS) return [...found.values()];
    }
  }
  return [...found.values()];
}

/** The list with one word on each line, so that a change to it reads as the words that changed. */
function written({ words, phrases }: { words: WordToLookUp[]; phrases: string[] }): string {
  const lines = (items: readonly unknown[]) => items.map((item) => `\n    ${JSON.stringify(item)}`).join(',');
  return `{\n  "words": [${lines(words)}\n  ],\n  "phrases": [${lines(phrases)}]\n}\n`;
}

const hardWords = JSON.parse(readFileSync('tools/compare-lookups/hard-words.json', 'utf8')) as Record<string, WordToLookUp[]>;
const phrases = JSON.parse(readFileSync('tools/first-page-check/phrases.json', 'utf8')) as Record<string, string[]>;

for (const language of process.argv.slice(2)) {
  const words = [...(hardWords[language] ?? []), ...firstWords(await bookTokens(language), language)];
  const list = { words, phrases: phrases[language] ?? [] };
  writeFileSync(`tools/compare-lookups/words/${language}.json`, written(list));
  console.log(`${language}: ${words.length} words, ${list.phrases.length} phrases`);
}
