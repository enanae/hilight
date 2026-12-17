/**
 * A word's history on its page in Vocabulary: drawn, not told (story WH3, study B), in its own History tab (option C of
 * the Context tab round, picked 8 Dec: the top bar holds only the word, so it stays short at every text size). The tab
 * is there only when the word has a history (useWordHistory).
 *
 * - Steps back in time: a path down the page, oldest at the top, each step a dot on a line with the word in the book's
 *   typeface and its language beside it, ending at the word itself, filled.
 * - Built from parts (un- + glauben + -lich): each part a button with its short definition under it; a press opens
 *   the part's own page, as a relative in the family tree does.
 * - Chinese and Japanese words of several characters, and Korean words of several syllables written with Hanja (기초적
 *   基礎的: 기 基 "foundation" + 초 礎 "cornerstone" + 적 的 "-ic"; Ane, 14 Dec 2026): each character a button with its reading in this word and its
 *   meaning, then the page's first sentence. A word whose page tells no history is drawn so too, with no sentence. Both come from the family file (WF6), whose meaning is one that fits the
 *   character's words; a character the file has no fitting meaning for shows none, rather than the dictionary's first
 *   (館 "hotel" in 図書館). A character the file lacks is looked up as before.
 * - Anything else: the first sentence, in words.
 * When Wiktionary says more, "Read more on Wiktionary" opens the page there; the long text is never shown here.
 * A word with no history shows nothing at all, and nothing is shown while it is being fetched.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { wiktionaryPageUrl } from '../../../dictionary/wiktionary';
import { historyFor, readableHistory, type HistoryPart, type WordHistory as History } from '../../../dictionary/wiktionary-history';
import { drawnAsCharacters, fetchWordHistory, keptHistory } from '../../../dictionary/word-history';
import { characterFacts, koreanHanja, type FamilyData } from '../../../families/families';
import type { DictionaryEntry } from '../../../types';
import { useFamilies } from './FamilyTree';
import { fittingDefinition, fittingGloss, useLookup } from './meaning';

/** Languages whose words are drawn as their characters, when the page names no steps or parts. */
const CHARACTER_LANGUAGES = /^(ja|zh|ko)/;
const HAN = /\p{Script=Han}/u;

/** A part as drawn: for a character, its reading, and whether the family file settled its meaning (no lookup then). */
interface DrawnPart extends HistoryPart {
  reading?: string;
  settled?: boolean;
}

/** A history and the word it is the history of: the word itself, or its dictionary form. */
export type ShownHistory = History & { of: string };

/**
 * The history above the shown definition; undefined while it is fetched, null when there is none. A form of another word
 * (`lemma`: Arabic طيور, plural of طير; Spanish hicimos) whose own page tells no history of its own takes its
 * dictionary form's: such pages say at most "See the etymology of the corresponding lemma form".
 */
export function useWordHistory(language: string, word: string | null, shownPartOfSpeech: string | null, lemma: string | null = null): ShownHistory | null | undefined {
  const heading = headingOf(shownPartOfSpeech);
  const pick = (of: string, groups: ReturnType<typeof keptHistory>): ShownHistory | null => {
    const found = groups ? historyFor(groups, heading) : null;
    return found ? { ...found, of } : null;
  };
  // A Chinese or Japanese compound, or a Korean word written with Hanja, whose page tells no history is drawn as its characters alone.
  const families = useFamilies(/^ko/.test(language) ? language : '');
  const drawn = (of: string) => drawnAsCharacters(language, of) || hanjaParts(families, of).length >= 2;
  const characters = (): ShownHistory | null => (word !== null && drawn(word) ? { first: '', more: false, steps: [], parts: [], of: word } : null);
  const known = () => (word === null ? null : (pick(word, keptHistory(language, word)) ?? (lemma ? pick(lemma, keptHistory(language, lemma)) : null) ?? characters()));
  // Undefined while the word's history is still asked for and none is kept: the Origin tab waits in its place.
  const [history, setHistory] = useState<ShownHistory | null | undefined>(() => (word === null ? null : (known() ?? undefined)));
  useEffect(() => {
    // No word: nothing is asked for (the word panel asks only once its page is open).
    if (word === null) return setHistory(null);
    const controller = new AbortController();
    setHistory(known() ?? undefined);
    const ask = async (of: string) => {
      const answer = await fetchWordHistory(language, of, controller.signal);
      return answer.kind === 'found' ? pick(of, answer.groups) : null;
    };
    void (async () => {
      const own = await ask(word);
      const shown = own ?? (lemma && lemma !== word && !controller.signal.aborted ? await ask(lemma) : null);
      if (!controller.signal.aborted) setHistory(shown ?? characters());
    })();
    return () => controller.abort();
  }, [language, word, shownPartOfSpeech, lemma, families]);
  return history;
}

/** "verb" → "Verb", the page's heading for it. */
function headingOf(partOfSpeechName: string | null): string | null {
  return partOfSpeechName ? partOfSpeechName.charAt(0).toUpperCase() + partOfSpeechName.slice(1) : null;
}

