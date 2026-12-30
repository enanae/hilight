/**
 * A word's family on its page in Vocabulary, for a reader who saw a pattern in the words of the book and looks into it
 * (Ane, 29 Dec 2026, number 17):
 *
 * - at the top, the parts of the word, a pick-one row: the family is of the chosen one. A word pressed below is shown on
 *   a card in the same place (FamilyCard.tsx), so that nothing moves;
 * - the family's words in circles around the word (FamilyRing.tsx);
 * - at the bottom, which of them: those the reader has read, those later in the book, or those that are not in it
 *   (families/family-places.ts).
 * - Arabic (stories WF4-WF5): the family is the words of the word's root. The root stands at the top, with its plainest
 *   word ("ك ت ب, as in كَتَبَ to write"); every word is written with its vowels and the root's letters dark inside it,
 *   the letters the pattern adds pale.
 */
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { useStartAgain } from '../../use-start-again';
import { familyOf, isAffix, lettersFamily, loadFamilies, syllableFacts, type Family, type FamilyData, type LettersData } from '../../../families/families';
import { familyGroups, withBookWords, type FirstPlace, type WhereRead } from '../../../families/family-places';
import { rootLetters } from '../../../families/root-letters';
import { fallbackForms } from '../../../dictionary/fallback-forms';
import type { ParadigmTable } from '../../../forms/paradigms';
import { useParadigms } from './use-paradigms';
import { useLookup } from './meaning';
import { lemmaOf } from '../word-panel/senses';
import { keptHeadFacts } from '../../../dictionary/word-history';
import { circleGloss } from '../../../families/tree';
import type { Book } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import { placeInBook, type Occurrence } from '../../../vocab/occurrences';
import { standsFor } from '../../../vocab/stands-for';
import type { ChapterNamer } from '../../chapter-names';
import type { IsRead } from '../../pages-read';
import { FamilyCard } from './FamilyCard';
import { FamilyRing } from './FamilyRing';
import { hasLevel } from './has-level';
import { useOccurrences } from './use-occurrences';
import { familyParts, sharedSyllable, type PartChoice } from '../../../families/word-parts';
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

interface Props extends FromPage {
  data: FamilyData;
  /** The entry's word. */
  word: string;
  language: string;
  position: { sectionIndex: number; scrollFraction: number } | null;
  /** The definition the word's page shows (chosen on Define): a printed word that is two dictionary words starts on its word. */
  definition?: string | null;
}

export function FamilyTree({ data, word: shown, language, position, definition = null, ...words }: Props): JSX.Element {
  const { book, splitting, groupOf } = words;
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
  const isMarked = (other: string) => hasLevel(language, other);
  const parts = familyParts(data, word, showsHanja.value === true, language, isMarked);
  const ownFamily = familyFor(data, word, undefined, language);
  // A Korean word starts on the syllable the low word panel named ("관 as in 도서관"), so that the page goes on from
  // where the panel left off (walkthrough, root cause 5); a word with no family of its own on its first part with one.
  const named = data.kind === 'syllables' ? sharedSyllable(data, word, isMarked) : null;
  const namedPart = named ? (parts?.find((part) => part.family?.key === `${named.syllable}${named.hanja}`)?.family ?? null) : null;
  const firstPart = namedPart && namedPart.key !== ownFamily?.key ? namedPart : ownFamily ? null : (parts?.find((part) => part.family)?.family ?? null);
  const [part, setPart] = useState<PartChoice['family']>(firstPart);
  useStartAgain(() => setPart(firstPart), [word, data]);

  // The part whose family is the word's own has the word itself in the middle.
  const other = part && part.key !== ownFamily?.key ? part : null;
  const family = other ? familyFor(data, other.word, other.syllable, language) : ownFamily;
  if (!family) return <FamilyMessage text={NONE_KNOWN} />;
  // Until the book has been read through, no word can be said to be in it or not.
  if (book && !words.bookWords) return <FamilyMessage text="Finding the words in this book…" />;
  const top =
    choices.length > 1 ? (
      <WordChoiceRow choices={choices} language={language} current={word} onChoose={setChosenWord} />
    ) : data.kind === 'letters' ? (
      <RootHeading data={data} family={family} language={language} />
    ) : parts ? (
      <PartsRow parts={parts} language={language} current={family.key} onChoose={setPart} />
    ) : (
      <SharedNote family={family} data={data} language={language} />
    );
  return <FamilyWords {...words} family={family} word={word} data={data} language={language} top={top} />;
}

