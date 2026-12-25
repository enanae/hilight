/** Exporting the reader's words and phrases to Anki, as a file that Anki opens. */
import { signal } from '@preact/signals';
import { datedLook, type AnkiFront, type AnkiLook } from '../anki/collection';
import { getKeptCards, getKeptLook, keepExport } from '../anki/db';
import { datedCards, type LastCard } from '../anki/kept-cards';
import { ankiPackage } from '../anki/package';
import { readStored, writeStored } from '../storage';
import { isRightToLeft } from '../text/script';
import { ankiFields, cardTexts, hasAnswer, type AnkiItems, type CardText } from './anki-cards';
import { download, shareFile, type Shared } from './hand-over-file';
import { languageName } from './state';

export const ANKI_FRONT_KEY = 'hilight-anki-front';

/** What the front of each card shows, as picked last. */
export const ankiFront = signal<AnkiFront>(readStored(ANKI_FRONT_KEY) === 'sentence' ? 'sentence' : 'word');

export function pickAnkiFront(front: AnkiFront): void {
  ankiFront.value = front;
  writeStored(ANKI_FRONT_KEY, front);
}

/** The deck's name in Anki, which the file has too. */
export const ankiDeckName = (language: string): string => `HiLight ${languageName(language)}`;

/** The cards an export would make, known before the reader asks for the file. */
export interface AnkiCards {
  texts: CardText[];
  before: ReadonlyMap<string, LastCard>;
  /** How many words and how many phrases have a card in the file. */
  words: number;
  phrases: number;
  /** The words and phrases whose cards have no definition. */
  noDefinition: string[];
  /** The words and phrases that are not in the file, as a card would have nothing on its back. */
  leftOut: string[];
}

export async function cardsToExport(language: string, items: AnkiItems): Promise<AnkiCards> {
  const before = await cardsBefore(language);
  const all = await cardTexts(language, items);
  // A card with an answer in Anki stays in the export, also where this device has none for it (a word imported from Anki).
  const hasBack = (text: CardText) => hasAnswer(text) || before.has(text.guid);
  const texts = all.filter(hasBack);
  const wordsOf = (cards: CardText[]) => cards.map(({ word }) => word);
  const phrases = texts.filter(({ phrase }) => phrase).length;
  return {
    texts,
    before,
    words: texts.length - phrases,
    phrases,
    noDefinition: wordsOf(texts.filter(({ guid, definition }) => definition === '' && !before.get(guid)?.fields.definition)),
    leftOut: wordsOf(all.filter((text) => !hasBack(text))),
  };
}

/** Make the file and hand it over. */
export async function exportToAnki(language: string, { texts, before }: AnkiCards): Promise<Shared> {
  const now = Date.now();
  const cards = datedCards(texts.map(ankiFields), before, now);
  const look = datedLook(ankiFront.peek(), await getKeptLook(language).catch(() => undefined), now);
  const name = ankiDeckName(language);
  const bytes = await ankiPackage({ language, name, rtl: isRightToLeft(language), look, cards }, now);
  const file = new File([bytes as Uint8Array<ArrayBuffer>], `${name}.apkg`, { type: 'application/octet-stream' });
  const shared = await shareFile(file);
  if (shared === 'not-shared') download(file);
  if (shared !== 'cancelled') await keep(language, cards, look);
  return shared;
}

/** The last export's cards by their guid; none where this browser keeps nothing. */
async function cardsBefore(language: string): Promise<Map<string, LastCard>> {
  const kept = await getKeptCards(language).catch(() => []);
  return new Map(kept.map((card) => [card.guid, card]));
}

async function keep(language: string, cards: readonly LastCard[], look: AnkiLook): Promise<void> {
  try {
    await keepExport(language, cards, look);
  } catch (error) {
    // The file is made: only the next export writes every card anew.
    console.error('[anki] the exported cards could not be kept:', error);
  }
}
