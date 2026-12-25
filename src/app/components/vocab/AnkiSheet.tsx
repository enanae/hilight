/**
 * Export to Anki, a sheet over Vocabulary: a card as it will look, what its front shows, which words to export, and
 * once the file is made, what to do with it (design of 25 Dec 2026, artifact BcyfQRhM75jQcAQDR4RU2x).
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { downloadsHere } from '../../../device-kind';
import { KNOWN } from '../../../types';
import type { AnkiFront } from '../../../anki/collection';
import { ownCard } from '../../../anki/own-card';
import { ankiItems, hasAnswer, lookedUpLast, type AnkiItems, type AnkiWords, type CardText } from '../../anki-cards';
import { ankiDeckName, ankiFront, cardsToExport, exportToAnki, pickAnkiFront, type AnkiCards } from '../../anki-export';
import type { Shared } from '../../hand-over-file';
import { focusReturn } from '../../focus';
import { wordsAndPhrases } from '../../format';
import { useBackCloses } from '../../back-closes';
import { whileWorking } from '../../while-working';
import { middleNames } from '../../known-words';
import { offPath } from '../../level-order';
import { levels } from '../../state';
import { bookText } from '../../../text/script';
import { PickOne } from '../PickOne';
import { PracticeSheet, useSheetCloses } from '../practice/PracticeSheet';
import { FoldedList } from './AnkiWords';
import { StepShown } from './StepShown';

interface AnkiSheetProps {
  language: string;
  onClose(): void;
}

/** The sheet while Vocabulary is open and the reader has asked for it; the phone's back closes it. */
export function useAnkiSheet(vocabularyOpen: boolean, language: string): { ankiSheet: JSX.Element | null; exportToAnki(): void } {
  const [asked, setAsked] = useState(false);
  const shown = vocabularyOpen && asked;
  const close = () => setAsked(false);
  useBackCloses(shown, close);
  // Closed with Vocabulary, and not there when it is opened again.
  useEffect(() => {
    if (!vocabularyOpen) close();
  }, [vocabularyOpen]);
  return { ankiSheet: shown ? <AnkiSheet language={language} onClose={close} /> : null, exportToAnki: () => setAsked(true) };
}

function AnkiSheet({ language, onClose }: AnkiSheetProps): JSX.Element {
  const sheet = useRef<HTMLDivElement>(null);
  useSheetCloses(sheet, onClose);
  useLayoutEffect(() => focusReturn(sheet.current!), []);
  const [made, setMade] = useState<Made | null>(null);
  return (
    <PracticeSheet titleId="anki-title" title="Export to Anki" sheetRef={sheet} onClose={onClose}>
      {made ? <Exported {...made} deck={ankiDeckName(language)} /> : <Choices language={language} onMade={setMade} />}
    </PracticeSheet>
  );
}

interface Made {
  shared: Shared;
  count: string;
}

type Making = 'under-way' | 'cancelled' | 'failed';

const SAID: Partial<Record<Making, string>> = {
  cancelled: 'Nothing was exported.',
  failed: 'HiLight could not make the file. Your words in HiLight have not changed. Reload the page and try again. If it still fails, please use Report a problem in Help.',
};

/** The cards of the words chosen; null until they are read from the device. */
function useCards(language: string, items: AnkiItems): AnkiCards | null {
  const [read, setRead] = useState<{ of: AnkiItems; cards: AnkiCards } | null>(null);
  useEffect(() => {
    let left = false;
    void cardsToExport(language, items).then((cards) => !left && setRead({ of: items, cards }));
    return () => void (left = true);
  }, [language, items]);
  return read?.of === items ? read.cards : null;
}

