/** Exporting the reader's words and phrases to Anki, as a file that Anki opens. */
import { signal } from '@preact/signals';
import { getKeptCards, putKeptCards } from '../anki/db';
import { datedCards } from '../anki/kept-cards';
import { ankiPackage, type AnkiCard } from '../anki/package';
import { readStored, writeStored } from '../storage';
import { isRightToLeft } from '../text/script';
import { ankiFields, cardTexts, hasAnswer, type AnkiFront, type AnkiItems } from './anki-cards';
import { download, shareFile, type Shared } from './hand-over-file';
import { languageName } from './state';

export const ANKI_FRONT_KEY = 'hilight-anki-front';

/** What the front of each card shows, as picked last: a new pick writes every card anew. */
export const ankiFront = signal<AnkiFront>(readStored(ANKI_FRONT_KEY) === 'sentence' ? 'sentence' : 'word');

export function pickAnkiFront(front: AnkiFront): void {
  ankiFront.value = front;
  writeStored(ANKI_FRONT_KEY, front);
}

/** The deck's name in Anki, which the file has too. */
export const ankiDeckName = (language: string): string => `HiLight ${languageName(language)}`;

export interface AnkiExport {
  shared: Shared;
  /** How many words and how many phrases have a card in the file. */
  words: number;
  phrases: number;
  /** How many of the cards have no definition. */
  noDefinition: number;
  /** How many words and phrases are not in the file, as a card would have nothing on its back. */
  leftOut: number;
}

/** Make the file and hand it over. With no card to make, there is no file. */
export async function exportToAnki(language: string, items: AnkiItems): Promise<AnkiExport> {
  const now = Date.now();
  const all = await cardTexts(language, items);
  const texts = all.filter(hasAnswer);
  const phrases = texts.filter(({ phrase }) => phrase).length;
  const counts = { words: texts.length - phrases, phrases, noDefinition: texts.filter(({ definition }) => definition === '').length, leftOut: all.length - texts.length };
  if (texts.length === 0) return { shared: 'not-shared', ...counts };
  const cards = datedCards(texts.map((text) => ankiFields(text, ankiFront.peek())), await cardsBefore(language), now);
  const name = ankiDeckName(language);
  const bytes = await ankiPackage({ language, name, rtl: isRightToLeft(language), cards }, now);
  const file = new File([bytes as Uint8Array<ArrayBuffer>], `${name}.apkg`, { type: 'application/octet-stream' });
  const shared = await shareFile(file);
  if (shared === 'not-shared') download(file);
  if (shared !== 'cancelled') await keep(language, cards);
  return { shared, ...counts };
}

/** The last export's cards by their guid; none where this browser keeps nothing. */
async function cardsBefore(language: string): Promise<Map<string, AnkiCard>> {
  const kept = await getKeptCards(language).catch(() => []);
  return new Map(kept.map((card) => [card.guid, card]));
}

async function keep(language: string, cards: readonly AnkiCard[]): Promise<void> {
  try {
    await putKeptCards(cards.map((card) => ({ ...card, language })));
  } catch (error) {
    // The file is made: only the next export writes every card anew.
    console.error('[anki] the exported cards could not be kept:', error);
  }
}
