/** What an import will do with a file, and what the reader can choose about it, on one page (AnkiImportSheet.tsx). */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { importPlan } from '../../anki-import/apply';
import { decksOfOthers, type AnkiFile, type CardGroup } from '../../anki-import/file';
import { importsNothing, KNOWN_FROM_DAYS, learningLevel, planImport, type ImportPlan, type WordAtLevel } from '../../anki-import/plan';
import { KNOWN, type Level } from '../../../types';
import { formatCount, wordsAndPhrases } from '../../format';
import { languageName } from '../../state';
import { levels, showError } from '../../state';
import { whileWorking } from '../../while-working';
import { LevelMark, levelName } from '../LevelMark';
import { PickOne } from '../PickOne';
import { TickRow } from '../settings/parts';
import { AnkiImported } from './AnkiImported';
import { AnkiLineOfCard, seemsWrongLine } from './AnkiLineOfCard';
import { AllWords, FoldedList, FoldedWords, SomeWords } from './AnkiWords';
import { StepShown } from './StepShown';

/** What the reader has chosen, and what an import would do with it. */
export function useAnkiPlan(file: AnkiFile, language: string) {
  const [groups, setGroups] = useState<readonly CardGroup[]>(file.groups);
  const [decksOff, setDecksOff] = useState<ReadonlySet<string>>(() => decksOfOthers(file.groups));
  const [levelForAll, setLevelForAll] = useState<Level | null>(() => (file.levelsFrom === 'nothing' ? learningLevel() : null));
  const [notStudied, setNotStudied] = useState(false);
  const [raiseTicked, setRaise] = useState(false);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const chosen = groups.filter(({ deck, field }) => field !== null && !decksOff.has(deck));
  useEffect(() => {
    let left = false;
    void planImport(language, chosen, file.levelsFrom, { levelForAll, notStudied }).then((made) => !left && setPlan(made));
    return () => void (left = true);
  }, [groups, decksOff, levelForAll, notStudied, language]);
  // With nothing new in the file, what the reader came for is to mark the words they have learned since.
  const raise = raiseTicked || (plan !== null && onlyRaises(plan));
  /** Take the words from another field, on every card of the same kind. */
  const setField = ({ kind }: CardGroup, field: number) => setGroups(groups.map((group) => (group.kind === kind && group.field !== null ? { ...group, field } : group)));
  const switchDeck = (deck: string) => setDecksOff(new Set(decksOff.has(deck) ? [...decksOff].filter((off) => off !== deck) : [...decksOff, deck]));
  return { file, groups, chosen, decksOff, switchDeck, levelForAll, setLevelForAll, notStudied, setNotStudied, raise, setRaise, plan, setField };
}
export type AnkiPlan = ReturnType<typeof useAnkiPlan>;

/** Whether words now known in Anki are all that the file has for HiLight. */
const onlyRaises = (plan: ImportPlan): boolean => importsNothing(plan, false) && plan.knownInAnki.size > 0;

const atKnown = (words: ReadonlyMap<string, WordAtLevel>): WordAtLevel[] => [...words.values()].map(({ shown }) => ({ shown, level: KNOWN }));

interface Done {
  plan: ImportPlan;
  raised: WordAtLevel[];
  undo(): Promise<void>;
}

export function AnkiImportChoices({ file, language, onChanged }: { file: AnkiFile; language: string; onChanged(): void }): JSX.Element {
  const choices = useAnkiPlan(file, language);
  const { plan, raise } = choices;
  const [done, setDone] = useState<Done | null>(null);
  if (done) return <AnkiImported {...done} language={language} />;
  if (!plan) return <p role="status">Reading the cards…</p>;
  const start = async () => {
    try {
      const undo = await importPlan(language, plan, raise);
      setDone({ plan, raised: raise ? atKnown(plan.knownInAnki) : [], undo: () => undo().then(onChanged) });
      onChanged();
    } catch (error) {
      console.error('[anki] import failed:', error);
      showError('HiLight could not finish the import. Please try again.');
    }
  };
  const wrongLine = seemsWrongLine(choices, plan);
  return (
    <StepShown class="anki-plan">
      {onlyRaises(plan) ? <KnownSince plan={plan} language={language} /> : <NewWords plan={plan} language={language} />}
      <StaysAsItIs choices={choices} plan={plan} language={language} />
      <Decks choices={choices} language={language} />
      {plan.words.size + plan.phrases.size > 0 && <LevelChoice choices={choices} />}
      <AnkiLineOfCard choices={choices} plan={plan} language={language} />
      <LeftOut choices={choices} plan={plan} language={language} />
      <div class="anki-export anki-now">
        <button type="button" class={`btn ${wrongLine ? 'btn-secondary' : 'btn-primary'} block-button`} disabled={importsNothing(plan, raise)} onClick={whileWorking(start)}>
          {importLabel(plan, raise)}
        </button>
      </div>
    </StepShown>
  );
}

