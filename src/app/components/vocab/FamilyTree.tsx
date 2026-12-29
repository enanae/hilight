/**
 * A word's family in its entry (story V5): the word in the middle, its
 * relatives around it, and under the tree a panel of fixed height that is
 * always there (Ane, 2 December 2026: nothing appears where nothing was).
 *
 * - The panel starts with what the family shares: the stem or syllable, and
 *   where it comes from.
 * - A tap on a relative shows that word in the panel: its meaning, how it is
 *   built, a sentence it is in, and the way into its own entry. A tap on the
 *   middle word goes back to what the family shares.
 * - A family bigger than the tree gives its last circle to "N more", which
 *   lists the rest in the panel.
 * - Korean: a relative's other syllables lead to their own families ("All 생
 *   words"), which re-centres the tree on that word, with a trail back.
 * - Arabic (stories WF4-WF5): the family is the words of the word's root. The
 *   root stands over the tree as a heading, with the root's plainest word
 *   ("ك ت ب, as in كَتَبَ to write"); every word is written with its vowels and
 *   the root's letters dark inside it, the letters the pattern adds pale.
 *
 * Words the reader has read come first, then those later in the book (family-places.ts), with a solid edge; the
 * others have a dashed edge and no mark until they get a level. Every word answers
 * as in the book (PanelWord): a hold opens the level strip.
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useStartAgain } from '../../use-start-again';
import { characterFacts, familyOf, isAffix, lettersFamily, wordReading, loadFamilies, splitShared, syllableFacts, syllablesOf, type CharactersData, type Family, type FamilyData, type LettersData, type Relative } from '../../../families/families';
import { wordKeyOf } from '../../../text/word-key';
import { readingOf } from '../../../text/word-reading';
import { inReadingOrder, whereRead, withBookWords, type FirstPlace } from '../../../families/family-places';
import { rootLetterPlaces, rootLetters } from '../../../families/root-letters';
import { fallbackForms } from '../../../dictionary/fallback-forms';
import type { ParadigmTable } from '../../../forms/paradigms';
import { useParadigms } from './use-paradigms';
import { useLookup, useRowGloss } from './meaning';
import { lemmaOf } from '../word-panel/senses';
import { keptHeadFacts } from '../../../dictionary/word-history';
import { isArabicMark } from '../../../text/arabic-marks';
import { bookText } from '../../../text/script';
import { arrange, branch, centrePlace, circleGloss, howBuilt, ringPlaces, RELATIVE_RADIUS, CENTRE_RADIUS, TREE_HEIGHT, TREE_WIDTH, type Place } from '../../../families/tree';
import type { Book } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import { placeInBook, type Occurrence } from '../../../vocab/occurrences';
import { standsFor } from '../../../vocab/stands-for';
import { vocabulary } from '../../../vocab/vocabulary';
import { formatCount } from '../../format';
import { Icon } from '../Icon';
import { PanelWord } from './PanelWord';
import { SentenceText } from './SentenceText';
import { useOccurrences } from './use-occurrences';
import { percentText } from '../../../percent';
import { readingOf as bookReadingOf, storyEdgesOf } from '../../book-reading';
import { storyShareAt } from '../../story-share';
import { pointsWithMouse, pressWord } from '../../input-modality';
import { clickChangesLevel } from '../../level-ring';
import { familyParts, sharedSyllable, wordParts, type PartChoice } from '../../../families/word-parts';
import { WordPartsLine } from '../word-panel/WordPartsLine';
import { UNKNOWN } from '../../../types';
import { showsHanja } from '../../state';
import { likelyChoice, wordChoices, type WordChoice } from '../../../families/word-choice';
import { definitionsPicked } from '../../picked-definition';
import { splitAtWord, useSentenceTranslations } from '../../sentence-help';

/** The language's family file once fetched; null while it is fetched, or when the language has none. */
export function useFamilies(language: string): FamilyData | null {
  return useFamiliesLoad(language) ?? null;
}

/** The language's family data: undefined while its file is still loading, null when it has none or it could not load. */
export function useFamiliesLoad(language: string): FamilyData | null | undefined {
  const [data, setData] = useState<{ language: string; data: FamilyData | null } | null>(null);
  useEffect(() => {
    let current = true;
    void loadFamilies(language).then((loaded) => current && setData({ language, data: loaded }));
    return () => {
      current = false;
    };
  }, [language]);
  return data?.language === language ? data.data : undefined;
}

