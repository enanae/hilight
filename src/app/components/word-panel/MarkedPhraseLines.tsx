/**
 * The lines of a marked phrase's panel (Ane, 26 Dec 2026): the phrase wearing its level's highlight, its words as
 * buttons, its words each with a definition under it, and its sentence in English.
 */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { stretchAround } from '../../../text/examples';
import type { SentencePiece } from '../../../translate/marked';
import type { Level } from '../../../types';
import { briefly, type PhrasePart, type PhraseWord } from '../../marked-phrase';
import { defineWord } from '../../open-word';
import { HanReading } from '../HanReading';
import { LevelMark } from '../LevelMark';
import type { InEnglish } from './use-in-english';
import { useShortDefinition } from './use-short-definition';

interface MarkedTextProps {
  pieces: readonly SentencePiece[];
  level: Level | null;
  lang: string;
  /** The phrase's own words in bold too. */
  strong?: boolean;
  /** Chinese with its pinyin; a whole sentence has none, as its pinyin would stand over it unbroken. */
  pinyin?: boolean;
}

/** The phrase's own words in their level's highlight, and the words around them plain. */
export function MarkedText({ pieces, level, lang, strong = false, pinyin = true }: MarkedTextProps) {
  const look = strong ? 'marked-phrase-own' : '';
  return (
    <>
      {pieces.map(({ text, own }, i) => {
        const read = pinyin ? <HanReading text={text} lang={lang} /> : text;
        if (!own) return <span key={i}>{read}</span>;
        return level === null ? <span key={i} class={look}>{read}</span> : <LevelMark key={i} level={level} class={look}>{read}</LevelMark>;
      })}
    </>
  );
}

/** The phrase as printed, with Listen after its last word and never alone on a line. */
export function PhraseLine({ id, pieces, level, lang, children }: { id: string; pieces: readonly SentencePiece[]; level: Level | null; lang: string; children?: ComponentChildren }) {
  return (
    <div class="marked-phrase-line">
      <span id={id} class="book-lang" lang={lang} dir="auto">
        <MarkedText pieces={pieces} level={level} lang={lang} strong />
      </span>
      {/* A joiner keeps Listen on the last word's line. */}
      {'\u2060'}
      {children}
    </div>
  );
}

/** From this many words on, the buttons are the words alone, so that they stay on two or three lines. */
const MOST_WITH_DEFINITIONS = 4;

/** Word by word: each word a button that opens the word's own panel, in the place of the phrase's line. */
export function WordButtons({ id, name, words, lang, least = 0 }: { id?: string; /** The phrase, as in WordsWithDefinitions. */ name: string; words: readonly PhraseWord[]; lang: string; /** The height of the line they stand in for, in pixels. */ least?: number }) {
  const plain = words.length > MOST_WITH_DEFINITIONS;
  return (
    <div id={id} class={plain ? 'marked-phrase-words marked-phrase-words-plain' : 'marked-phrase-words'} style={{ minHeight: `${least}px` }} role="group" aria-label={`${name}, word by word`}>
      {words.map((word, i) => (
        <WordButton key={i} word={word} lang={lang} plain={plain} />
      ))}
    </div>
  );
}

function WordButton({ word, lang, plain }: { word: PhraseWord; lang: string; plain: boolean }) {
  const definition = useShortDefinition(lang, plain ? null : word.slot);
  return (
    <button
      type="button"
      class="panel-button marked-phrase-word"
      onClick={(event) => {
        event.stopPropagation();
        defineWord(word.span);
      }}
    >
      <span class={word.own ? 'marked-phrase-own book-lang' : 'book-lang'} lang={lang}>
        {word.printed}
      </span>
      {!plain && <UnderWord definition={definition} />}
    </button>
  );
}

/** A word's short definition under it; its room stays empty while it is looked up, and where there is none. */
function UnderWord({ definition }: { definition: string | null }) {
  return (
    <span class="marked-phrase-word-definition" dir="auto">
      {briefly(definition ?? '') || '\u00a0'}
    </span>
  );
}

