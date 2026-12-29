/**
 * Spellings that follow another word since version 2.5.0 and that no table says so of, one on each line of
 * checked-at-update/: Turkish "hatırlatıyor" (reminds) was a form of hatırlamak (to remember) and is one of hatırlatmak
 * now. Words the table does not list are found by their endings, so the forms of a marked word cannot be named from the
 * table alone, and "hatırlatıyor", marked with the rest of a chapter, showed no level after the update
 * (app/keep-shown-levels.ts).
 *
 * The lists hold what was found among the words of the tables, of news and of the free books, and for Turkish, Polish
 * and Russian among the words of film subtitles that occur 20 times or more. They are read once per language, at the
 * update.
 */
import { wordLists } from '../text/word-lists';

const files = wordLists(import.meta.glob('./checked-at-update/*.txt', { query: '?raw', import: 'default' }), (text) => text.split('\n').filter(Boolean));

/** The language's spellings to check, [] where it has none; null when they could not be read. Never rejects. */
export const spellingsToCheck = async (language: string): Promise<readonly string[] | null> => (files.has(language) ? files.load(language) : []);
