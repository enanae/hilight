/** What an import will do with a file, and what the reader can choose about it, on one page (AnkiImportSheet.tsx). */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { importPlan } from '../../anki-import/apply';
import type { AnkiFile, CardGroup } from '../../anki-import/file';
import { importsNothing, KNOWN_FROM_DAYS, learningLevel, planImport, type ImportPlan } from '../../anki-import/plan';
import { KNOWN, type Level } from '../../../types';
import { formatCount, wordsAndPhrases } from '../../format';
import { levels, showError } from '../../state';
import { whileWorking } from '../../while-working';
import { LevelMark, levelName } from '../LevelMark';
import { PickOne } from '../PickOne';
import { TickRow } from '../settings/parts';
import { AnkiImported } from './AnkiImported';
import { AnkiLineOfCard } from './AnkiLineOfCard';
import { FoldedList, FoldedWords, SomeWords } from './AnkiWords';

/** What the reader has chosen, and what an import would do with it. */
export function useAnkiPlan(file: AnkiFile, language: string) {
  const [groups, setGroups] = useState<readonly CardGroup[]>(file.groups);
  const [decksOff, setDecksOff] = useState<ReadonlySet<string>>(new Set());
  const [levelForAll, setLevelForAll] = useState<Level | null>(() => (file.levelsFrom === 'nothing' ? learningLevel() : null));
  const [notStudied, setNotStudied] = useState(false);
  const [raise, setRaise] = useState(false);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const chosen = groups.filter(({ deck, field }) => field !== null && !decksOff.has(deck));
  useEffect(() => {
    let left = false;
    void planImport(language, chosen, file.levelsFrom, { levelForAll, notStudied }).then((made) => !left && setPlan(made));
    return () => void (left = true);
  }, [groups, decksOff, levelForAll, notStudied, language]);
  /** Take the words from another field, on every card of the same kind. */
  const setField = ({ kind }: CardGroup, field: number) => setGroups(groups.map((group) => (group.kind === kind && group.field !== null ? { ...group, field } : group)));
  const switchDeck = (deck: string) => setDecksOff(new Set(decksOff.has(deck) ? [...decksOff].filter((off) => off !== deck) : [...decksOff, deck]));
  return { file, groups, chosen, decksOff, switchDeck, levelForAll, setLevelForAll, notStudied, setNotStudied, raise, setRaise, plan, setField };
}
export type AnkiPlan = ReturnType<typeof useAnkiPlan>;

interface Done {
  plan: ImportPlan;
  raised: number;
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
      setDone({ plan, raised: raise ? plan.knownInAnki.size : 0, undo: () => undo().then(onChanged) });
      onChanged();
    } catch (error) {
      console.error('[anki] import failed:', error);
      showError('HiLight could not finish the import. Please try again.');
    }
  };
  return (
    <>
      <NewWords plan={plan} language={language} />
      <StaysAsItIs choices={choices} plan={plan} language={language} />
      {plan.words.size + plan.phrases.size > 0 && <LevelChoice choices={choices} />}
      <AnkiLineOfCard choices={choices} plan={plan} language={language} />
      <Decks choices={choices} />
      <LeftOut choices={choices} plan={plan} language={language} />
      <div class="anki-export anki-import-now">
        <button type="button" class="btn btn-primary block-button" disabled={importsNothing(plan, raise)} onClick={whileWorking(start)}>
          {importLabel(plan, raise)}
        </button>
      </div>
    </>
  );
}

const words = (n: number): string => wordsAndPhrases(n, 0);