/** The History tab's page: the drawing, the page's first sentence where the drawing does not say it, and the link to the rest. */
export function WordHistory(props: { history: History; language: string; word: string; onOpenWord(word: string, definition?: string): void }): JSX.Element {
  const { history, language, word } = props;
  const families = useFamilies(CHARACTER_LANGUAGES.test(language) ? language : '');
  const characters = history.parts.length === 0 && history.steps.length === 0 && CHARACTER_LANGUAGES.test(language) ? charactersOf(word, families) : [];
  let picture: JSX.Element | null = null;
  if (history.parts.length >= 2) picture = <Parts parts={history.parts} whole={word} language={language} onOpenWord={props.onOpenWord} />;
  else if (characters.length >= 2) picture = <Parts parts={characters} whole={word} language={language} onOpenWord={props.onOpenWord} />;
  else if (history.steps.length > 0) picture = <Steps history={history} word={word} language={language} />;
  return (
    <section class="vt-history" aria-label="Word history">
      {picture}
      {(!picture || characters.length >= 2) && history.first && <p class="vt-history-line">{readableHistory(history.first)}</p>}
      {history.more && (
        <a class="btn btn-secondary vt-history-more" href={`${wiktionaryPageUrl(word, language).split('#')[0]}#Etymology`} target="_blank" rel="noopener noreferrer">
          Read more on Wiktionary
        </a>
      )}
    </section>
  );
}

/** A Chinese or Japanese word's characters, with their readings and fitting meanings where the family file has them. */
function charactersOf(word: string, families: ReturnType<typeof useFamilies>): DrawnPart[] {
  if (families?.kind === 'syllables') return hanjaParts(families, word);
  if (families?.kind !== 'characters') return [...word].filter((c) => HAN.test(c)).map((c) => ({ word: c }));
  return characterFacts(families, word).map((facts) => ({ word: facts.character, reading: facts.reading, gloss: facts.meaning, settled: facts.known }));
}

/** A Korean word's Hanja, each with its sound in this word and its meaning: none for a word the file has no Hanja for. */
function hanjaParts(families: FamilyData | null, word: string): DrawnPart[] {
  if (families?.kind !== 'syllables') return [];
  const hanja = koreanHanja(families, word);
  if (!hanja) return [];
  const sounds = [...word];
  return [...hanja].flatMap((char, i) => {
    if (!HAN.test(char)) return [];
    const meaning = families.hanja[char]?.[1];
    return [{ word: char, reading: sounds[i], gloss: meaning, settled: meaning !== undefined }];
  });
}

/** Oldest on the left, the word itself last. */
function Steps({ history, word, language }: { history: History; word: string; language: string }): JSX.Element {
  const steps = history.steps;
  return (
    <ol class="vt-history-steps" aria-label={readableHistory(history.first)}>
      {steps.map((step) => (
        <li key={`${step.language}${step.word}`} class="vt-history-step">
          <span class="vt-history-dot" aria-hidden="true" />
          <span class="vt-history-word-line">
            <i class="vt-history-word book-lang" dir="auto">{step.word}</i>
            {step.reading && <span class="vt-history-reading">{step.reading}</span>}
          </span>
          <span class="vt-history-language">{step.gloss ? `${step.language}, “${step.gloss}”` : step.language}</span>
        </li>
      ))}
      <li class="vt-history-step now">
        <span class="vt-history-dot" aria-hidden="true" />
        <span class="vt-history-word book-lang" lang={language}>
          {word}
        </span>
        <span class="vt-history-language">Today</span>
      </li>
    </ol>
  );
}

/** The parts a word (`whole`) is built from, or its characters, joined by "+": each opens its own page. */
function Parts({ parts, whole, language, onOpenWord }: { parts: DrawnPart[]; whole: string; language: string; onOpenWord(word: string, definition?: string): void }): JSX.Element {
  const wholeFound = useLookup(language, whole, 0);
  const wholeEntry = wholeFound?.ok ? wholeFound.entry : null;
  return (
    <ul class="vt-history-parts">
      {parts.map((part, i) => (
        <li key={`${i}${part.word}`}>
          {i > 0 && (
            <span class="vt-history-plus" aria-hidden="true">
              +
            </span>
          )}
          <Part part={part} whole={wholeEntry} language={language} onOpen={(definition) => onOpenWord(part.word, definition)} />
        </li>
      ))}
    </ul>
  );
}

/**
 * One part. A part whose meaning the family file settled is drawn as it is; any other is looked up first. A press
 * opens the part's page on the definition drawn under it (bajo "under", not its first, "short").
 */
function Part({ part, whole, language, onOpen }: { part: DrawnPart; whole: DictionaryEntry | null; language: string; onOpen(definition?: string): void }): JSX.Element {
  return part.settled ? (
    <PartButton part={part} gloss={part.gloss ?? ''} language={language} onOpen={() => onOpen(part.gloss)} />
  ) : (
    <LookedUpPart part={part} whole={whole} language={language} onOpen={onOpen} />
  );
}

/** A part the page gives no gloss for: the definition of it that fits the whole word (debajo: bajo "under", not "short"). */
function LookedUpPart({ part, whole, language, onOpen }: { part: DrawnPart; whole: DictionaryEntry | null; language: string; onOpen(definition?: string): void }): JSX.Element {
  const found = useLookup(language, part.word, 0);
  const fitting = found?.ok ? fittingDefinition(found.entry, whole) : undefined;
  const gloss = part.gloss ?? (found?.ok ? fittingGloss(found.entry, whole) : '');
  return <PartButton part={part} gloss={gloss} language={language} onOpen={() => onOpen(part.gloss ?? fitting?.text)} />;
}

/** The word in the book's typeface, a character's reading over it, its short definition under it. */
function PartButton({ part, gloss, language, onOpen }: { part: DrawnPart; gloss: string; language: string; onOpen(): void }): JSX.Element {
  return (
    <button type="button" class="vt-history-part" onClick={onOpen}>
      {part.reading && <span class="vt-history-part-reading">{part.reading}</span>}
      <span class="vt-history-part-word book-lang" lang={language}>
        {part.word}
      </span>
      {gloss && <span class="vt-history-part-gloss">{gloss}</span>}
    </button>
  );
}
