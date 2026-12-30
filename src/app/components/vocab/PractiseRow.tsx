/**
 * "Practise 7 words" over Vocabulary's list, with the first of them in their highlights: readers who wanted to go over
 * their words looked here first (27 Dec 2026). It takes the words listed, so a level, a list or another filter chosen
 * by the reader is followed. Not shown when none of them is at a level that is practised (practice-offer.ts), but a mark
 * made in the list neither adds nor removes it: the word just pressed would move from under the finger.
 */
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { LevelConfig } from '../../../levels/config';
import { displayLevel } from '../../../levels/config';
import { phraseStore, type SavedPhrase } from '../../../phrases/store';
import { practiceLoaded } from '../../../practice/store';
import type { WordGroup } from '../../../vocab/groups';
import { shownForm } from '../../../vocab/shown-forms';
import { vocabulary } from '../../../vocab/vocabulary';
import { phrasesToPractise, offerLabel, wordsToPractise } from '../../practice-offer';
import { openPracticeRound, panel } from '../../state';
import { phraseIdOf } from '../../../practice/items';
import { Icon } from '../Icon';
import { LevelMark } from '../LevelMark';
import type { ListChoices } from './use-list-choices';

/** As many as can fit on the line; a word that does not fit whole is left out. */
const SAMPLES = 4;

interface Props {
  lang: string;
  config: LevelConfig;
  choices: ListChoices;
  /** What is listed: words, or the phrases while the list shows those. */
  words: readonly WordGroup[];
  phrases: readonly SavedPhrase[];
}

/** The button as each opening of Vocabulary begins it. While Vocabulary goes out it stays as it was, and so do the rows under it. */
export function PractiseRow(props: Props): JSX.Element | null {
  const open = panel.value === 'vocab';
  const openings = useRef(0);
  const wasOpen = useRef(false);
  const drawn = useRef<JSX.Element | null>(null);
  if (open && !wasOpen.current) openings.current++;
  wasOpen.current = open;
  if (open) drawn.current = <PractiseButton key={openings.current} {...props} />;
  return drawn.current;
}

function PractiseButton({ lang, config, choices, words, phrases }: Props): JSX.Element | null {
  const { showingPhrases, search, filter } = choices;
  // Not while searching: the button would come and go with each letter typed.
  const offered = !search;
  const loaded = practiceLoaded.value;
  const offer = useMemo(() => {
    if (!offered) return null;
    if (showingPhrases) return phrasesToPractise(lang, phrases.map((row) => row.id));
    return wordsToPractise(lang, words.flatMap((group) => [group.key, ...group.words.map((w) => w.word)]));
  }, [offered, loaded, showingPhrases, lang, config, words, phrases]);
  const items = offer?.items ?? [];
  const shown = useKeptUnderMarks(items.length > 0, [offered, lang, showingPhrases, filter, choices.shownList?.id, choices.everyBook, choices.notesOnly, choices.markedFilter].join('|'));
  if (offer === null || !shown) return null;
  const what = showingPhrases ? 'phrases' : 'words';
  return (
    <button type="button" class="vt-practise" disabled={items.length === 0} onClick={() => openPracticeRound(items, 'words')}>
      <Icon name="practice" size={20} />
      <span class="vt-practise-text">
        <span class="vt-practise-label">{items.length === 0 ? `No ${what} to practise` : offerLabel(offer, what)}</span>
        {/* With one level chosen, the list under it begins with these very words. */}
        {filter === 'all' && (
          <span class="vt-practise-samples book-lang" lang={lang} aria-hidden="true">
            {items.slice(0, SAMPLES).map((item) => (
              <Sample key={item} lang={lang} config={config} item={item} />
            ))}
          </span>
        )}
      </span>
      <Icon name="chevron-right" size={18} />
    </button>
  );
}

/** Whether the button is shown: as `has` says until the reader marks something, then as it was, until another list is shown. */
function useKeptUnderMarks(has: boolean, list: string): boolean {
  const kept = useRef({ list, shown: has, marked: false });
  if (kept.current.list !== list) kept.current = { list, shown: has, marked: false };
  if (!kept.current.marked) kept.current.shown = has;
  useEffect(() => {
    const mark = () => {
      kept.current.marked = true;
    };
    const stops = [vocabulary.subscribe(mark), phraseStore.subscribe(mark)];
    return () => stops.forEach((stop) => stop());
  }, []);
  return kept.current.shown;
}

function Sample({ lang, config, item }: { lang: string; config: LevelConfig; item: string }): JSX.Element {
  const id = phraseIdOf(item);
  const phrase = id === null ? undefined : phraseStore.get(lang, id);
  const level = phrase ? phrase.level : vocabulary.level(lang, item);
  return <LevelMark level={displayLevel(config, level)}>{phrase ? phrase.text : shownForm(lang, item)}</LevelMark>;
}