function Choices({ language, onMade }: { language: string; onMade(made: Made): void }): JSX.Element {
  const [which, setWhich] = useState<AnkiWords>('learning');
  const [making, setMaking] = useState<Making | null>(null);
  const items = useMemo(() => ankiItems(language, which), [language, which]);
  const cards = useCards(language, items);
  const learning = middleNames(levels.value, offPath.value) ?? 'Learning';
  const known = levels.value.find(({ id }) => id === KNOWN)?.name ?? 'Known';
  const count = cards && wordsAndPhrases(cards.words, cards.phrases);
  const start = async () => {
    if (!cards || !count) return;
    setMaking('under-way');
    try {
      const shared = await exportToAnki(language, cards);
      if (shared === 'cancelled') setMaking('cancelled');
      else onMade({ shared, count });
    } catch (error) {
      console.error('[anki] export failed:', error);
      setMaking('failed');
    }
  };
  if (!hasAnyWords(language)) return <p>{`There are no words to export yet. The words you mark ${learning} while you read can be exported here, to study them in Anki, an app for flashcards.`}</p>;
  return (
    <>
      {(!cards || cards.texts.length > 0) && <SampleCard language={language} cards={cards} front={ankiFront.value} />}
      <div class="anki-choice">
        <h4 id="anki-front">Front of each card</h4>
        <PickOne<AnkiFront>
          labelledBy="anki-front"
          value={ankiFront.value}
          onChange={pickAnkiFront}
          options={[
            { value: 'word', label: 'Word' },
            { value: 'sentence', label: 'Sentence' },
          ]}
        />
      </div>
      <div class="anki-choice">
        <h4 id="anki-words">Words to export, from all your books</h4>
        <PickOne<AnkiWords>
          labelledBy="anki-words"
          value={which}
          onChange={setWhich}
          options={[
            { value: 'learning', label: learning },
            { value: 'learning-and-known', label: `${learning} and ${known}` },
          ]}
        />
      </div>
      {cards && (
        <div class="anki-choice">
          <FoldedList count={cards.leftOut.length} one="word is left out: there is nothing to put on its card" more="words are left out: there is nothing to put on their cards" texts={cards.leftOut} language={language} />
          <FoldedList count={cards.noDefinition.length} one="card has no definition: look the word up to add it" more="cards have no definition: look the words up to add them" texts={cards.noDefinition} language={language} />
        </div>
      )}
      <p class="anki-small-print">You get a file to open in Anki, an app for flashcards. Nothing changes in HiLight or in your other decks.</p>
      <div class="anki-export anki-now">
        <button type="button" class="btn btn-primary block-button" disabled={!count || making === 'under-way'} onClick={whileWorking(start)}>
          {making === 'under-way' ? 'Making the file…' : count === null ? 'Reading your words…' : count === '' ? 'No words to export yet' : `Export ${count}`}
        </button>
        <p role="status">{making && SAID[making]}</p>
      </div>
    </>
  );
}

function hasAnyWords(language: string): boolean {
  const { words, phrases } = ankiItems(language, 'learning-and-known');
  return words.length + phrases.length > 0;
}

/** One of the reader's own cards, front over back, as Anki will show it. */
function SampleCard({ language, cards, front }: { language: string; cards: AnkiCards | null; front: AnkiFront }): JSX.Element {
  const card = useMemo(() => cards && sampleCard(language, cards.texts), [language, cards]);
  const sentenceFirst = front === 'sentence' && Boolean(card?.sentence);
  const word = card && (
    <p class="anki-word" {...bookText(language)}>
      {card.word}
    </p>
  );
  const sentence = card?.sentence && (
    <p class="anki-sentence" {...bookText(language)}>
      {card.sentence[0]}
      <mark>{card.sentence[1]}</mark>
      {card.sentence[2]}
    </p>
  );
  return (
    <div class="anki-card" role="group" aria-label="A card as it will look in Anki">
      {card && (
        <>
          <div class="anki-card-front">{sentenceFirst ? sentence : word}</div>
          <div class="anki-card-back">
            {sentenceFirst && word}
            {card.reading && <p class="anki-small">{card.reading}</p>}
            {card.definition && <p>{card.definition}</p>}
            {!sentenceFirst && sentence}
            {card.note && <p class="anki-note" dir="auto">{card.note}</p>}
            {card.book && <p class="anki-small anki-book">{card.book}</p>}
          </div>
        </>
      )}
    </div>
  );
}

/** How many of the words looked up last are tried to find one that shows every part of a card. */
const SAMPLE_FROM = 12;

/** The card of a word looked up lately that shows most of what a card can hold: a note, a definition and a sentence. */
function sampleCard(language: string, texts: readonly CardText[]): CardText | null {
  const byWord = new Map(texts.filter(({ phrase }) => !phrase).map((card) => [ownCard(card.guid)!.id, card]));
  const lately = lookedUpLast(language, [...byWord.keys()], SAMPLE_FROM).map((word) => byWord.get(word)!);
  const cards = [...lately, ...texts.filter(({ note }) => note).slice(-1), ...texts.slice(-SAMPLE_FROM)].filter(hasAnswer);
  const whole = cards.filter(({ definition, sentence }) => definition && sentence);
  return whole.find(({ note }) => note) ?? whole[0] ?? cards[0] ?? null;
}

const ANKI_URL = 'https://apps.ankiweb.net';

function Exported({ shared, count, deck }: Made & { deck: string }): JSX.Element {
  return (
    <StepShown class="anki-exported">
      <p>
        <b>{`Exported ${count} to the file “${deck}.apkg”.`}</b>
        {shared === 'not-shared' && ` ${downloadsHere()}`}
      </p>
      <ol>
        <li>
          Open the file on a phone or computer that has{' '}
          <a href={ANKI_URL} target="_blank" rel="noopener noreferrer">Anki</a>, a separate app for flashcards.
        </li>
        <li>{`Anki adds the words as a deck called “${deck}”. Your other decks stay as they are.`}</li>
      </ol>
      <p>Export again whenever you have new words. Anki adds them and keeps your progress. The cards you have changed in Anki stay as they are.</p>
      <p>When you have studied in Anki, use Import from Anki to mark the words you know now. The words also stay in Practice, but you do not need to practise in both.</p>
    </StepShown>
  );
}
