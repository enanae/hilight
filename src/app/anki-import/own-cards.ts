/**
 * What HiLight's own cards bring back besides the words: phrases, notes, and the text on each card. The text is kept as
 * the card's last export (anki/kept-cards.ts), for the words that are new here: when this device changes a card later,
 * the parts it does not know stay on it.
 */
import type { KeptCard } from '../../anki/db';
import { FIRST_EXPORT } from '../../anki/kept-cards';
import { onlyText, plainText } from '../../anki/field-text';
import type { OwnCard } from '../../anki/own-card';
import type { AnkiFields } from '../../anki/package';
import type { AnkiNote } from '../../anki/read-package';
import { cleanNoteText } from '../../notes/store';
import { notes } from '../../notes/notes';
import { cleanPhrase, phraseStore, type SavedPhrase } from '../../phrases/store';
import type { Level } from '../../types';

export interface FromOwnCards {
  /** Phrases not saved here, by their id. */
  phrases: Map<string, SavedPhrase>;
  /** Notes on words that have none here, by the word. */
  notes: Map<string, string>;
  /** The phrases saved here already. */
  phrasesAlready: string[];
  cards: KeptCard[];
}

/** The names of the fields as Export to Anki writes them (anki/collection.ts). The reader may have moved them in Anki. */
const FIELD_NAMES: Record<keyof AnkiFields, string> = { word: 'Word', reading: 'Reading', definition: 'Definition', sentence: 'Sentence', note: 'Note', book: 'Book' };

function textsOf(note: AnkiNote, fields: readonly string[]): AnkiFields {
  const text = (name: keyof AnkiFields) => onlyText(note.fields[fields.indexOf(FIELD_NAMES[name])] ?? '');
  return { word: text('word'), reading: text('reading'), definition: text('definition'), sentence: text('sentence'), note: text('note'), book: text('book') };
}

export function createOwnCards(language: string) {
  const found: FromOwnCards = { phrases: new Map(), notes: new Map(), phrasesAlready: [], cards: [] };

  /** Returns whether the phrase is new here. */
  function addPhrase(id: string, texts: AnkiFields, level: Level): boolean {
    if (phraseStore.get(language, id)) {
      found.phrasesAlready.push(plainText(texts.word));
      return false;
    }
    const phrase = cleanPhrase({
      language,
      text: plainText(texts.word),
      words: id.split(' '),
      // The card does not say whether the dictionary, a translation or the reader gave it: the dictionary's entry may still come above it.
      translation: plainText(texts.definition) || null,
      sentence: plainText(texts.sentence) || null,
      book: plainText(texts.book) || null,
      note: plainText(texts.note),
      level,
      saved: new Date().toISOString(),
    });
    if (phrase) found.phrases.set(id, { ...phrase, inSentence: true });
    return phrase !== null;
  }

  function addNote(word: string, text: string): void {
    if (text && notes.get(language, word) === null) found.notes.set(word, text);
  }

  return {
    /** `isNew`: the card's word has no level here yet. */
    add(own: OwnCard, note: AnkiNote, fields: readonly string[], level: Level, isNew: boolean): void {
      const texts = textsOf(note, fields);
      if (own.kind === 'word') addNote(own.id, cleanNoteText(plainText(texts.note)));
      const kept = own.kind === 'phrase' ? addPhrase(own.id, texts, level) : isNew;
      if (kept) found.cards.push({ guid: note.guid, language, fields: texts, changed: FIRST_EXPORT, seen: null });
    },
    found: (): FromOwnCards => found,
  };
}
