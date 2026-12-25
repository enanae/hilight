/**
 * What HiLight's own cards bring back besides the words: phrases, notes, and the text on each card. The text is kept as
 * the card's last export (anki/kept-cards.ts): an export from this device then leaves alone what another device wrote
 * on the card, or the reader in Anki.
 */
import type { KeptCard } from '../../anki/db';
import { plainText } from '../../anki/field-text';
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
  const text = (name: keyof AnkiFields) => note.fields[fields.indexOf(FIELD_NAMES[name])] ?? '';
  return { word: text('word'), reading: text('reading'), definition: text('definition'), sentence: text('sentence'), note: text('note'), book: text('book') };
}

export function createOwnCards(language: string) {
  const found: FromOwnCards = { phrases: new Map(), notes: new Map(), phrasesAlready: [], cards: [] };

  function addPhrase(id: string, texts: AnkiFields, level: Level): void {
    if (phraseStore.get(language, id)) return void found.phrasesAlready.push(plainText(texts.word));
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
  }

  return {
    add(own: OwnCard, note: AnkiNote, fields: readonly string[], level: Level): void {
      const texts = textsOf(note, fields);
      found.cards.push({ guid: note.guid, language, fields: texts, changed: note.changed, seen: null });
      if (own.kind === 'phrase') return addPhrase(own.id, texts, level);
      const text = cleanNoteText(plainText(texts.note));
      if (text && notes.get(language, own.id) === null) found.notes.set(own.id, text);
    },
    found: (): FromOwnCards => found,
  };
}
