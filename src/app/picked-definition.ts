/**
 * The definition the reader picked for a word, on whichever of its forms: Finnish "in the world, on earth", picked for
 * ihmettä while reading, is the definition of ihme in Vocabulary and Practice, and the other way round. The picks
 * themselves are kept per spelling (sense-picks.ts).
 *
 * A form can also be a word of its own: Italian porta is "door", and a form of portare. A pick for the one never
 * replaces a pick for the other, nor decides which of the two is meant (red-team, 26 Dec 2026: "door", picked for porta,
 * replaced "to wear", picked for portare).
 */
import { sameDefinition } from '../dictionary/wiktionary';
import { spellingKeyOf } from '../text/word-key';
import type { DictionaryEntry } from '../types';
import { definitionsOfOwner, ownerOf } from './definition-owner';
import { forgetPick, pickedSense, pickSense } from './sense-picks';
import { ownSpellings, spellingsOf, spellingsOfOwner } from './word-spellings';

const picksOn = (language: string, spellings: readonly string[]): string[] => [...new Set(spellings.flatMap((spelling) => pickedSense(language, spelling) ?? []))];

/** The definitions picked for the word, as text: its own first, then those picked on another form of it. */
export const definitionsPicked = (language: string, word: string): string[] => picksOn(language, spellingsOf(language, word));

/** Those picked for this very spelling. */
export const ownPicks = (language: string, word: string): string[] => picksOn(language, ownSpellings(language, word));

/** Whether the reader has picked a definition for the word or a form of it. */
export const hasPick = (language: string, word: string): boolean => definitionsPicked(language, word).length > 0;

/** Whether the definition shown for the word is one the reader picked. */
export const isPicked = (language: string, word: string, text: string | undefined): boolean =>
  text !== undefined && definitionsPicked(language, word).some((pick) => sameDefinition(text, pick));

/**
 * Keep the reader's pick for the word, chosen among the definitions of `entry`. It is kept for the dictionary word it
 * belongs to as well, and replaces what was picked on another form for that same dictionary word, so that the last pick
 * is the one every screen shows. Returns the undo.
 */
export function pickDefinition(language: string, word: string, text: string, entry: DictionaryEntry | null): () => void {
  const own = spellingKeyOf(word, language);
  const owner = entry ? ownerOf(entry, text) : word;
  const ownerSpelling = spellingKeyOf(owner, language);
  const alternatives = entry ? definitionsOfOwner(entry, owner) : [];
  /** Another form's pick is replaced only by one of the same dictionary word; none is kept there but for that word. */
  const takesPick = (spelling: string, pick: string | null) =>
    pick === null ? spelling === ownerSpelling && owner !== entry?.word : alternatives.some((other) => sameDefinition(other, pick));
  const before = [...new Set([own, ...spellingsOfOwner(language, owner)])]
    .map((spelling) => ({ spelling, pick: pickedSense(language, spelling) }))
    .filter(({ spelling, pick }) => spelling === own || takesPick(spelling, pick));
  for (const { spelling } of before) pickSense(language, spelling, text);
  return () => {
    for (const { spelling, pick } of before) {
      if (pick === null) forgetPick(language, spelling);
      else pickSense(language, spelling, pick);
    }
  };
}