interface Props {
  data: FamilyData;
  /** The entry's word. */
  word: string;
  language: string;
  book: Book | null;
  splitting: number;
  position: { sectionIndex: number; scrollFraction: number } | null;
  /** The open book's words, by key; null without a book, or while it is read. */
  bookWords: ReadonlyMap<string, unknown> | null;
  /** Where the open book first has each of these words. */
  placesOf: (words: readonly string[]) => (word: string) => FirstPlace | undefined;
  /** A word with the forms the panel knows of it, for its sentences. */
  groupOf: (word: string) => WordGroup;
  /** Opens a relative's page, on its definition the family file gives (the one that fits this family). */
  onOpenEntry: (word: string, definition?: string) => void;
  /** The definition the word's page shows (chosen on Define): a printed word that is two dictionary words starts on its word. */
  definition?: string | null;
}

/** A word the tree is centred on: the entry's word, or for Korean a relative reached through one of its syllables. */
interface Centre {
  word: string;
  syllable?: string;
}

/** What the panel under the tree shows: what the family shares, a relative, or the relatives beyond the tree. */
interface Look {
  word: string | null;
  more: boolean;
}

const NOTHING: Look = { word: null, more: false };

export function FamilyTree({ data, word: shown, language, book, splitting, position, bookWords, placesOf, groupOf, onOpenEntry, definition = null }: Props): JSX.Element | null {
  const paradigms = useParadigms(language);
  const table = paradigms === 'loading' ? null : paradigms;
  const choices = table ? wordChoices(data, shown, table.lemmasOf(shown)) : [];
  const likely = useLikelyChoice(choices, shown, language, book, splitting, position, groupOf, definition);
  const [chosenWord, setChosenWord] = useState<string | null>(null);
  useStartAgain(() => setChosenWord(null), [shown, data]);
  // The dictionary's own dictionary form, for a form no table holds (Turkish babası: baba); the page has looked it up.
  const lookup = useLookup(language, shown, 0);
  const dictionaryForm = lookup?.ok ? lemmaOf(lookup.entry, shown) : null;
  const word = chosenWord ?? (choices.length > 1 ? choices[likely]!.word : familyWord(data, shown, language, table, dictionaryForm));
  const [trail, setTrail] = useState<Centre[]>([]);
  const [look, setLook] = useState<Look>(NOTHING);
  const hasLevel = (other: string) => vocabulary.level(language, wordKeyOf(other, language)) !== UNKNOWN;
  const parts = familyParts(data, word, showsHanja.value === true, language, hasLevel);
  const ownFamily = familyFor(data, word, undefined, language);
  // A Korean word starts on the syllable the low word panel named ("관 as in 도서관"), so that the page goes on from
  // where the panel left off (walkthrough, root cause 5); a word with no family of its own on its first part with one.
  const named = data.kind === 'syllables' ? sharedSyllable(data, word, hasLevel) : null;
  const namedPart = named ? (parts?.find((part) => part.family?.key === `${named.syllable}${named.hanja}`)?.family ?? null) : null;
  const firstPart = namedPart && namedPart.key !== ownFamily?.key ? namedPart : ownFamily ? null : (parts?.find((part) => part.family)?.family ?? null);
  const [part, setPart] = useState<PartChoice['family']>(firstPart);
  useEffect(() => {
    setTrail([]);
    setLook(NOTHING);
    setPart(firstPart);
  }, [word, data]);

  const centre = trail.at(-1) ?? (part ? { word: part.word, syllable: part.syllable } : { word });
  const found = familyFor(data, centre.word, centre.syllable, language);
  const family = useMemo(() => {
    const all = found && withBookWords(found, data, bookWords?.keys() ?? []);
    // The entry's word is left out of a family grown from one of its parts: it is the word the reader is looking at.
    return all && centre.word !== word ? { ...all, relatives: all.relatives.filter((r) => r.word !== word) } : all;
  }, [found?.key, centre.word, word, data, bookWords]);
  // Words read come first (family-places.ts), but a word marked here keeps its circle: the circle a click set a level on
  // stays under the pointer (R17: it jumped to the top of the ring), until the reader goes to another family.
  const { ordered, placeOf } = useMemo(() => {
    const placeOf = placesOf(family?.relatives.map((r) => r.word) ?? []);
    return { placeOf, ordered: family ? inReadingOrder(family, placeOf, hasLevel) : [] };
  }, [family, placesOf]);
  if (!family || ordered.length === 0) return <NoFamily text="No family is known for this word." />;
  const isMet = (relative: string) => whereRead(placeOf(relative), hasLevel(relative)) !== 'elsewhere';
  const { circles, rest } = arrange(ordered);

  const choosePart = (chosen: PartChoice['family']) => {
    setTrail([]);
    setLook(NOTHING);
    // The part whose family is the word's own grows the tree around the word itself, as before.
    setPart(chosen && ownFamily && chosen.key === ownFamily.key ? null : chosen);
  };

  const recentre = (next: Centre) => {
    setTrail((steps) => [...(steps.length === 0 ? [{ word }] : steps), next]);
    setLook(NOTHING);
  };
  const back = (index: number) => {
    setTrail((steps) => (index === 0 ? [] : steps.slice(0, index + 1)));
    setLook(NOTHING);
  };

  return (
    <section class="vb-entry-section vb-family" lang={language}>
      {choices.length > 1 ? (
        <WordChoiceRow choices={choices} language={language} current={word} onChoose={setChosenWord} />
      ) : (
        parts && <PartsRow parts={parts} language={language} current={family.key} onChoose={choosePart} />
      )}
      {data.kind === 'letters' && <RootHeading data={data} family={family} language={language} />}
      {trail.length > 1 && <Trail data={data} steps={trail} onBack={back} />}
      <Tree
        family={family}
        data={data}
        language={language}
        circles={circles}
        rest={rest.length}
        look={look}
        isMet={isMet}
        onLook={(relative) => setLook(look.word === relative && !look.more ? NOTHING : { word: relative, more: false })}
        onMore={() => setLook(look.more && look.word === null ? NOTHING : { word: null, more: true })}
        onCentre={() => setLook(NOTHING)}
      />
      {circles.some((relative) => !isMet(relative.word)) && <CircleKey />}
      <div class="vb-tpanel">
        {look.word !== null ? (
          <RelativeLook
            key={look.word}
            family={family}
            data={data}
            word={look.word}
            language={language}
            book={book}
            splitting={splitting}
            position={position}
            group={groupOf(look.word)}
            backToMore={look.more ? rest.length : 0}
            onBackToMore={() => setLook({ word: null, more: true })}
            onRecentre={(syllable) => recentre({ word: look.word!, syllable })}
            onOpenEntry={onOpenEntry}
          />
        ) : look.more ? (
          <MoreLook family={family} rest={rest} language={language} isMet={isMet} onLook={(relative) => setLook({ word: relative, more: true })} />
        ) : (
          <SharedLook family={family} data={data} language={language} centre={centre.word} />
        )}
      </div>
    </section>
  );
}

