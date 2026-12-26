import { useEffect, useMemo, useState } from 'preact/hooks';
import { whenIdle } from '../../../browser-turns';
import { cachedEntry, peekDefinition, sourceOf } from '../../../dictionary/definition-memory';
import { typeRank, useWordTypes, type WordTypes } from '../../../dictionary/word-types';
import { withoutAccents } from '../../../text/word-key';
import { readingOf } from '../../../text/word-reading';
import { KNOWN } from '../../../types';
import { writtenWord, type WordGroup } from '../../../vocab/groups';
import { vocabulary } from '../../../vocab/vocabulary';
import { pickedSense } from '../../sense-picks';
import { shortGloss } from './meaning';
import { rowWords } from './search-folds';

/** How many rows are read at a time, and after how many the list is searched again with what was read so far. */
const READ_STEP = 50;
const SHOW_STEP = 1000;
/** The longest wait for a pause before each step, where the browser can say when it has one. */
const IDLE_WAIT_MS = 200;

/** What a row is found by besides its spelling: the definition shown beside it, and how it is read. */
export interface RowDetails {
  definition: string;
  reading: string;
}

/** A definition as it is searched: small letters, its words one space apart, and a space before the first. */
export const searchedDefinition = (text: string): string => ` ${(text.toLowerCase().match(/[\p{L}\p{M}\p{N}'’]+/gu) ?? []).join(' ')}`;

/** Katakana as hiragana, so that a word typed in either finds a reading in the other. */
const asHiragana = (text: string): string => text.replace(/[ァ-ヶ]/gu, (kana) => String.fromCharCode(kana.charCodeAt(0) - 0x60));

/** A reading as it is typed: pinyin without tones, spaces and apostrophes, ü as u or v ("nǚ'ér": nuer, nver); kana as hiragana. */
export const searchedReading = (text: string): string => asHiragana(withoutAccents(text.toLowerCase())).replace(/[^\p{L}\p{M}ー]/gu, '').replaceAll('v', 'u');

/** The shortest text that is looked for in definitions and in readings: one or two letters start a word in most of them. */
const MIN_DEFINITION_QUERY = 3;
const MIN_READING_QUERY = 2;

/** Whether what is typed starts a word of the row's definition ("giraffe", not "raff"), or starts its reading ("changjing"). */
export function matchesDetails(details: RowDetails | undefined, typed: string): boolean {
  if (!details) return false;
  const definition = searchedDefinition(typed);
  const reading = searchedReading(typed);
  return (
    (definition.length > MIN_DEFINITION_QUERY && details.definition.includes(definition)) ||
    (reading.length >= MIN_READING_QUERY && details.reading.startsWith(reading))
  );
}

const NONE_READ: ReadonlyMap<string, RowDetails> = new Map();

/** The definition shown beside the row (useRowGloss), where this device keeps it, and the row's reading. */
async function detailsOf(lang: string, group: WordGroup, types: WordTypes | null): Promise<RowDetails> {
  const word = writtenWord(group);
  const entry = peekDefinition(lang, word) ?? (await cachedEntry(lang, word, sourceOf(lang).source));
  const gloss = entry ? shortGloss(entry, pickedSense(lang, word), (owner, kind) => typeRank(types, lang, word, owner, kind)) : '';
  return { definition: searchedDefinition(gloss), reading: searchedReading(readingOf(word, lang) ?? '') };
}

/** The rows of the reader's own words, the ones still being learned first: those are searched for most. */
function ownRows(lang: string, groups: readonly WordGroup[]): WordGroup[] {
  const levels = new Map(vocabulary.saved(lang).map((saved) => [saved.word, saved.level]));
  const levelOf = (group: WordGroup) => rowWords(group).map((word) => levels.get(word)).find((level) => level !== undefined);
  const own = groups.filter((group) => levelOf(group) !== undefined);
  return [...own.filter((group) => levelOf(group) !== KNOWN), ...own.filter((group) => levelOf(group) === KNOWN)];
}

/**
 * The details of the reader's own words, read from this device once something is typed in the search: a reader often
 * remembers only the English of a word, or how it sounds, and cannot type its characters (first-hour visits, 25 Dec
 * 2026: four of six simulated readers gave up on "giraffe", "changjinglu" and ほえ). Saved phrases were found so already.
 *
 * `reading`: they are still being read for this search, so a word may yet be found. The list then does not say that no
 * word matches (first-hour visit, 25 Dec 2026: "ankle" matched nothing, and Knöchel a moment later).
 */
export function useSearchDetails(lang: string, groups: readonly WordGroup[], searching: boolean): { details: ReadonlyMap<string, RowDetails>; reading: boolean } {
  const types = useWordTypes(lang);
  const read = useMemo(() => new Map<string, RowDetails>(), [lang, types]);
  const [shown, setShown] = useState(NONE_READ);
  const [allRead, setAllRead] = useState(false);
  useEffect(() => {
    if (read.size === 0) {
      setShown(NONE_READ);
      setAllRead(false);
    }
    if (!searching) {
      // Read afresh at the next search: a word may have another definition by then, looked up or picked by the reader.
      read.clear();
      setShown(NONE_READ);
      setAllRead(false);
      return;
    }
    let live = true;
    const readDetails = async () => {
      const rows = ownRows(lang, groups).filter((group) => !read.has(group.key));
      for (let start = 0; start < rows.length; start += READ_STEP) {
        // The reader waits for this on screen, so Safari, which cannot say when it is idle, waits no longer than the reads do.
        await whenIdle(IDLE_WAIT_MS, 0);
        if (!live) return;
        const step = rows.slice(start, start + READ_STEP);
        const details = await Promise.all(step.map((group) => detailsOf(lang, group, types)));
        step.forEach((group, i) => read.set(group.key, details[i]!));
        const last = start + READ_STEP >= rows.length;
        if (live && (last || (start + READ_STEP) % SHOW_STEP === 0)) setShown(new Map(read));
      }
    };
    // A definition that cannot be read is not searched; the search is over all the same.
    void readDetails().catch(() => {}).then(() => live && setAllRead(true));
    return () => void (live = false);
  }, [searching, lang, groups, types, read]);
  return { details: shown, reading: searching && !allRead };
}
