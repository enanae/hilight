/**
 * The reader's words and phrases as Anki cards: for each, its definition as the word's page shows it, the sentence
 * where it was looked up last, how it is read, and the reader's note. Everything comes from this device.
 */
import { asHtml } from '../anki/field-text';
import type { FreshCard } from '../anki/kept-cards';
import { ownGuid } from '../anki/own-card';
import { keptDefinition } from '../dictionary/definition-memory';
import { loadWordTypes, typeRank, wordTypesNow, type WordTypes } from '../dictionary/word-types';
import { loadNounTables, nounFactsFromTable } from '../forms/noun-facts';
import { loadedParadigms } from '../forms/paradigms';
import { displayLevel } from '../levels/config';
import { notes } from '../notes/notes';
import { definitionOf } from '../phrases/definition';
import { phraseStore, type SavedPhrase } from '../phrases/store';
import { phrasePlacesIn } from '../practice/phrase-in-sentence';
import { readingOf } from '../text/word-reading';
import { KNOWN, type Level } from '../types';
import { shownForm } from '../vocab/shown-forms';
import { standsFor } from '../vocab/stands-for';
import { levelOrder, vocabulary } from '../vocab/vocabulary';
import { namesOf, savedWordLevels } from '../vocab/word-count';
import { lookedUpSentence } from './card-sentence';
import { allEncounters } from './encounters';
import { fullDefinition } from './components/vocab/meaning';
import { middleLevels } from './known-words';
import { offPath } from './level-order';
import { pickedSense } from './sense-picks';
import { splitAtWord } from './sentence-help';
import { levels } from './state';

/** Which words go on cards: those being learned, or the Known ones too. */
export type AnkiWords = 'learning' | 'learning-and-known';

export interface AnkiItems {
  words: string[];
  phrases: SavedPhrase[];
}

/** The words and phrases to export, those marked first at the front: Anki introduces them in this order. */
export function ankiItems(language: string, which: AnkiWords): AnkiItems {
  const config = levels.value;
  const learning = new Set(middleLevels(config, offPath.value).map((level) => level.id));
  const wanted = (level: Level) => {
    const shown = displayLevel(config, level);
    return learning.has(shown) || (which === 'learning-and-known' && isKnown(level));
  };
  const names = namesOf(language);
  const markedAt = (word: string) => vocabulary.changedAt(language, word) ?? 0;
  const words = [...savedWordLevels(vocabulary.saved(language), (word) => vocabulary.levelWord(language, word), levelOrder)]
    .filter(([word, level]) => wanted(level) && !names?.has(word))
    .map(([word]) => word)
    .sort((a, b) => markedAt(a) - markedAt(b));
  const phrases = phraseStore.list(language).filter((phrase) => wanted(phrase.level));
  return { words, phrases: phrases.sort((a, b) => a.saved.localeCompare(b.saved)) };
}

const isKnown = (level: Level): boolean => displayLevel(levels.value, level) === KNOWN;

/** How many words are read from the device at once: a large vocabulary leaves the page free to answer in between. */
const READ_AT_ONCE = 100;

/** One card as text, before it is written the way Anki reads it (ankiFields). */
export interface CardText {
  guid: string;
  phrase: boolean;
  /** Whether it is Known now. */
  known: boolean;
  word: string;
  /** How it is read, where the spelling does not say it; a noun with its article in the languages that have one. */
  reading: string;
  definition: string;
  /** The sentence in three parts, the word in the middle. */
  sentence: [before: string, word: string, after: string] | null;
  note: string;
  /** The book the sentence is from. */
  book: string;
}

/** The cards of the words and phrases, in their order. */
export async function cardTexts(language: string, { words, phrases }: AnkiItems): Promise<CardText[]> {
  await Promise.all([notes.load(language), loadWordTypes(language), loadNounTables(language)]);
  const types = wordTypesNow(language);
  const cards: CardText[] = [];
  for (let at = 0; at < words.length; at += READ_AT_ONCE) {
    cards.push(...(await Promise.all(words.slice(at, at + READ_AT_ONCE).map((word) => wordCard(language, word, types)))));
    await new Promise((resolve) => setTimeout(resolve));
  }
  return [...cards, ...phrases.map(phraseCard)];
}

/** Up to `count` of these words, those looked up last first. */
export function lookedUpLast(language: string, words: readonly string[], count: number): string[] {
  const among = new Set(words);
  const lately = Object.keys(allEncounters(language)).reverse().map((word) => vocabulary.levelWord(language, word));
  return [...new Set(lately)].filter((word) => among.has(word)).slice(0, count);
}

/** Whether the card's back says anything: with no definition, sentence or note, the card would ask with no answer. */
export const hasAnswer = ({ definition, sentence, note }: CardText): boolean => definition !== '' || sentence !== null || note !== '';

async function wordCard(language: string, word: string, types: WordTypes | null): Promise<CardText> {
  const shown = shownForm(language, word);
  const entry = (await keptDefinition(language, word)) ?? (shown === word ? null : await keptDefinition(language, shown));
  const definition = entry && fullDefinition(entry, pickedSense(language, word), (owner, kind) => typeRank(types, language, word, owner, kind));
  const met = lookedUpSentence(word, language);
  const around = met && splitAtWord(met.sentence, language, (key) => standsFor(key, word, language));
  return {
    guid: ownGuid({ language, kind: 'word', id: word }),
    phrase: false,
    known: isKnown(vocabulary.level(language, word)),
    word: shown,
    reading: entry?.definitions[0]?.readings?.[0] ?? readingOf(word, language) ?? (definition ? nounWithArticle(language, shown, definition.partOfSpeech) : ''),
    definition: definition?.text ?? '',
    sentence: around && [around.before, around.word, around.after],
    note: notes.get(language, word) ?? '',
    book: around ? met.book : '',
  };
}

/** A noun with its article, and in German its plural, as the word panel shows them: "la noche", "el agua (feminine)"; '' for any other word. */
function nounWithArticle(language: string, word: string, partOfSpeech: string): string {
  const { article, plural, after } = nounFactsFromTable(language, loadedParadigms(language), word, partOfSpeech) ?? {};
  if (!article) return '';
  const noun = `${article}${/['’]$/u.test(article) ? '' : ' '}${word}`;
  if (plural) return `${noun}, die ${plural}`;
  return after ? `${noun} (${after})` : noun;
}

function phraseCard(phrase: SavedPhrase): CardText {
  const { sentence } = phrase;
  const place = sentence === null ? undefined : phrasePlacesIn(sentence, phrase.text)[0];
  const around: CardText['sentence'] = sentence !== null && place ? [sentence.slice(0, place.start), sentence.slice(place.start, place.end), sentence.slice(place.end)] : null;
  return {
    guid: ownGuid({ language: phrase.language, kind: 'phrase', id: phrase.id }),
    phrase: true,
    known: isKnown(phrase.level),
    word: phrase.text,
    reading: '',
    definition: definitionOf(phrase)?.shown ?? '',
    sentence: around,
    note: phrase.note ?? '',
    book: around ? (phrase.book ?? '') : '',
  };
}

/** The card with its text as Anki reads it. */
export function ankiFields({ guid, known, word, reading, definition, sentence, note, book }: CardText): FreshCard {
  const marked = sentence ? `${asHtml(sentence[0])}<b>${asHtml(sentence[1])}</b>${asHtml(sentence[2])}` : '';
  return { guid, ...(known && { known }), fields: { word: asHtml(word), reading: asHtml(reading), definition: asHtml(definition), sentence: marked, note: asHtml(note), book: asHtml(book) } };
}