/**
 * The word whose family the tree shows: the entry's own, or, where the file has none for it and the language's table
 * of forms says it is a form of one dictionary word only (Finnish "kirjoissa", saved as printed: kirja), that word's;
 * else the dictionary form its dictionary entry names, for languages and forms no table holds (Turkish babası: baba).
 */
function familyWord(data: FamilyData, word: string, language: string, paradigms: ParadigmTable | null, dictionaryForm: string | null): string {
  if (familyFor(data, word, undefined, language)) return word;
  const lemmas = paradigms?.lemmasOf(word) ?? [];
  if (lemmas.length === 1 && familyFor(data, lemmas[0]!, undefined, language)) return lemmas[0]!;
  // A form no table holds, or one the table cannot tell apart: the dictionary form its dictionary entry names.
  return dictionaryForm && familyFor(data, dictionaryForm, undefined, language) ? dictionaryForm : word;
}

/**
 * The word's family. An Arabic word's root is the one its Wiktionary page names, as the low word panel shows it, where
 * this device has read the page for the word or one of its other forms (الكتاب: كتاب); else the family file's.
 */
function familyFor(data: FamilyData, word: string, syllable: string | undefined, language: string): Family | null {
  if (data.kind !== 'letters') return familyOf(data, word, syllable);
  const forms = fallbackForms(language, word);
  const pageRoot = [word, ...forms].map((form) => keptHeadFacts(language, form)?.find((facts) => facts.root)?.root).find(Boolean) ?? null;
  return lettersFamily(data, word, pageRoot, forms);
}

/**
 * An Arabic family's root over the tree (WF5, design check of 8 Dec, option A): its letters, spaced, and the root's
 * plainest word with its meaning. Plain text, not a pick-one row: one root is not a choice.
 */
function RootHeading({ data, family, language }: { data: LettersData; family: Family; language: string }): JSX.Element {
  const basic = family.about.root;
  const facts = basic ? data.words[basic] : undefined;
  return (
    <div class="vb-root">
      <p class="vb-root-letters book-lang" lang={language} dir="rtl">
        {rootLetters(family.key).join(' ')}
      </p>
      {basic && facts?.g && (
        <p class="vb-root-as">
          Root, as in{' '}
          <span class="book-lang" lang={language} dir="rtl">
            {facts.v ?? basic}
          </span>{' '}
          {circleGloss(facts.g)}
        </p>
      )}
    </div>
  );
}