function importLabel({ words: found, phrases, notes, knownInAnki }: ImportPlan, raise: boolean): string {
  const count = wordsAndPhrases(found.size, phrases.size);
  const raised = raise && knownInAnki.size > 0 ? knownInAnki.size : 0;
  const known = levelName(levels.value, KNOWN);
  if (count) return raised ? `Import ${count}, mark ${formatCount(raised)} ${known}` : `Import ${count}`;
  if (raised) return `Mark ${words(raised)} ${known}`;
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

/** The words that have a level here already, and what Anki knows better about them. */
function StaysAsItIs({ choices: { raise, setRaise }, plan, language }: { choices: AnkiPlan; plan: ImportPlan; language: string }): JSX.Element | null {
  const { already, ignored, knownInAnki, phrasesAlready, notes } = plan;
  if (already.size + ignored.size + phrasesAlready.length + notes.size === 0) return null;
  const learning = levelName(levels.value, learningLevel());
  return (
    <div class="anki-choice">
      <FoldedWords count={already.size} one="word you have marked keeps its level" more="words you have marked keep their level" words={[...already.values()]} language={language} />
      <FoldedList count={ignored.size} one="word you ignore stays ignored" more="words you ignore stay ignored" texts={[...ignored]} language={language} />
      <FoldedList count={phrasesAlready.length} one="phrase you have saved stays as it is" more="phrases you have saved stay as they are" texts={phrasesAlready} language={language} />
      <FoldedList count={notes.size} one="note you wrote in HiLight is imported with its word" more="notes you wrote in HiLight are imported with their words" texts={[...notes.values()]} />
      {knownInAnki.size > 0 && (
        <TickRow
          label={`Mark ${words(knownInAnki.size)} ${levelName(levels.value, KNOWN)} that ${knownInAnki.size === 1 ? 'is' : 'are'} ${learning} now`}
          hint={`Anki waits ${KNOWN_FROM_DAYS} days or more before showing ${knownInAnki.size === 1 ? 'it' : 'them'} again.`}
          checked={raise}
          onChange={setRaise}
        />
      )}
    </div>
  );
}

function LevelChoice({ choices: { levelForAll, setLevelForAll, file } }: { choices: AnkiPlan }): JSX.Element {
  const all = (level: Level) => ({ value: level, label: `All ${levelName(levels.value, level)}` });
  const learning = learningLevel();
  const same = learning === KNOWN ? [all(KNOWN)] : [all(learning), all(KNOWN)];
  const known = levelName(levels.value, KNOWN);
  const inAnki = `if Anki waits ${KNOWN_FROM_DAYS} days or more before showing the word again.`;
  return (
    <div class="anki-choice">
      <h4 id="anki-level">Level</h4>
      <PickOne<Level | 'own'>
        labelledBy="anki-level"
        value={levelForAll ?? 'own'}
        onChange={(value) => setLevelForAll(value === 'own' ? null : value)}
        options={file.levelsFrom === 'nothing' ? same : [{ value: 'own', label: file.levelsFrom === 'anki' ? 'As in Anki' : 'As you exported them' }, same[0]!]}
      />
      {file.levelsFrom === 'anki' && levelForAll === null && <p class="anki-small-print">{`${known} ${inAnki}`}</p>}
      {file.levelsFrom === 'hilight' && levelForAll === null && <p class="anki-small-print">{`${known} if the word was ${known} when you exported it, or ${inAnki}`}</p>}
      {file.levelsFrom === 'nothing' && <p class="anki-small-print">This file does not say how well you know the words. Are the cards your own? Export them again with “Include scheduling information” ticked.</p>}
    </div>
  );
}

function Decks({ choices: { groups, decksOff, switchDeck } }: { choices: AnkiPlan }): JSX.Element | null {
  const decks = [...new Set(groups.map(({ deck }) => deck))];
  if (decks.length < 2) return null;
  return (
    <div class="anki-choice" role="group" aria-labelledby="anki-decks">
      <h4 id="anki-decks">Decks</h4>
      {decks.map((deck) => {
        const cards = groups.filter((group) => group.deck === deck);
        const name = deck.replaceAll('::', ' › ');
        if (cards.every(({ field }) => field === null)) return <p key={deck} class="anki-small-print">{`“${name}” has no single words.`}</p>;
        return <TickRow key={deck} label={name} hint={cardCount(cards.reduce((n, { notes }) => n + notes.length, 0))} checked={!decksOff.has(deck)} onChange={() => switchDeck(deck)} />;
      })}
    </div>
  );
}

const cardCount = (n: number): string => (n === 1 ? '1 card' : `${formatCount(n)} cards`);

/** What is not imported, in sight above the button. */
function LeftOut({ choices: { notStudied, setNotStudied }, plan, language }: { choices: AnkiPlan; plan: ImportPlan; language: string }): JSX.Element {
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
      <FoldedList count={notKnownYet.length} one="word is not imported, as Anki still shows it often" more="words are not imported, as Anki still shows them often" texts={notKnownYet} language={language} />
      {toStudy > 0 && (
        <TickRow label={`Import the ${words(toStudy)} you have not studied yet, as ${learning}`} checked={notStudied} onChange={setNotStudied} />
      )}
      {plan.cards.length === 0 && <p class="anki-small-print">Definitions and notes on the cards stay in Anki.</p>}
    </div>
  );
}
