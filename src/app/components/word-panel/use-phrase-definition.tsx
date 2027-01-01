/**
 * A phrase's definition, wherever its panel shows it: the one it has, one this device makes, or what there is to do when it
 * has none (stories PD1 to PD7), with the download and the box for the reader's own.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { translationShown, type ShownDefinition } from '../../../phrases/definition';
import { noTranslationLine, shortLine, type NoTranslation } from '../../../phrases/why-none';
import { percentText } from '../../../percent';
import { targetLanguage, translationLink } from '../../../translate/translator';
import { languageName } from '../../state';
import { Icon } from '../Icon';
import { PhraseTranslation } from '../PhraseTranslation';
import { DefinitionBox, useBackFromLink, useLineTranslation, useTranslationState } from './PhraseDefinition';
import { WaitWords } from '../WaitWords';

interface PhraseToDefine {
  text: string;
  lang: string;
  /** The definition to show: saved, written by the reader, or found in the dictionary; null when none. */
  definition: ShownDefinition | null;
  /** The dictionary is still being asked. */
  looking: boolean;
  /** The phrase is saved: the line adds what happens next (PD3). */
  saved: boolean;
  covered: boolean;
  sentence: string | null;
  onTranslated(text: string): void;
  onOwn(text: string): void;
  onResize(): void;
}

interface PhraseDefinitionHere {
  shown: ShownDefinition | null;
  /** The dictionary or the device is still at it. */
  waiting: boolean;
  /** Beside the phrase: the definition, or what is said in its place. */
  onLine: JSX.Element;
  /** Under the phrase, while it has no definition: buttons for what can be done about it. */
  needs: JSX.Element | null;
  /** Where the reader writes a definition. */
  box: JSX.Element | null;
  /** Runs the download, and shows nothing: how far it is stands in the line. */
  download: JSX.Element | null;
  needsDownload: boolean;
  /** Translate the sentence may still give its place to Download or Google Translate: the place is kept, and empty. */
  sentenceWaits: boolean;
}

