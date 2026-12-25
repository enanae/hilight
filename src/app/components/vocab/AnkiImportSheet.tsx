/**
 * Import from Anki, a sheet over Vocabulary, the other half of Export to Anki (AnkiSheet.tsx): the reader chooses a
 * file, sees what will be imported and at which levels, and can take it back (design of 25 Dec 2026, artifact
 * 3ei89D1TvsJtwxFWbJhhQR).
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ownCard } from '../../../anki/own-card';
import { UnreadableError, type Unreadable } from '../../../anki/read-package';
import { askedAnkiFile } from '../../anki-import/asked';
import { openAnkiFile, type AnkiFile } from '../../anki-import/file';
import { useBackCloses } from '../../back-closes';
import { focusReturn } from '../../focus';
import { formatCount } from '../../format';
import { languageName } from '../../state';
import { PracticeSheet, useSheetCloses } from '../practice/PracticeSheet';
import { StepShown } from './StepShown';
import { AnkiImportChoices } from './AnkiImportChoices';

interface AnkiImportSheetProps {
  language: string;
  /** Words were given a level, or an import was undone. */
  onChanged(): void;
  onClose(): void;
}

/** The sheet while Vocabulary is open and the reader has asked for it; the phone's back closes it. */
export function useAnkiImport(vocabularyOpen: boolean, language: string, onChanged: () => void): { ankiImport: JSX.Element | null; importFromAnki(): void } {
  const [asked, setAsked] = useState(false);
  const file = askedAnkiFile.value;
  const shown = vocabularyOpen && (asked || file !== null);
  const close = () => {
    setAsked(false);
    askedAnkiFile.value = null;
  };
  useBackCloses(shown, close);
  // Closed with Vocabulary, and not there when it is opened again.
  useEffect(() => {
    if (!vocabularyOpen) setAsked(false);
  }, [vocabularyOpen]);
  return { ankiImport: shown ? <AnkiImportSheet key={language} language={language} onChanged={onChanged} onClose={close} /> : null, importFromAnki: () => setAsked(true) };
}

function AnkiImportSheet({ language, onChanged, onClose }: AnkiImportSheetProps): JSX.Element {
  const sheet = useRef<HTMLDivElement>(null);
  useSheetCloses(sheet, onClose);
  useLayoutEffect(() => focusReturn(sheet.current!), []);
  const [file, setFile] = useState<AnkiFile | null>(null);
  return (
    <PracticeSheet titleId="anki-import-title" title={`Import ${languageName(language)} words from Anki`} sheetRef={sheet} onClose={onClose}>
      {!file && <ChooseFile language={language} onOpened={setFile} />}
      {file && !hasWords(file) && <NoWords file={file} language={language} onAnother={() => setFile(null)} />}
      {file && hasWords(file) && <AnkiImportChoices file={file} language={language} onChanged={onChanged} />}
    </PracticeSheet>
  );
}

const hasWords = ({ groups }: AnkiFile): boolean => groups.some(({ field }) => field !== null);

const TROUBLE: Record<Unreadable, string> = {
  'not-anki': 'This is not a file from Anki. The name of an Anki file ends in .apkg or .colpkg.',
  damaged: 'HiLight could not read this file. Nothing was changed. Export the deck from Anki again, or ask for a new copy of the file.',
  'too-large': 'This file is too large for HiLight to read. Nothing was changed. In Anki, export one deck at a time, and choose that file here.',
};

/** What to do first, and why a file chosen before gave nothing. */
function ChooseFile({ language, onOpened }: { language: string; onOpened(file: AnkiFile): void }): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [trouble, setTrouble] = useState<Unreadable | null>(null);
  const read = async (file: File) => {
    setReading(true);
    setTrouble(null);
    try {
      onOpened(await openAnkiFile(file, language));
    } catch (error) {
      console.error('[anki] could not read the file:', error);
      setTrouble(error instanceof UnreadableError ? error.why : 'damaged');
      setReading(false);
    }
  };
  // A file chosen where books are opened is read without being chosen again.
  useEffect(() => {
    const asked = askedAnkiFile.peek();
    if (asked) void read(asked);
  }, []);
  return (
    <div class="anki-import-start">
      <p>Anki is a separate app for flashcards. HiLight can give the words on your Anki cards a level, so that you do not have to mark them while you read.</p>
      <p>You see what will change before anything is imported. Nothing is changed in Anki.</p>
      {trouble && (
        <p role="alert" class="anki-trouble">
          {TROUBLE[trouble]}
        </p>
      )}
      <input
        ref={input}
        type="file"
        class="backup-open-input"
        aria-label="Choose an Anki file"
        hidden
        onChange={({ currentTarget }) => {
          const [file] = currentTarget.files ?? [];
          // The same file can be chosen again after it was exported anew.
          currentTarget.value = '';
          if (file) void read(file);
        }}
      />
      <button type="button" class="btn btn-primary block-button" disabled={reading} aria-busy={reading} onClick={() => input.current?.click()}>
        {reading ? 'Reading the cards…' : 'Choose the Anki file'}
      </button>
      <details class="anki-how">
        <summary>How to get the file from Anki</summary>
        <ol>
          <li>
            In the list of decks, choose <b>Export</b> for the deck. On a computer, it is in the menu of the gear beside the deck. On an iPhone, swipe the deck to the left. On an Android phone, hold the deck.
          </li>
          <li>
            Tick <b>Include scheduling information</b>, so that the file says how well you know each word.
          </li>
          <li>If Anki is on another device, send the file to this one, for example by email.</li>
        </ol>
      </details>
    </div>
  );
}

function NoWords({ file, language, onAnother }: { file: AnkiFile; language: string; onAnother(): void }): JSX.Element {
  return (
    <StepShown class="anki-import-start">
      <p>
        <b>{`HiLight found no single ${languageName(language)} words in “${file.name}”.`}</b>
      </p>
      <p>{whyNoWords(file)}</p>
      <button type="button" class="btn btn-secondary block-button" onClick={onAnother}>
        Choose another file
      </button>
    </StepShown>
  );
}

/** Where the language is chosen (StartScreen.tsx). */
const CHOOSE_LANGUAGE = 'To import words in another language, first choose that language on the Home page, beside “I am learning”.';

function whyNoWords({ groups }: AnkiFile): string {
  const cards = groups.flatMap(({ notes }) => notes);
  if (cards.length === 0) return 'There are no cards in the file.';
  const own = cards.map(({ guid }) => ownCard(guid)).find((card) => card !== null);
  if (own) return `These are ${languageName(own.language)} words you exported from HiLight. ${CHOOSE_LANGUAGE}`;
  return `The ${formatCount(cards.length)} cards may hold whole sentences, or be in another language. ${CHOOSE_LANGUAGE}`;
}