/** What a family's words and the card of a pressed one need to know of the book and of the page they are on. */
interface FromPage {
  book: Book | null;
  splitting: number;
  /** The open book's words, by key; null without a book, or while it is read. */
  bookWords: ReadonlyMap<string, unknown> | null;
  /** Where the open book first has each of these words. */
  placesOf: (words: readonly string[]) => (word: string) => FirstPlace | undefined;
  /** Which places of the open book have been read; null without a book. */
  isRead: IsRead | null;
  chapterOf: ChapterNamer | null;
  /** A word with the forms the panel knows of it, for its sentences. */
  groupOf: (word: string) => WordGroup;
  /** Opens a word's page, on its definition the family file gives (the one that fits this family). */
  onOpenEntry: (word: string, definition?: string) => void;
}

/** The three groups in the order they are offered. Without a book there is none that a word could be missing from. */
const groupNames = (hasBook: boolean): [WhereRead, string][] => [
  ['read', 'You have read'],
  ['later', 'Later in this book'],
  ['elsewhere', hasBook ? 'Not in this book' : 'Other words'],
];

/** What of a family is on screen: which group, which five of its words, and the one on the card. */
interface Shown {
  where: WhereRead;
  page: number;
  pressed: string | null;
}

/** One family: its words in circles, by group, and the card of the one pressed. `top` is what stands above them. */
function FamilyWords({ family: fromFile, word, data, language, top, bookWords, placesOf, ...page }: FromPage & { family: Family; word: string; data: FamilyData; language: string; top: JSX.Element }): JSX.Element {
  // Worked out once, not at each change of a level: a word marked here stays in its group, and its circle under the
  // finger that marked it (R17: it jumped to the top of the ring).
  const { family, placeOf, groups } = useMemo(() => {
    const whole = withBookWords(fromFile, data, bookWords?.keys() ?? []);
    // The page's own word is the one the reader is looking at, also in a family grown from one of its parts.
    const relatives = whole.relatives.filter((relative) => relative.word !== word);
    const family = { ...whole, relatives };
    const placeOf = placesOf(relatives.map((relative) => relative.word));
    return { family, placeOf, groups: familyGroups(family, placeOf, (other) => hasLevel(language, other)) };
  }, [data, word, fromFile.key, bookWords, placesOf]);
  const names = groupNames(page.book !== null);
  const start: Shown = { where: names.find(([where]) => groups[where].length > 0)?.[0] ?? 'elsewhere', page: 0, pressed: null };
  const [shown, setShown] = useState(start);
  useStartAgain(() => setShown(start), [groups]);
  const { where: group, page: ringPage, pressed } = shown;
  const relative = groups[group].find((one) => one.word === pressed);
  const press = (one: string | null) => setShown({ ...shown, pressed: one });
  /** A press beside the circles, the card and the buttons puts the parts of the word back. */
  const onClick = (event: MouseEvent) => {
    if (!(event.target as Element).closest('button, .vb-family-card, .panel-word')) press(null);
  };
  if (family.relatives.length === 0) return <FamilyMessage text={NONE_KNOWN} />;
  return (
    <section class="vb-entry-section vb-family" lang={language} onClick={onClick}>
      <div class="vb-family-top">
        {top}
        {relative && (
          <FamilyCard
            key={relative.word}
            {...page}
            relative={relative}
            family={family}
            data={data}
            language={language}
            place={placeOf(relative.word)}
            group={page.groupOf(relative.word)}
            onOpenPage={() => page.onOpenEntry(relative.word, relative.g)}
            onClose={() => press(null)}
          />
        )}
      </div>
      <FamilyRing
        family={family}
        data={data}
        language={language}
        words={groups[group]}
        page={ringPage}
        onMore={() => setShown({ ...start, where: group, page: ringPage + 1 })}
        pressed={pressed}
        onPress={(one) => press(one === pressed ? null : one)}
      />
      <div class="vb-family-groups" lang="en">
        <div class="joined-row" role="group" aria-label="Which words">
          {names.map(([where, name]) => (
            <button key={where} type="button" aria-pressed={where === group} disabled={groups[where].length === 0} onClick={() => setShown({ ...start, where })}>
              {name}
            </button>
          ))}
        </div>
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
  groupOf: FromPage['groupOf'],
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

/** What the words of the family share, said where the word has no parts to show in a row: hacer, 食. */
function SharedNote({ family, data, language }: { family: Family; data: FamilyData; language: string }): JSX.Element {
  const isCharacter = family.kind === 'characters' || family.kind === 'syllables';
  const { sound, hanja, meaning } = syllableFacts(data, family.key);
  const written = family.kind === 'syllables' ? `${sound} ${hanja}` : family.key;
  return (
    <p class="vb-family-note">
      {isCharacter ? 'Words written with ' : isAffix(family.key) ? 'Words made with ' : 'Words built from '}
      <b class="book-lang" lang={language}>
        {written}
      </b>
      {isCharacter && meaning ? `, "${meaning}"` : ''}.
    </p>
  );
}

const NONE_KNOWN = 'No family is known for this word.';

/** Where there is no family to show, or not yet: said, so that the reader doesn't look for one (round finding). */
export function FamilyMessage({ text }: { text: string }): JSX.Element {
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