const words = (n: number): string => wordsAndPhrases(n, 0);

function importLabel({ words: found, phrases, notes, knownInAnki }: ImportPlan, raise: boolean): string {
  const count = wordsAndPhrases(found.size, phrases.size);
  const raised = raise && knownInAnki.size > 0 ? knownInAnki.size : 0;
  const known = levelName(levels.value, KNOWN);
  if (count) return raised ? `Import ${count}, change ${formatCount(raised)} to ${known}` : `Import ${count}`;
  if (raised) return `Change ${words(raised)} to ${known}`;
  if (notes.size > 0) return notes.size === 1 ? 'Import 1 note' : `Import ${formatCount(notes.size)} notes`;
  return 'No new words to import';
}

/** What the import would do, first of all: how many words, at which levels, and some of them. */
function NewWords({ plan, language }: { plan: ImportPlan; language: string }): JSX.Element {
  const count = wordsAndPhrases(plan.words.size, plan.phrases.size);
  if (!count) return <p>There are no new words to import.</p>;
  const given = [...plan.words.values(), ...plan.phrases.values()];
  const known = given.filter(({ level }) => level === KNOWN).length;
  const learning = given.length - known;
  return (
    <div class="anki-choice">
      <h4>{`${count} to import`}</h4>
      <div class="anki-split" aria-hidden="true">
        <span style={{ flexGrow: known }} />
        <span style={{ flexGrow: learning }} class="anki-split-learning" />
      </div>
      <p class="anki-counts">
        {known > 0 && <span>{`${formatCount(known)} ${levelName(levels.value, KNOWN)}`}</span>}
        {learning > 0 && (
          <span>
            {formatCount(learning)} <LevelMark level={learningLevel()}>{levelName(levels.value, learningLevel())}</LevelMark>
          </span>
        )}
      </p>
      <SomeWords words={[...plan.words.values()]} language={language} />
    </div>
  );
}

/** The words the reader is learning here and has come to know in Anki, all named: they are what will change. */
function KnownSince({ plan: { knownInAnki }, language }: { plan: ImportPlan; language: string }): JSX.Element {
  const known = levelName(levels.value, KNOWN);
  return (
    <div class="anki-choice">
      <h4>{`${words(knownInAnki.size)} to change from ${levelName(levels.value, learningLevel())} to ${known}`}</h4>
      <p class="anki-small-print">{`You know ${knownInAnki.size === 1 ? 'it' : 'them'} in Anki: ${LONG_WAIT}.`}</p>
      <AllWords words={atKnown(knownInAnki)} language={language} />
    </div>
  );
}

/** The words that have a level here already, and what Anki knows better about them. */
function StaysAsItIs({ choices: { raise, setRaise }, plan, language }: { choices: AnkiPlan; plan: ImportPlan; language: string }): JSX.Element | null {
  const { already, ignored, knownInAnki, phrasesAlready, notes } = plan;
  if (already.size + ignored.size + phrasesAlready.length + notes.size === 0) return null;
  const kept = [...already].filter(([word]) => !(raise && knownInAnki.has(word))).map(([, word]) => word);
  const [learning, known] = [levelName(levels.value, learningLevel()), levelName(levels.value, KNOWN)];
  return (
    <div class="anki-choice">
      <FoldedWords count={kept.length} one="word already marked in HiLight keeps its level" more="words already marked in HiLight keep their level" words={kept} language={language} />
      <FoldedList count={ignored.size} one="word you ignore stays ignored" more="words you ignore stay ignored" texts={[...ignored]} language={language} />
      <FoldedList count={phrasesAlready.length} one="phrase you have saved stays as it is" more="phrases you have saved stay as they are" texts={phrasesAlready} language={language} />
      <FoldedList count={notes.size} one="note on the cards is imported with its word" more="notes on the cards are imported with their words" texts={[...notes.values()]} />
      {knownInAnki.size > 0 && !onlyRaises(plan) && (
        <TickRow
          label={`Change ${words(knownInAnki.size)} from ${learning} to ${known}`}
          hint={`You know ${knownInAnki.size === 1 ? 'it' : 'them'} in Anki: ${LONG_WAIT}.`}
          checked={raise}
          onChange={setRaise}
        />
      )}
      {knownInAnki.size > 0 && !onlyRaises(plan) && <FoldedWords count={knownInAnki.size} one="word to change" more="words to change" words={[...knownInAnki.values()]} language={language} />}
    </div>
  );
}

