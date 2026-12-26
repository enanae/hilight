/**
 * The Forms tab's tables for languages whose words keep one form (interview round on the Languages page, 18 Dec 2026):
 * the nouns a Chinese, Thai or Vietnamese counting word counts (本: 书 book, 杂志 magazine…), the Vietnamese family words
 * for "you" and "I", and, on a doubled word's page, the word it doubles and what the doubling adds. They open from the
 * word, as the conjugation tables do, and are never on screen while reading.
 *
 * Every word in them opens its own page, and one the reader has marked or that is in the open book wears its highlight
 * and answers a hold and a click as in the book (PanelWord); the rest are grey, as forms not seen yet are.
 */
import { readingDescriptionOf } from '../../../languages/reading/all';
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { useStartAgain } from '../../use-start-again';
import type { AddressGroup, AddressWord } from '../../../languages/shape';
import { familyWordsWith, spellingsOf } from '../../../vocab/address-words';
import { countedNouns, hasCountingWords, loadCountingWords, type CountedNoun, type CountingWords } from '../../../vocab/counting-words';
import { vocabulary } from '../../../vocab/vocabulary';
import { normalizeWord } from '../../../text/tokenizer';
import { doubledMeaning } from '../../../text/doubled-words';
import { doubledWord } from '../../../text/analysers/chinese-endings';
import { loadVietnameseWords, softerDoubleBase } from '../../../text/vietnamese-words';
import { UNKNOWN } from '../../../types';
import { formatCount } from '../../format';
import { PanelWord } from './PanelWord';

/** How many nouns a counting word shows before "Show all": a screen's worth at 320 px. */
const FIRST_NOUNS = 12;

/**
 * Counting words that count almost any noun in everyday speech (interview round: "个 is used for everything in speech"):
 * their list is only the nouns dictionaries name them for. Measured on new modern Chinese (web novel chapters, 18 Dec
 * 2026), most nouns counted with 个 that its list lacked were such everyday uses: 个手机, 个学生, 个店.
 */
const COUNTS_ANYTHING = new Set(['个', '個', 'อัน', 'cái']);

interface Shared {
  language: string;
  /** How often a word (its key) is in the open book: 0 when it isn't, or when no book is open. */
  inBook(word: string): number;
  onOpenWord(word: string): void;
}

/** The tables the Forms tab shows above a word's forms, or null where the word has none. */
export function WordTables(props: Shared & { word: string; definition: string | null }): JSX.Element | null {
  const lists = useCountingWords(props.language);
  const doubled = useDoubled(props.language, props.word, props.definition);
  const nouns = lists ? countedNouns(lists, props.word, props.language) : [];
  const address = familyWordsWith(props.word, props.language);
  if (nouns.length === 0 && address.length === 0 && !doubled) return null;
  const shared: Shared = { language: props.language, inBook: props.inBook, onOpenWord: props.onOpenWord };
  return (
    <>
      {doubled && <DoubledLine {...shared} word={props.word} base={doubled.base} meaning={doubled.meaning} />}
      {address.length > 0 && <AddressTable {...shared} groups={address} current={props.word} />}
      {nouns.length > 0 && <CountedNouns {...shared} counter={props.word} nouns={nouns} />}
    </>
  );
}

function useCountingWords(language: string): CountingWords | null {
  const [lists, setLists] = useState<{ language: string; lists: CountingWords | null } | null>(null);
  useEffect(() => {
    if (!hasCountingWords(language)) return;
    let live = true;
    void loadCountingWords(language).then((found) => live && setLists({ language, lists: found }));
    return () => void (live = false);
  }, [language]);
  return lists?.language === language ? lists.lists : null;
}

/** The word a doubled word doubles, and what the doubling adds: 看看 is 看; đo đỏ is đỏ. Null for any other word. */
function useDoubled(language: string, word: string, definition: string | null): { base: string; meaning: string } | null {
  const saidTwice = readingDescriptionOf(language)?.wordPage?.saidTwice;
  const [, setLoaded] = useState(0);
  useEffect(() => {
    if (saidTwice === 'softer') void loadVietnameseWords().then((fresh) => fresh && setLoaded((n) => n + 1));
  }, [saidTwice]);
  if (saidTwice === 'a little') {
    const ending = doubledWord(word, definition ?? undefined);
    if (!ending) return null;
    const [base, tag] = ending.split('/') as [string, string];
    return { base, meaning: doubledMeaning(tag) };
  }
  if (saidTwice === 'softer') {
    const base = softerDoubleBase(word);
    return base ? { base, meaning: doubledMeaning('TWD') } : null;
  }
  return null;
}

/** A word of a table: a button to its page, the word wearing its highlight where the reader has met or marked it. */
function TableWord({ word, language, inBook, onOpenWord, current = false }: Shared & { word: string; current?: boolean }): JSX.Element {
  const level = vocabulary.level(language, word);
  const met = inBook(normalizeWord(word, language)) > 0 || level !== UNKNOWN;
  return (
    <button type="button" class={'vt-form-met vt-table-word' + (current ? ' vt-table-word-current' : '')} aria-label={`Open ${word}`} aria-current={current || undefined} onClick={() => onOpenWord(word)}>
      {met ? (
        <PanelWord word={word} level={level} lang={language} onMeaning={() => onOpenWord(word)}>
          {word}
        </PanelWord>
      ) : (
        <span class="vt-form-unmet book-lang" lang={language}>
          {word}
        </span>
      )}
    </button>
  );
}

