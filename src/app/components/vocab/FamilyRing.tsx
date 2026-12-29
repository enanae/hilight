/**
 * The words of a family in circles around the reader's word (Ane's choice of 29 Dec 2026, number 17): each with the part
 * the family shares in bold, its reading or hanja where it has one, and a short definition. A press on a circle shows
 * the word on the card over the ring (FamilyCard.tsx). Every word answers as in the book (PanelWord): a hold opens the
 * strip of levels, and a word never marked wears Unknown's line.
 */
import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { wordReading, splitShared, type Family, type FamilyData, type Relative, isAffix } from '../../../families/families';
import { rootLetterPlaces } from '../../../families/root-letters';
import { branch, CENTRE_RADIUS, circleText, divideAt, FLAT, RING_PLACES, RING_WIDTH, ringPage, ROUND, WORD_RADIUS, type Place } from '../../../families/tree';
import { SHORT_WINDOW } from '../../../screen-size';
import { isArabicMark } from '../../../text/arabic-marks';
import { bookText } from '../../../text/script';
import { readingOf } from '../../../text/word-reading';
import { vocabulary } from '../../../vocab/vocabulary';
import { formatCount } from '../../format';
import { showsHanja } from '../../state';
import { useMediaQuery } from '../../use-media';
import { useRowGloss } from './meaning';
import { PanelWord } from './PanelWord';

interface Props {
  family: Family;
  data: FamilyData;
  language: string;
  /** The words of the chosen group. */
  words: readonly Relative[];
  /** Which five of them are shown, when there are more than six. */
  page: number;
  onMore: () => void;
  /** The word on the card, or null. */
  pressed: string | null;
  onPress: (word: string) => void;
}

/** The circles and the lines to them, drawn at full size and scaled down to fit a narrow panel. */
export function FamilyRing({ family, data, language, words, page, onMore, pressed, onPress }: Props): JSX.Element {
  const frame = useRef<HTMLDivElement>(null);
  const scale = useFitScale(frame);
  const shape = useMediaQuery(SHORT_WINDOW) ? FLAT : ROUND;
  const { shown, left, paged } = ringPage(words, page);
  const places = shape.places(paged ? RING_PLACES : shown.length);
  const morePlace = paged ? places.at(-1) : undefined;
  const drawn = [...places.slice(0, shown.length), ...(morePlace ? [morePlace] : [])];
  return (
    <div ref={frame} class="vb-tree-frame" style={{ height: `${shape.height * scale}px` }}>
      <div class="vb-tree" style={{ width: `${RING_WIDTH}px`, height: `${shape.height}px`, transform: scale < 1 ? `scale(${scale})` : undefined }}>
        <svg class="vb-tree-lines" viewBox={`0 0 ${RING_WIDTH} ${shape.height}`} width={RING_WIDTH} height={shape.height} aria-hidden="true">
          {drawn.map((place, i) => {
            const line = branch(shape.centre, place);
            return <line key={i} x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y} />;
          })}
        </svg>
        <ul class="vb-tree-relatives" aria-label={`${formatCount(words.length)} ${words.length === 1 ? 'word' : 'words'}`}>
          {shown.map((relative, i) => (
            <li key={relative.word}>
              <button type="button" class="vb-node" aria-pressed={pressed === relative.word} style={circleStyle(places[i]!, WORD_RADIUS)} onClick={() => onPress(relative.word)}>
                <CircleWord relative={relative} family={family} data={data} language={language} onMeaning={() => onPress(relative.word)} />
                <CircleGloss relative={relative} data={data} language={language} />
              </button>
            </li>
          ))}
          {morePlace && (
            <li key="more">
              <button type="button" class="vb-node vb-node-more" style={circleStyle(morePlace, WORD_RADIUS)} onClick={onMore}>
                <span class="vb-node-word">{left > 0 ? `${formatCount(left)} more` : 'Back'}</span>
              </button>
            </li>
          )}
        </ul>
        <div class="vb-node vb-node-centre" style={circleStyle(shape.centre, CENTRE_RADIUS)}>
          <CircleWord relative={family.centre} family={family} data={data} language={language} />
        </div>
      </div>
    </div>
  );
}

/** The scale that fits the ring's full width into its frame: 1 when it fits. */
function useFitScale(frame: { current: HTMLElement | null }): number {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const fit = () => setScale(Math.min(1, element.clientWidth / RING_WIDTH) || 1);
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return scale;
}

function circleStyle(place: Place, radius: number): Record<string, string> {
  return { left: `${place.x - radius}px`, top: `${place.y - radius}px`, width: `${radius * 2}px`, height: `${radius * 2}px` };
}

/** The word in a circle, a long one on two lines, and under it its hanja or its reading. */
function CircleWord({ relative, family, data, language, onMeaning }: { relative: Relative; family: Family; data: FamilyData; language: string; onMeaning?: () => void }): JSX.Element {
  // Each circle's hanja only for a reader who reads them (WP2).
  const hanja = data.kind === 'syllables' && showsHanja.value === true ? relative.h : undefined;
  // A Chinese or Japanese word's reading under it: readers of characters want the reading first (word parts round).
  const reading = data.kind === 'characters' ? (readingOf(relative.word, language) ?? wordReading(data, relative.word)) : undefined;
  const divided = family.kind === 'letters' ? null : divideAt(relative, family.shared);
  return (
    <>
      <span class={`vb-node-word book-lang ${wordSize([...relative.word].length, divided !== null, Boolean(reading))}`} {...bookText(language)}>
        <MarkedWord relative={relative} family={family} language={language} divided={divided} onMeaning={onMeaning} />
      </span>
      {hanja && <SharedHanja hanja={hanja} word={relative.word} sound={family.shared} />}
      {reading && <span class={'vb-node-reading' + ([...reading].length > 5 ? ' long' : '')}>{reading}</span>}
    </>
  );
}