/**
 * The likely word of a printed word that is two dictionary words (word-choice.ts), read off the reader's picked meaning
 * or the last sentence met with it, translated where this device can without asking. 0 while nothing tells.
 */
function useLikelyChoice(
  choices: readonly WordChoice[],
  shown: string,
  language: string,
  book: Book | null,
  splitting: number,
  position: Props['position'],
  groupOf: Props['groupOf'],
  definition: string | null,
): number {
  const choosing = choices.length > 1;
  const group = groupOf(shown);
  const found = useOccurrences(choosing ? book : null, language, splitting, group);
  const occurrences = found?.occurrences ?? [];
  const readTo = found && position ? placeInBook(found.sectionStarts, position.sectionIndex, position.scrollFraction) : null;
  const sentence = choosing && occurrences.length > 0 ? occurrences[lastMet(occurrences, readTo)]!.sentence : null;
  const members = new Set(group.words.map((w) => w.word));
  const around = sentence ? splitAtWord(sentence, language, (key) => members.has(key) || standsFor(key, group.key, language)) : null;
  const translations = useSentenceTranslations(around, language);
  return choosing ? likelyChoice(choices, definition ?? definitionsPicked(language, shown)[0] ?? null, translations) : 0;
}

/**
 * A printed word that is two dictionary words (Swedish kon: "cone", or a form of ko, "cow"): which one the tree is
 * for, a pick-one row like the parts row, starting on the likely one.
 */
function WordChoiceRow({ choices, language, current, onChoose }: { choices: readonly WordChoice[]; language: string; current: string; onChoose: (word: string) => void }): JSX.Element {
  return (
    <div class="joined-row vb-parts" role="group" aria-label="Which word this is">
      {choices.map((choice) => (
        <button key={choice.word} type="button" aria-pressed={choice.word === current} onClick={() => onChoose(choice.word)}>
          <span class="vb-part-text book-lang" lang={language}>
            {choice.word}
          </span>
          {choice.gloss && <span class="vb-part-under">{circleGloss(choice.gloss)}</span>}
        </button>
      ))}
    </div>
  );
}

/**
 * The word's parts above the tree (story WP3): a pick-one row, the chosen part the one the family below grows from.
 * A part no other word shares shows greyed out.
 */
function PartsRow({ parts, language, current, onChoose }: { parts: PartChoice[]; language: string; current: string; onChoose: (family: PartChoice['family']) => void }): JSX.Element {
  return (
    <div class="joined-row vb-parts" role="group" aria-label="Parts of the word">
      {parts.map((part, i) => (
        <button key={i} type="button" aria-pressed={part.family?.key === current} disabled={!part.family} onClick={() => onChoose(part.family)}>
          <span class="vb-part-text book-lang" lang={language}>
            {part.text}
          </span>
          {part.under && <span class="vb-part-under">{part.under}</span>}
        </button>
      ))}
    </div>
  );
}