/** What makes a word Known here (plan.ts). */
const LONG_WAIT = `${KNOWN_FROM_DAYS} days or more between reviews`;

function LevelChoice({ choices: { levelForAll, setLevelForAll, file } }: { choices: AnkiPlan }): JSX.Element {
  const all = (level: Level) => ({ value: level, label: `All ${levelName(levels.value, level)}` });
  const learning = learningLevel();
  const same = learning === KNOWN ? [all(KNOWN)] : [all(learning), all(KNOWN)];
  const known = levelName(levels.value, KNOWN);
  return (
    <div class="anki-choice">
      <h4 id="anki-level">Level</h4>
      <PickOne<Level | 'own'>
        labelledBy="anki-level"
        value={levelForAll ?? 'own'}
        onChange={(value) => setLevelForAll(value === 'own' ? null : value)}
        options={file.levelsFrom === 'nothing' ? same : [{ value: 'own', label: file.levelsFrom === 'anki' ? 'As in Anki' : 'As you exported them' }, same[0]!]}
      />
      {file.levelsFrom === 'anki' && levelForAll === null && <p class="anki-small-print">{`${known}: ${LONG_WAIT} in Anki. ${levelName(levels.value, learning)}: less, or a review long overdue.`}</p>}
      {file.levelsFrom === 'hilight' && levelForAll === null && <p class="anki-small-print">{`${known}: marked ${known} when you exported it, or ${LONG_WAIT} in Anki.`}</p>}
      {file.levelsFrom === 'nothing' && <p class="anki-small-print">How well you know the words is not in this file. Are the cards your own? Export them again with “Include scheduling information” ticked.</p>}
    </div>
  );
}

function Decks({ choices: { groups, decksOff, switchDeck, file }, language }: { choices: AnkiPlan; language: string }): JSX.Element | null {
  const decks = [...new Set(groups.map(({ deck }) => deck))];
  if (decks.length < 2) return null;
  const others = decksOfOthers(file.groups);
  return (
    <div class="anki-choice" role="group" aria-labelledby="anki-decks">
      <h4 id="anki-decks">Decks</h4>
      {decks.map((deck) => {
        const cards = groups.filter((group) => group.deck === deck);
        const name = deck.replaceAll('::', ' › ');
        if (cards.every(({ field }) => field === null)) return <p key={deck} class="anki-small-print">{`“${name}” has no single words.`}</p>;
        return <TickRow key={deck} label={name} hint={`${cardCount(cards.reduce((n, { notes }) => n + notes.length, 0))}${others.has(deck) ? `, few ${languageName(language)} words` : ''}`} checked={!decksOff.has(deck)} onChange={() => switchDeck(deck)} />;
      })}
    </div>
  );
}

const cardCount = (n: number): string => (n === 1 ? '1 card' : `${formatCount(n)} cards`);

/** What is not imported, in sight above the button. */
function LeftOut({ choices: { file, notStudied, setNotStudied }, plan, language }: { choices: AnkiPlan; plan: ImportPlan; language: string }): JSX.Element {
  const { several, none, notStudied: left, otherLanguage, notKnownYet } = plan.leftOut;
  // The box stays while it is ticked, when none is left out.
  const [toStudy, setToStudy] = useState(left.length);
  useEffect(() => {
    if (!notStudied) setToStudy(left.length);
  }, [left.length, notStudied]);
  const learning = levelName(levels.value, learningLevel());
  return (
    <div class="anki-choice">
      <FoldedList count={several.length} one="phrase or sentence is not imported" more="phrases or sentences are not imported" texts={several} language={language} />
      <FoldedList count={none.length} one="card has no word on this line" more="cards have no word on this line" texts={[]} />
      <FoldedList count={otherLanguage.length} one="word you exported from HiLight is in another language and is not imported" more="words you exported from HiLight are in another language and are not imported" texts={otherLanguage} />
      <FoldedList count={notKnownYet.length} one="word is not imported, as it is not known well in Anki yet" more="words are not imported, as they are not known well in Anki yet" texts={notKnownYet} language={language} />
      {toStudy > 0 && (
        <TickRow label={`Import the ${words(toStudy)} you have not studied yet, as ${learning}`} checked={notStudied} onChange={setNotStudied} />
      )}
      {file.levelsFrom !== 'hilight' && <p class="anki-small-print">Definitions and notes on the cards stay in Anki.</p>}
    </div>
  );
}