/** How small a word is written to fit its circle, by its letters: a character is as wide as two of them. */
function wordSize(letters: number, isDivided: boolean, isCharacters: boolean): string {
  if (isDivided) return 'divided';
  if (isCharacters && letters === 4) return 'four';
  const width = isCharacters ? 2 * letters : letters;
  return width > 11 ? 'longer' : width > 7 ? 'long' : '';
}

/** A word's short definition in its circle, smaller where one of its words is long. */
function CircleGloss({ relative, data, language }: { relative: Relative; data: FamilyData; language: string }): JSX.Element {
  const inFile = circleText(relative.g) || partsGloss(data, relative);
  const draw = (gloss: string) => <span lang="en" class={'vb-node-gloss' + (circleText(gloss).split(' ').some((word) => word.length > 8) ? ' small' : '')}>{circleText(gloss)}</span>;
  return inFile ? draw(inFile) : <LookedUpGloss language={language} word={relative.word} draw={draw} />;
}

/** The dictionary's definition of a word of the book that the family file does not have (东区). */
export function LookedUpGloss({ language, word, draw = (gloss) => <>{gloss}</> }: { language: string; word: string; draw?: (gloss: string) => JSX.Element }): JSX.Element {
  const place = useRef<HTMLSpanElement>(null);
  const gloss = useRowGloss(language, word, place);
  return (
    <span ref={place} class="vb-looked-up" lang="en">
      {draw(gloss)}
    </span>
  );
}

/**
 * For a word the file has no definition of, the meanings of its parts, where each has one: "lydskrift" (phonetic
 * writing) is "sound + writing" (Ane, 11 Dec 2026: its circle showed the word alone). Empty otherwise.
 */
function partsGloss(data: FamilyData, relative: Relative): string {
  if (data.kind !== 'roots') return '';
  const parts = (relative.p ?? []).filter((part) => !/^-.*-$/u.test(part));
  if (parts.length < 2) return '';
  const meanings = parts.map((part) => (isAffix(part) ? '' : circleText(data.words[part]?.g)));
  return meanings.every(Boolean) ? meanings.join(' + ') : '';
}

interface MarkedWordProps {
  relative: Relative;
  family: Family;
  language: string;
  /** Where the word goes on to a second line, or null. */
  divided?: number | null;
  onMeaning?: (() => void) | undefined;
}

/** A word of the family wearing its level's mark, with the shared part in bold, and an Arabic word with its vowels. */
export function MarkedWord({ relative: { word, v: text = word }, family, language, divided = null, onMeaning }: MarkedWordProps): JSX.Element {
  const cut = family.kind === 'letters' ? null : splitShared(text, family.shared);
  const piece = (from: number, to: number) => (divided !== null && divided > from && divided < to ? <>{text.slice(from, divided)}-<br />{text.slice(divided, to)}</> : <>{text.slice(from, to)}{divided === to && <>-<br /></>}</>);
  const [before, after] = cut ? [cut[0].length, cut[0].length + cut[1].length] : [0, 0];
  return (
    <PanelWord word={word} level={vocabulary.level(language, word)} lang={language} {...(onMeaning && { onMeaning })}>
      {family.kind === 'letters' && family.shared ? (
        <RootInWord text={text} root={family.shared} />
      ) : cut ? (
        <>
          {before > 0 && <span class="vb-rest">{piece(0, before)}</span>}
          <b>{piece(before, after)}</b>
          {after < text.length && <span class="vb-rest">{piece(after, text.length)}</span>}
        </>
      ) : (
        piece(0, text.length)
      )}
    </PanelWord>
  );
}

/**
 * An Arabic word with its root's letters dark and the rest pale (WF5): each root letter with the vowel marks written on
 * it. Only the colour changes, not the weight, so that the letters still join. A word the root's letters cannot be
 * found in is shown whole.
 */
function RootInWord({ text, root }: { text: string; root: string }): JSX.Element {
  const places = rootLetterPlaces(text, root);
  if (!places) return <>{text}</>;
  const pieces: JSX.Element[] = [];
  let from = 0;
  places.forEach((at, i) => {
    if (at > from) pieces.push(<span key={`r${i}`} class="vb-rest">{text.slice(from, at)}</span>);
    let end = at + 1;
    while (end < text.length && isArabicMark(text[end]!)) end++;
    pieces.push(<b key={`b${i}`}>{text.slice(at, end)}</b>);
    from = end;
  });
  if (from < text.length) pieces.push(<span key="end" class="vb-rest">{text.slice(from)}</span>);
  return <>{pieces}</>;
}

/** A Korean word's Hanja, the character of the shared syllable in bold. */
function SharedHanja({ hanja, word, sound }: { hanja: string; word: string; sound: string | null }): JSX.Element {
  const at = sound ? [...word].indexOf(sound) : -1;
  return (
    <span class="vb-node-hanja" lang="ko">
      {[...hanja].map((char, i) => (i === at ? <b key={i}>{char}</b> : <span key={i}>{char}</span>))}
    </span>
  );
}