/** The Korean trail: the words the tree was centred on, each a way back. */
function Trail({ data, steps, onBack }: { data: FamilyData; steps: Centre[]; onBack: (index: number) => void }): JSX.Element {
  return (
    <nav class="vb-trail" aria-label="Families you looked at">
      {steps.map((step, i) => {
        const label = step.syllable ? `${step.word} (${syllableFacts(data, step.syllable).sound})` : step.word;
        return (
          <span key={i}>
            {i > 0 && <Icon name="chevron-right" size="1em" class="text-arrow" />}
            {i < steps.length - 1 ? (
              <button type="button" class="vb-link" onClick={() => onBack(i)}>
                {label}
              </button>
            ) : (
              <span aria-current="true">{label}</span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

interface TreeProps {
  family: Family;
  data: FamilyData;
  language: string;
  circles: Relative[];
  rest: number;
  look: Look;
  isMet: (word: string) => boolean;
  onLook: (word: string) => void;
  onMore: () => void;
  onCentre: () => void;
}

/** The circles and their branches, drawn at full size and scaled down to fit a narrow panel. */
/** What the two kinds of circle mean, drawn (story GT6): a dark dot and a pale ring, each with its few words. */
function CircleKey(): JSX.Element {
  return (
    <p class="vb-circle-key">
      <span>
        <span class="vb-key-dot" aria-hidden="true" />
        in this book or marked
      </span>
      <span>
        <span class="vb-key-dot vb-key-ring" aria-hidden="true" />
        not in this book and not marked
      </span>
    </p>
  );
}

function Tree({ family, data, language, circles, rest, look, isMet, onLook, onMore, onCentre }: TreeProps): JSX.Element {
  const frame = useRef<HTMLDivElement>(null);
  const scale = useFitScale(frame);
  const places = ringPlaces(circles.length + (rest > 0 ? 1 : 0));
  const morePlace = rest > 0 ? places[circles.length] : undefined;
  return (
    <div ref={frame} class="vb-tree-frame" style={{ height: `${TREE_HEIGHT * scale}px` }}>
      <div class="vb-tree" style={{ width: `${TREE_WIDTH}px`, height: `${TREE_HEIGHT}px`, transform: scale < 1 ? `scale(${scale})` : undefined }}>
        <svg class="vb-tree-lines" viewBox={`0 0 ${TREE_WIDTH} ${TREE_HEIGHT}`} width={TREE_WIDTH} height={TREE_HEIGHT} aria-hidden="true">
          {places.map((place, i) => {
            const line = branch(place);
            return <line key={i} x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y} />;
          })}
        </svg>
        <ul class="vb-tree-relatives" aria-label={`${formatCount(family.relatives.length)} ${family.relatives.length === 1 ? 'word' : 'words'} in the family`}>
          {circles.map((relative, i) => (
            <li key={relative.word}>
              <Circle
                place={places[i]!}
                radius={RELATIVE_RADIUS}
                relative={relative}
                family={family}
                data={data}
                language={language}
                met={isMet(relative.word)}
                pressed={look.word === relative.word && !look.more}
                onPress={() => onLook(relative.word)}
              />
            </li>
          ))}
          {morePlace && (
            <li>
              <button
                type="button"
                class="vb-node vb-node-more"
                aria-pressed={look.more && look.word === null}
                style={circleStyle(morePlace, RELATIVE_RADIUS)}
                onClick={onMore}
              >
                <span class="vb-node-word">{formatCount(rest)} more</span>
                <span class="vb-node-gloss" lang="en">{pressWord().toLowerCase()} to see them</span>
              </button>
            </li>
          )}
        </ul>
        <Circle place={centrePlace()} radius={CENTRE_RADIUS} relative={family.centre} family={family} data={data} language={language} met centre pressed={false} onPress={onCentre} />
      </div>
    </div>
  );
}

/** The scale that fits the tree's full width into its frame: 1 when it fits. */
function useFitScale(frame: { current: HTMLElement | null }): number {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const fit = () => setScale(Math.min(1, element.clientWidth / TREE_WIDTH) || 1);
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

interface CircleProps {
  place: Place;
  radius: number;
  relative: Relative;
  family: Family;
  data: FamilyData;
  language: string;
  met: boolean;
  centre?: boolean;
  pressed: boolean;
  onPress: () => void;
}

/** One word of the tree: the word with the shared part in bold, for Korean its Hanja, and a short meaning. */
function Circle({ place, radius, relative, family, data, language, met, centre = false, pressed, onPress }: CircleProps): JSX.Element {
  // Each circle's hanja only for a reader who reads them (WP2); the panel under the tree still says what the family shares.
  const hanja = data.kind === 'syllables' && showsHanja.value === true ? relative.h : undefined;
  // A Chinese or Japanese word's reading under it: readers of characters want the reading first (word parts round).
  const reading = data.kind === 'characters' ? (readingOf(relative.word, language) ?? wordReading(data, relative.word)) : undefined;
  return (
    <button
      type="button"
      class={'vb-node' + (centre ? ' vb-node-centre' : '') + (met ? '' : ' vb-node-unmet')}
      aria-pressed={centre ? undefined : pressed}
      title={centre ? 'Show what the family shares' : undefined}
      style={circleStyle(place, radius)}
      onClick={onPress}
    >
      <span class={'vb-node-word book-lang' + (relative.word.length > 11 ? ' longer' : relative.word.length > 7 ? ' long' : '')} {...bookText(language)}>
        <MarkedWord word={relative.word} shown={relative.v} shared={family.shared} letters={family.kind === 'letters'} language={language} met={met} onMeaning={onPress} />
      </span>
      {hanja && <SharedHanja hanja={hanja} word={relative.word} sound={family.shared} />}
      {reading && <span class={'vb-node-reading' + ([...reading].length > 5 ? ' long' : '')}>{reading}</span>}
      <span class="vb-node-gloss" lang="en">{circleGloss(relative.g) || partsGloss(data, relative) || <LookedUpGloss language={language} word={relative.word} />}</span>
    </button>
  );
}

/** The dictionary's definition of a word the family file has none for: a word it does not have (东区), and most Norwegian ones. */
function LookedUpGloss({ language, word }: { language: string; word: string }): JSX.Element {
  const place = useRef<HTMLSpanElement>(null);
  return <span ref={place}>{circleGloss(useRowGloss(language, word, place))}</span>;
}

/**
 * For a word the file has no definition of, the meanings of its parts, where each has one: "lydskrift" (phonetic
 * writing) is "sound + writing" (Ane, 11 Dec 2026: its circle showed the word alone). Empty otherwise.
 */
function partsGloss(data: FamilyData, relative: Relative): string {
  if (data.kind !== 'roots') return '';
  const parts = (relative.p ?? []).filter((part) => !/^-.*-$/u.test(part));
  if (parts.length < 2) return '';
  const meanings = parts.map((part) => (isAffix(part) ? '' : circleGloss(data.words[part]?.g)));
  return meanings.every(Boolean) ? meanings.join(' + ') : '';
}

interface MarkedWordProps {
  word: string;
  /** How the word is written here, where not as its key: an Arabic word with its vowels (كِتَاب). */
  shown?: string;
  shared: string | null;
  /** Whether `shared` is an Arabic root, whose letters stand apart in the word. */
  letters?: boolean;
  language: string;
  met: boolean;
  onMeaning?: () => void;
}

/**
 * A word of the family wearing its level's mark, with the shared part in
 * bold. A word not met and without a level wears no mark (it is not in a
 * book yet), but a hold still gives it one.
 */
function MarkedWord({ word, shown, shared, letters = false, language, met, onMeaning }: MarkedWordProps): JSX.Element {
  const level = vocabulary.level(language, word);
  const text = shown ?? word;
  const cut = letters ? null : splitShared(text, shared);
  return (
    <PanelWord word={word} level={level} lang={language} class={!met && level === 0 ? 'vb-unmarked' : undefined} onMeaning={onMeaning}>
      {letters && shared ? (
        <RootInWord text={text} root={shared} />
      ) : cut ? (
        <>
          {cut[0] && <span class="vb-rest">{cut[0]}</span>}
          <b>{cut[1]}</b>
          {cut[2] && <span class="vb-rest">{cut[2]}</span>}
        </>
      ) : (
        word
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

/** The panel at rest: what the family shares, and where it comes from. */
function SharedLook({ family, data, language, centre }: { family: Family; data: FamilyData; language: string; centre: string }): JSX.Element {
  if (family.kind === 'characters' && data.kind === 'characters') return <SharedCharacter family={family} data={data} language={language} centre={centre} />;
  if (family.kind === 'syllables') {
    const { sound, hanja, meaning } = syllableFacts(data, family.key);
    return (
      <>
        <p class="vb-tp-label">What the family shares</p>
        <p class="vb-tp-shared" lang="ko">
          {sound} {hanja}
        </p>
        <p class="vb-tp-note">
          <b lang="ko">{sound}</b> is written with the Hanja <b lang="ko">{hanja}</b>
          {meaning ? `, "${meaning}"` : ''}. Words with this syllable share its meaning, at the start of a word or at its end.
        </p>
      </>
    );
  }
  if (family.kind === 'letters') {
    return (
      <>
        <p class="vb-tp-label">What the family shares</p>
        <p class="vb-tp-note">
          The dark letters in each word are the root{' '}
          <b class="book-lang" lang="ar" dir="rtl">
            {rootLetters(family.key).join(' ')}
          </b>
          . The pale ones are added around it.
        </p>
      </>
    );
  }
  const root = family.about.root ?? family.key;
  if (isAffix(root)) {
    return (
      <>
        <p class="vb-tp-label">What the family shares</p>
        <p class="vb-tp-shared book-lang">{root}</p>
        <p class="vb-tp-note">
          Words made with <b class="book-lang">{root}</b>.
        </p>
      </>
    );
  }
  return (
    <>
      <p class="vb-tp-label">What the family shares</p>
      <p class="vb-tp-shared book-lang">{family.shared ?? root}</p>
      <p class="vb-tp-note">
        Words built from <b class="book-lang">{root}</b>
        {family.shared && family.shared !== root ? (
          <>
            , most of them with <b class="book-lang">{family.shared}</b> in them
          </>
        ) : null}
        .
      </p>
    </>
  );
}


/**
 * What a Chinese or Japanese family shares (WF6): the character with its reading in the word the tree is drawn
 * around, and its meaning where one fits its words; else a word the reader has that is written with it, with that
 * word's definition, as the Korean syllables do (a wrong meaning is worse than none).
 */
function SharedCharacter({ family, data, language, centre }: { family: Family; data: CharactersData; language: string; centre: string }): JSX.Element {
  const char = family.key;
  const reading = characterFacts(data, centre).find((facts) => facts.character === char)?.reading;
  const meaning = data.meanings[char];
  const example = meaning ? undefined : family.relatives.find((r) => r.g && vocabulary.level(language, r.word) !== UNKNOWN);
  return (
    <>
      <p class="vb-tp-label">What the family shares</p>
      <p class="vb-tp-shared book-lang" lang={language}>
        {char}
        {reading && <span class="vb-tp-reading"> {reading}</span>}
      </p>
      <p class="vb-tp-note">
        Every word here is written with{' '}
        <b class="book-lang" lang={language}>
          {char}
        </b>
        {meaning ? (
          `, a character that means "${meaning}"`
        ) : example ? (
          <>
            , as in{' '}
            <b class="book-lang" lang={language}>
              {example.word}
            </b>{' '}
            "{circleGloss(example.g)}"
          </>
        ) : null}
        .
      </p>
    </>
  );
}

/**
 * How many of the relatives beyond the tree show at first; the rest behind "Show N more". A list of up to
 * FIRST_CHIPS + 3 shows whole, as a button for a few more would take nearly their room.
 */
const FIRST_CHIPS = 12;

/** The relatives beyond the tree, each a tap away. They flow in the page's own scroll, never in a box of their own. */
function MoreLook({ family, rest, language, isMet, onLook }: { family: Family; rest: Relative[]; language: string; isMet: (word: string) => boolean; onLook: (word: string) => void }): JSX.Element {
  const [all, setAll] = useState(rest.length <= FIRST_CHIPS + 3);
  const shown = all ? rest : rest.slice(0, FIRST_CHIPS);
  return (
    <>
      <p class="vb-tp-label">{`${formatCount(rest.length)} more ${rest.length === 1 ? 'word' : 'words'} in the family. ${pressWord()} one to look at it.`}</p>
      <ul class="vb-chips">
        {shown.map((relative) => {
          const met = isMet(relative.word);
          return (
            <li key={relative.word}>
              <button type="button" class={'vb-chip book-lang' + (met ? '' : ' vb-chip-unmet')} {...bookText(language)} onClick={() => onLook(relative.word)}>
                <MarkedWord word={relative.word} shown={relative.v} shared={family.shared} letters={family.kind === 'letters'} language={language} met={met} onMeaning={() => onLook(relative.word)} />
              </button>
            </li>
          );
        })}
      </ul>
      {!all && (
        <button type="button" class="btn btn-secondary btn-small vb-show-chips" onClick={() => setAll(true)}>
          Show {formatCount(rest.length - shown.length)} more
        </button>
      )}
    </>
  );
}

interface RelativeLookProps {
  family: Family;
  data: FamilyData;
  word: string;
  language: string;
  book: Book | null;
  splitting: number;
  position: { sectionIndex: number; scrollFraction: number } | null;
  group: WordGroup;
  /** When the relative was picked from "N more": how many, for the way back; else 0. */
  backToMore: number;
  onBackToMore: () => void;
  onRecentre: (syllable: string) => void;
  onOpenEntry: (word: string, definition?: string) => void;
}

/** One relative in the panel: its meaning, how it is built, a sentence it is in, and the way into its entry. */
function RelativeLook({ family, data, word, language, book, splitting, position, group, backToMore, onBackToMore, onRecentre, onOpenEntry }: RelativeLookProps): JSX.Element {
  const found = useOccurrences(book, language, splitting, group);
  const occurrences = found?.occurrences ?? [];
  // The sentence last met, as in the peek, until the arrows pick another.
  const [picked, setIndex] = useState<number | null>(null);
  const readTo = found && position ? placeInBook(found.sectionStarts, position.sectionIndex, position.scrollFraction) : null;
  const index = picked ?? lastMet(occurrences, readTo);
  const occurrence = occurrences[index];
  const members = new Set(group.words.map((w) => w.word));
  const matches = (key: string) => members.has(key) || standsFor(key, group.key, language);
  const others = data.kind === 'syllables' || data.kind === 'characters' ? syllablesOf(data, word).filter((key) => key !== family.key) : [];
  const lineParts = wordParts(data, word, language);

  return (
    <>
      {backToMore > 0 && (
        <button type="button" class="vb-link vb-tp-back" onClick={onBackToMore}>
          {`Back to the other ${formatCount(backToMore)} ${backToMore === 1 ? 'word' : 'words'}`}
        </button>
      )}
      <div class="vb-tp-head">
        <span class="vb-tp-word book-lang" {...bookText(language)}>
          <MarkedWord word={word} shown={data.words[word]?.v} shared={family.kind === 'letters' ? family.shared : null} letters={family.kind === 'letters'} language={language} met />
        </span>
        <span class="vb-tp-gloss">{data.words[word]?.g ?? <LookedUpGloss language={language} word={word} />}</span>
      </div>
      {/* A relative's parts as the low word panel and Practice show them: one split, one look (walkthrough, root cause 5). */}
      {lineParts && <WordPartsLine parts={{ kind: 'parts', parts: lineParts }} lang={language} class="vb-tp-parts" />}
      <p class="vb-tp-how">
        {!lineParts && <BuiltFrom data={data} word={word} family={family} />}
        {others.map((key) => (
          <button key={key} type="button" class="vb-link vb-tp-syllable" onClick={() => onRecentre(key)}>
            All {syllableFacts(data, key).sound} words
          </button>
        ))}
      </p>
      <p class="vb-tp-sentence book-lang" {...(occurrence ? bookText(language) : {})}>
        {!book ? (
          <span class="vb-quiet">Open a book to see the sentences this word is in.</span>
        ) : found === null ? (
          <span class="vb-quiet">Finding the sentences in this book…</span>
        ) : occurrence ? (
          <SentenceText text={occurrence.sentence} language={language} matches={matches} />
        ) : (
          <span class="vb-quiet">
            This word is not in the book you have open.
            <br />
            {changeHint()}
          </span>
        )}
      </p>
      <div class="vb-tp-foot">
        <button type="button" class="vb-step-btn" aria-label="Previous sentence" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          <Icon name="chevron-left" size={20} />
        </button>
        <span class="vb-tp-where" aria-live="polite">
          {occurrence && found ? `Sentence ${formatCount(index + 1)} of ${formatCount(occurrences.length)}, ${percentText(storyShareAt(occurrence.at, found.sectionStarts, storyEdgesOf(bookReadingOf(book))))} of the way into the book` : 'No sentences'}
        </span>
        <button type="button" class="vb-step-btn" aria-label="Next sentence" disabled={index >= occurrences.length - 1} onClick={() => setIndex(index + 1)}>
          <Icon name="chevron-right" size={20} />
        </button>
        <button type="button" class="btn-secondary vb-tp-open" onClick={() => onOpenEntry(word, data.words[word]?.g || undefined)}>
          Open entry
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </div>
    </>
  );
}

/** How a relative is built: "des- (undoing) + hacer", or for Korean "대 大 big + 학 學 to learn". */
function BuiltFrom({ data, word, family }: { data: FamilyData; word: string; family: Family }): JSX.Element | null {
  // The roots' split shows as the parts line (WordPartsLine) where it can be trusted; else only the word it is built from.
  const parts = data.kind === 'syllables' || data.kind === 'characters' ? howBuilt(data, word) : [];
  if (parts.length === 0) {
    // An Arabic family's root is drawn in every word, over the tree: no "built from" line.
    if (family.kind === 'letters') return null;
    const root = family.about.root;
    if (!root || root === word) return null;
    return (
      <>
        Built from <b class="book-lang">{root}</b>.{' '}
      </>
    );
  }
  return (
    <>
      {parts.map((piece, i) => (
        <span key={i}>
          {i > 0 && ' + '}
          <b class="book-lang">
            {piece.part}
            {piece.hanja && showsHanja.value === true ? ` ${piece.hanja}` : ''}
          </b>
          {piece.reading ? ` ${piece.reading}` : ''}
          {piece.meaning ? ` "${circleGloss(piece.meaning)}"` : ''}
        </span>
      ))}
      .{' '}
    </>
  );
}

/** Where a word has no family to show: said, so that the reader doesn't look for one (round finding). */
export function NoFamily({ text }: { text: string }): JSX.Element {
  return (
    <section class="vb-entry-section vb-family">
      <p class="vb-hint">{text}</p>
    </section>
  );
}

/** The last sentence at or before the reader's place, else the first. */
function lastMet(occurrences: readonly Occurrence[], readTo: number | null): number {
  if (readTo === null) return 0;
  let last = 0;
  occurrences.forEach((o, i) => {
    if (o.at <= readTo) last = i;
  });
  return last;
}

/** How a level is changed here: with a mouse a click, with a finger a hold, as in the book. */
function changeHint(): string {
  if (!pointsWithMouse()) return 'Hold the word to change its level, as you do while reading.';
  return clickChangesLevel.value ? 'Click the word to change its level, as you do while reading.' : 'Right-click the word to change its level, as you do while reading.';
}