/**
 * A phrase with no definition of its own (Ane, 26 Dec 2026): its words in one unbroken highlight, each with its short
 * definition under it, so that the reader can put the phrase together.
 */
export function WordsWithDefinitions({ id, name, parts, level, lang, children }: { id: string; /** The phrase, which names the panel to a screen reader without the definitions between its words. */ name: string; parts: readonly PhrasePart[]; level: Level | null; lang: string; children?: ComponentChildren }) {
  const line = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => markLineEnds(line.current));
  return (
    <div id={id} ref={line} class="marked-phrase-parts" role="group" aria-label={name}>
      {parts.map((part, i) => (
        <PartWithDefinition key={i} part={part} level={level} lang={lang} />
      ))}
      {children}
    </div>
  );
}

function PartWithDefinition({ part, level, lang }: { part: PhrasePart; level: Level | null; lang: string }) {
  const looked = useShortDefinition(lang, part.definition === null ? part.slot : null);
  return (
    <span class="marked-phrase-part">
      <span class="marked-phrase-part-word marked-phrase-own book-lang" lang={lang} data-level={level ?? undefined}>
        <HanReading text={part.printed} lang={lang} />
      </span>
      <UnderWord definition={part.definition ?? looked} />
    </span>
  );
}

/** Tells the first and the last part of each line, where the highlight has its rounded ends (the parts wrap as they fit). */
function markLineEnds(line: HTMLElement | null): void {
  const parts = [...(line?.querySelectorAll<HTMLElement>('.marked-phrase-part') ?? [])];
  const tops = parts.map((part) => part.offsetTop);
  parts.forEach((part, i) => {
    part.toggleAttribute('data-line-start', tops[i - 1] !== tops[i]);
    part.toggleAttribute('data-line-end', tops[i + 1] !== tops[i]);
  });
}

/** The most lines the sentence takes; a longer one is cut around the phrase. */
const MOST_LINES = 3;
/** Each try at fitting it takes this much less. */
const SHORTER = 0.92;

/** The phrase's whole sentence in English, with the words the phrase turned into in bold, and the label that says a machine made it. */
export function SentenceInEnglish({ english, at }: { english: InEnglish; /** How far into the sentence the phrase stands, 0 to 1. */ at: number }) {
  const line = useRef<HTMLParagraphElement>(null);
  const { text, bold } = english;
  const [most, setMost] = useState(text.length);
  useLayoutEffect(() => setMost(text.length), [text]);
  useLayoutEffect(() => {
    const lines = linesOf(line.current);
    if (lines > MOST_LINES) setMost((now) => Math.floor(Math.min(now, text.length) * Math.min(SHORTER, MOST_LINES / lines)));
  }, [text, most]);
  const shown = useMemo(() => {
    const middle = Math.round(at * text.length);
    const from = bold[0]?.start ?? middle;
    return stretchAround(text, from, bold.at(-1)?.end ?? from, most, true);
  }, [text, bold, most, at]);
  return (
    <p ref={line} class="marked-phrase-english" dir="ltr">
      <EnglishText english={english} shown={shown} /> <span class="marked-phrase-label">Translation</span>
    </p>
  );
}

function linesOf(el: HTMLElement | null): number {
  if (!el) return 0;
  return Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)) || 0;
}

/** An English sentence with its bold words; `shown`: only this stretch of it, with three dots where it is cut. */
export function EnglishText({ english: { text, bold }, shown = { start: 0, end: text.length } }: { english: InEnglish; shown?: { start: number; end: number } }) {
  const pieces: ComponentChildren[] = [];
  let from = shown.start;
  for (const { start, end } of bold) {
    if (start < from || end > shown.end) continue;
    pieces.push(text.slice(from, start), <b key={start}>{text.slice(start, end)}</b>);
    from = end;
  }
  return (
    <>
      {shown.start > 0 && '…'}
      {pieces}
      {text.slice(from, shown.end).trimEnd()}
      {shown.end < text.length && '…'}
    </>
  );
}