export function usePhraseDefinition({ text, lang, definition, looking, saved, covered, sentence, onTranslated, onOwn, onResize }: PhraseToDefine): PhraseDefinitionHere {
  const made = useLineTranslation(definition?.source === 'Translation' ? null : text, lang, sentence);
  useEffect(() => {
    if (made.kind === 'done') onTranslated(made.text);
  }, [made]);
  // Download pressed: the download starts at once and the translation follows, in the line itself (A-009).
  const [fetching, setFetching] = useState(false);
  // The download's progress, said in the line where "Offline translation" stood: 0 to 1 downloading, -1 translating
  // (or not yet started), null not working. No second line comes and goes under it, so the panel keeps its height.
  const [progress, setProgress] = useState<number | null>(null);
  const downloaded = useRef(false);
  // The translation made after that download: the line shows it at once, saved or not (Ane, 18 Dec: the line still
  // named the download with the translation under it).
  const [fetched, setFetched] = useState<string | null>(null);
  // Why the download or its translation stopped: the line says it failed, the whole reason is its title, and Download
  // is offered again (it went back to naming the download, as if nothing had been tried).
  const [failure, setFailure] = useState<string | null>(null);
  const shown = definition ?? (made.kind === 'done' ? translationShown(made.text) : fetched !== null ? translationShown(fetched) : null);
  // Asked as soon as the panel is open, not once the dictionary has answered: Translate the sentence stood there until
  // then, and Download came in its place just as a reader pressed it.
  const device = useTranslationState(lang, shown === null);
  const cannotTranslate = typeof device === 'object' && !looking && made.kind === 'none' ? device : null;
  // Why the files, once downloaded, gave no translation either.
  const [refused, setRefused] = useState<NoTranslation | null>(null);
  const reason = refused ?? (made.kind === 'not-translated' ? made : cannotTranslate);
  const [box, setBox] = useState<string | null>(null);
  useEffect(() => {
    setBox(null);
    setFetching(false);
    setProgress(null);
    setFetched(null);
    setFailure(null);
    setRefused(null);
    downloaded.current = false;
  }, [text]);
  const wentAway = useBackFromLink(() => setBox(''));
  const working = fetching && progress !== null;
  const waits = !working && (looking || made.kind === 'working');
  const standIn = working
    ? downloadingLine(progress, downloaded.current)
    : waits
      ? 'Looking up…'
      : failure !== null && reason?.kind === 'download'
        ? 'Download failed. Try again.'
        : reason
          ? shortLine(reason, languageName(lang), saved)
          : '';
  // The whole line, with what happens next once saved, for the line's title and screen readers.
  const whole =
    failure !== null && !working && reason?.kind === 'download'
      ? failure
      : reason && !working && !waits
        ? noTranslationLine(reason, languageName(lang), saved)
        : standIn;
  const missing = shown === null && reason !== null;
  // What a missing definition needs (PD3, PD4), unless the reader writes their own. While the download runs, its
  // button stays where it was pressed, greyed out, so that the row and the panel keep their place; the line says how far it is.
  const needs =
    !covered && missing && box === null ? (
      <WhatPhraseNeeds text={text} lang={lang} reason={reason} fetching={fetching} onDownload={() => setFetching(true)} onLink={wentAway} onOwn={() => setBox('')} />
    ) : null;
  const onLine = shown ? (
      // Where it comes from is said on the full panel, as for a word: the line holds the definition only.
      <span class="word-panel-low-gloss word-panel-low-definition" dir="auto">
        {shown.shown}
      </span>
    ) : (
      <span class="word-panel-low-gloss word-panel-low-fact" title={whole || undefined} aria-label={whole || undefined}>
        {working && reason ? (
          // As wide as the line it replaces, so that the line stays beside the phrase or under it as it was.
          <span class="phrase-low-progress" data-room={shortLine(reason, languageName(lang), saved)}>
            <span>{standIn}</span>
          </span>
        ) : (
          waits ? <WaitWords>{standIn}</WaitWords> : standIn
        )}
      </span>
    );
  const ownBox = !covered && box !== null ? (
    <DefinitionBox
      class="phrase-low-box"
      buttonClass="panel-button"
      initial={box}
      // A phrase is saved only when a level is picked: the box says so before the reader writes (promise A-004).
      placeholder={saved ? 'Your definition' : 'Your definition, saved when you pick a level'}
      onDone={(own) => {
        setBox(null);
        onOwn(own);
      }}
      onLeave={() => setBox(null)}
    />
  ) : null;
  const download =
    !covered && fetching && missing ? (
    <div class="word-panel-low-translation phrase-low-download">
      <PhraseTranslation
        text={text}
        sentence={sentence}
        noun="phrase"
        saved={saved}
        language={lang}
        compact
        needsDownload="start"
        onResize={onResize}
        onWorking={(now) => {
          if (now !== null) setFailure(null);
          if (now !== null && now >= 0) downloaded.current = true;
          setProgress(now);
        }}
        onTranslated={(translated) => {
          setFetched(translated);
          onTranslated(translated);
        }}
        onNone={(why) => {
          setFetching(false);
          if (why.kind === 'failed') setFailure(why.message);
          else setRefused(why);
        }}
      />
    </div>
  ) : null;
  const waiting = shown === null && (looking || made.kind === 'working');
  // The device can answer last: until it has, the button was seen for a moment before Download stood there (1 Jan 2027).
  const sentenceWaits = shown === null && (device === 'asking' || (waiting && device !== 'ready'));
  return { shown, waiting, sentenceWaits, onLine, needs, box: ownBox, download, needsDownload: missing && reason?.kind === 'download' };
}

/**
 * What a phrase's line says while the download its Download button started runs: how much has arrived, then that it
 * translates. Before the first progress comes, the download is said to be starting, not "Translating…".
 */
function downloadingLine(progress: number, arrived: boolean): string {
  if (progress >= 0) return `Downloading: ${percentText(progress)}`;
  return arrived ? 'Translating…' : 'Downloading…';
}

/** The buttons that can get a phrase its missing definition: Download, or Google Translate where nothing here can, and the reader's own. */
function WhatPhraseNeeds({ text, lang, reason, fetching, onDownload, onLink, onOwn }: { text: string; lang: string; reason: NoTranslation; fetching: boolean; onDownload(): void; onLink(): void; onOwn(): void }) {
  return (
    <span class="phrase-low-actions">
      {reason.kind === 'download' && (
        <button type="button" class="panel-button" aria-disabled={fetching} aria-busy={fetching} onClick={onDownload}>
          Download
        </button>
      )}
      {(reason.kind === 'none' || reason.kind === 'not-translated') && (
        <a class="panel-button" href={translationLink(text, lang, targetLanguage(lang))} target="_blank" rel="noopener noreferrer" onClick={onLink}>
          Google Translate
          <Icon name="out" class="btn-arrow" />
        </a>
      )}
      <button type="button" class="panel-button" onClick={onOwn}>
        Add a definition
      </button>
    </span>
  );
}