/** "看看 is 看 said twice: a little, give it a go." The base opens its page. */
function DoubledLine({ word, base, meaning, ...shared }: Shared & { word: string; base: string; meaning: string }): JSX.Element {
  return (
    <p class="vt-forms-unchanging vt-doubled">
      <span class="book-lang" lang={shared.language}>
        {word}
      </span>{' '}
      is <TableWord word={base} {...shared} /> {meaning}.
    </p>
  );
}

/**
 * The family words. The page's own word leads, as a pair: the word you say and the word that person says back
 * (anh ⇄ em), with who it is said to under it. Then all of them, older people at the top and the reader's place between
 * those older and those younger (design guideline 6, the body's sense of space), the page's own word marked.
 */
function AddressTable({ groups, current, ...shared }: Shared & { groups: readonly AddressGroup[]; current: string }): JSX.Element {
  const key = current.normalize('NFC').toLowerCase();
  const isCurrent = (row: AddressWord) => spellingsOf(row).includes(key);
  const own = groups.flatMap((group) => group.words).find(isCurrent);
  return (
    <section class="vt-tense vt-address" aria-label="Family words for you and I">
      <h4 class="vt-tense-head">
        <span>Family words for “you” and “I”</span>
      </h4>
      {own && (
        <div class="vt-address-lead">
          <AddressPair row={own} current={key} {...shared} />
          <p class="vt-address-who">{own.who}</p>
        </div>
      )}
      <p class="vt-address-line">
        Each person also says their own word for “I”: an older sister says <i lang="vi">chị</i> for “I” and <i lang="vi">em</i> for “you”.
      </p>
      <p class="vt-address-key" aria-hidden="true">
        You say <span class="vt-address-arrow">⇄</span> they say
      </p>
      <ul class="vt-address-list">
        {groups.map((group, g) => [
          !group.older && groups[g - 1]?.older ? (
            <li key="you" class="vt-address-you">
              <span>You</span>
            </li>
          ) : null,
          ...group.words.map((row) => (
            <li key={row.word} class={isCurrent(row) ? 'vt-address-row vt-address-current' : 'vt-address-row'}>
              <AddressPair row={row} current={key} {...shared} />
              <span class="vt-address-who">{row.who}</span>
            </li>
          )),
        ])}
      </ul>
    </section>
  );
}

/** "ông ⇄ cháu": the word or words you say, and the words said back. */
function AddressPair({ row, current, ...shared }: Shared & { row: AddressWord; current: string }): JSX.Element {
  const words = (list: readonly string[], marked: boolean) =>
    list.map((word, i) => (
      <span key={word}>
        {i > 0 && <span class="vt-address-or">/</span>}
        <TableWord word={word} current={marked && word === current} {...shared} />
      </span>
    ));
  return (
    <span class="vt-address-pair book-lang" lang={shared.language}>
      {words(spellingsOf(row), true)}
      <span class="vt-address-arrow" aria-label="answered with">
        ⇄
      </span>
      {words(row.answers, false)}
    </span>
  );
}

/** "Nouns counted with 本": those in the open book or marked first, then the most used; a dozen until "Show all". */
function CountedNouns({ counter, nouns, ...shared }: Shared & { counter: string; nouns: CountedNoun[] }): JSX.Element {
  const [all, setAll] = useState(false);
  useStartAgain(() => setAll(false), [counter]);
  const { language, inBook } = shared;
  const times = (noun: CountedNoun) => inBook(normalizeWord(noun.word, language));
  const marked = (noun: CountedNoun) => vocabulary.level(language, noun.word) !== UNKNOWN;
  // Stable: the file's order (most used first) within each part.
  const ordered = [...nouns.filter((n) => times(n) > 0).sort((a, b) => times(b) - times(a)), ...nouns.filter((n) => times(n) === 0 && marked(n)), ...nouns.filter((n) => times(n) === 0 && !marked(n))];
  const inThisBook = nouns.filter((n) => times(n) > 0).length;
  const shown = all ? ordered : ordered.slice(0, FIRST_NOUNS);
  return (
    <section class="vt-tense vt-counted" aria-label={`Nouns counted with ${counter}`}>
      <h4 class="vt-tense-head">
        <span>
          Nouns counted with{' '}
          <span class="book-lang" lang={language}>
            {counter}
          </span>
        </span>
        {inThisBook > 0 && (
          <span class="vt-tense-seen">
            <strong>{formatCount(inThisBook)}</strong> in this book
          </span>
        )}
      </h4>
      {COUNTS_ANYTHING.has(counter) && (
        <p class="vt-address-line">
          In everyday speech,{' '}
          <span class="book-lang" lang={language}>
            {counter}
          </span>{' '}
          can be used to count almost any noun.
        </p>
      )}
      <table class="vt-tense-table vt-counted-table">
        <tbody>
          {shown.map((noun) => (
            <tr key={noun.word}>
              <td class="book-lang" lang={language}>
                <TableWord word={noun.word} {...shared} />
              </td>
              <td class="vt-counted-gloss">{noun.gloss}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!all && ordered.length > FIRST_NOUNS && (
        <button type="button" class="btn btn-secondary vt-counted-all" onClick={() => setAll(true)}>
          Show all {formatCount(ordered.length)}
        </button>
      )}
    </section>
  );
}
