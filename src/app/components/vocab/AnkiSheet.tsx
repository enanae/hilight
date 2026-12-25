/**
 * Export to Anki, a sheet over Vocabulary: a card as it will look, what its front shows, which words to export, and
 * once the file is made, what to do with it (design of 25 Dec 2026, artifact BcyfQRhM75jQcAQDR4RU2x).
 */
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { deviceHere, downloadsHere } from '../../../device-kind';
import { KNOWN } from '../../../types';
import { ankiItems, cardTexts, hasAnswer, lookedUpLast, type AnkiFront, type AnkiItems, type AnkiWords, type CardText } from '../../anki-cards';
import { ankiDeckName, ankiFront, exportToAnki, pickAnkiFront, type AnkiExport } from '../../anki-export';
import { wordsAndPhrases } from '../../format';
import { middleNames } from '../../known-words';
import { offPath } from '../../level-order';
import { levels } from '../../state';
import { bookText } from '../../../text/script';
import { PickOne } from '../PickOne';
import { PracticeSheet, useSheetCloses } from '../practice/PracticeSheet';

interface AnkiSheetProps {
  language: string;
  onClose(): void;
}

export function AnkiSheet({ language, onClose }: AnkiSheetProps): JSX.Element {
  const sheet = useRef<HTMLDivElement>(null);
  useSheetCloses(sheet, onClose);
  const [made, setMade] = useState<AnkiExport | null>(null);
  return (
    <PracticeSheet titleId="anki-title" title="Export to Anki" sheetRef={sheet} onClose={onClose}>
      {made ? <Exported made={made} deck={ankiDeckName(language)} /> : <Choices language={language} onMade={setMade} />}
    </PracticeSheet>
  );
}

type Making = 'not-started' | 'under-way' | 'cancelled' | 'failed';

const SAID: Partial<Record<Making, string>> = {
  cancelled: 'Nothing was exported.',
  failed: 'HiLight could not make the file. Your words in HiLight have not changed. Reload the page and try again. If it still fails, please use Report a problem in Help.',
};

function Choices({ language, onMade }: { language: string; onMade(made: AnkiExport): void }): JSX.Element {
  const [which, setWhich] = useState<AnkiWords>('learning');
  const [making, setMaking] = useState<Making>('not-started');
  const items = useMemo(() => ankiItems(language, which), [language, which]);
  const learning = middleNames(levels.value, offPath.value) ?? 'Learning';
  const known = levels.value.find(({ id }) => id === KNOWN)?.name ?? 'Known';
  const count = wordsAndPhrases(items.words.length, items.phrases.length);
  const start = async () => {
    setMaking('under-way');
    try {
      const made = await exportToAnki(language, items);
      if (made.shared === 'cancelled') setMaking('cancelled');
      else onMade(made);
    } catch (error) {
      console.error('[anki] export failed:', error);
      setMaking('failed');
    }
  };
  return (
    <>
      <SampleCard language={language} items={items} front={ankiFront.value} />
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
      <div class="anki-export">
        <button type="button" class="btn btn-primary block-button" disabled={count === '' || making === 'under-way'} aria-busy={making === 'under-way'} onClick={() => void start()}>
          {count === '' ? 'No words to export yet' : making === 'under-way' ? 'Making the file…' : `Export ${count}`}
        </button>
        <p role="status">{SAID[making]}</p>
      </div>
    </>
  );
}

/** How many of the words looked up last are read to find one that shows every part of a card. */
const SAMPLE_FROM = 12;

/** One of the reader's own cards, front over back, as Anki will show it. */
function SampleCard({ language, items, front }: { language: string; items: AnkiItems; front: AnkiFront }): JSX.Element {
  const [card, setCard] = useState<CardText | null>(null);
  useEffect(() => {
    let left = false;
    void sampleCard(language, items).then((found) => !left && setCard(found));
    return () => void (left = true);
  }, [language, items]);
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
            {card.book && <p class="anki-small">{card.book}</p>}
          </div>
        </>
      )}
    </div>
  );
}

/** The card of a word looked up lately, with both a definition and a sentence where one has them. */
async function sampleCard(language: string, items: AnkiItems): Promise<CardText | null> {
  const lately = lookedUpLast(language, items.words, SAMPLE_FROM);
  const some = lately.length > 0 ? { words: lately, phrases: [] } : { words: items.words.slice(-SAMPLE_FROM), phrases: items.phrases.slice(-1) };
  const cards = (await cardTexts(language, some)).filter(hasAnswer);
  return cards.find(({ definition, sentence }) => definition && sentence) ?? cards[0] ?? null;
}

function Exported({ made, deck }: { made: AnkiExport; deck: string }): JSX.Element {
  const { shared, words, phrases, noDefinition, leftOut } = made;
  const count = wordsAndPhrases(words, phrases);
  if (count === '') return <p>{`HiLight has no definitions, sentences or notes for these words on ${deviceHere()}, so there is nothing to put on the cards. Look the words up in a book, then export again.`}</p>;
  return (
    <div class="anki-exported" role="status">
      <p>
        <b>{`${count} ${words + phrases === 1 ? 'is' : 'are'} in the file “${deck}.apkg”.`}</b>
        {shared === 'not-shared' && ` ${downloadsHere()}`}
      </p>
      <ol>
        <li>Open the file on a phone or computer that has Anki, a separate app for flashcards.</li>
        <li>{`Anki adds the words as a deck called “${deck}”. Your other decks stay as they are.`}</li>
      </ol>
      <p>Export again whenever you have new words. Anki adds the new ones and keeps your progress on the others.</p>
      {noDefinition > 0 && <p>{`${wordsAndPhrases(noDefinition, 0)} ${noDefinition === 1 ? 'has' : 'have'} no definition on the card. To add a definition, look the word up in HiLight and export again.`}</p>}
      {leftOut > 0 && <p>{`${wordsAndPhrases(leftOut, 0)} ${leftOut === 1 ? 'was' : 'were'} left out, because HiLight has no definition, sentence or note for ${leftOut === 1 ? 'it' : 'them'} on ${deviceHere()}.`}</p>}
    </div>
  );
}
