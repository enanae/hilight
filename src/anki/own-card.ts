/** The cards that Export to Anki made (app/anki-cards.ts), known by their guid: it names the word or phrase as it is saved. */

export interface OwnCard {
  language: string;
  kind: 'word' | 'phrase';
  /** The word, or the phrase's id. */
  id: string;
}

const GUID = /^hilight-(.+?)-(word|phrase)-(.+)$/su;

export const ownGuid = ({ language, kind, id }: OwnCard): string => `hilight-${language}-${kind}-${id}`;

/** Which of the reader's words or phrases a card is, or null for a card HiLight did not make. */
export function ownCard(guid: string): OwnCard | null {
  const [, language, kind, id] = GUID.exec(guid) ?? [];
  return language && id ? { language, kind: kind as OwnCard['kind'], id } : null;
}
