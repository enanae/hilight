/**
 * When something looks wrong (story S7): the language settings as one
 * sentence of ink pills, the word corrections the reader made from a
 * definition, and, for a book whose language has it, the search for names.
 */
import { hasTwoSetsOfCharacters } from '../../../languages/writing';
import { PlacedMessage } from '../PlacedMessage';
import { percentText } from '../../../percent';
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import type { Book } from '../../../types';
import { reader } from '../../book-reader';
import { changeLanguage } from '../../book-language';
import { correctionList, correctionsOf, joinNames, removeCorrections, unjoinName, type Correction } from '../../corrections';
import { formatCount } from '../../format';
import { pressWord } from '../../input-modality';
import { canSuggestNames, suggestsNames } from '../../names';
import { largeJapanesePackFits, setAnalyserEnabled } from '../../analysers';
import { acceptName, markNamesConfirmed, nameSearchOf, rejectName, startNameSearch, type NameSearchState } from '../../name-search';
import { writeStored } from '../../../storage';
import { CHINESE_VARIANT_KEY, LANGUAGES, analyserStates, languageName, chineseReadingStyle, showsHanja, chineseVariant, defaultBookLanguage, japaneseWordData, language, learningLanguage } from '../../state';
import { languagePackMemoryMb, languagePackSizeMb } from '../../../text/analysers/index';
import { LiveRegion } from '../LiveRegion';
import { DictionaryLinkField, DictionaryPill, FetchAheadPill } from './DictionaryChoices';
import { InkPill } from '../InkPill';
import { BookSection } from './parts';
import { BookWordsQuestion } from './BookWordsQuestion';

const LANGUAGE_OPTIONS = LANGUAGES.map(({ code, name }) => ({ value: code, label: name }));
const CHINESE_OPTIONS = [
  { value: 'tw', label: 'Traditional characters (Taiwan)' },
  { value: 'cn', label: 'Simplified characters (mainland China)' },
] as const;
/** The two Korean and the two Japanese language packs (see text/analysers/index.ts), with their sizes so the reader can weigh them. */
const JAPANESE_OPTIONS = [
  { value: 'sudachi', label: `more accurate (${Math.round(languagePackSizeMb('ja', 'sudachi'))} MB)` },
  { value: 'ipadic', label: `smaller (${Math.round(languagePackSizeMb('ja', 'ipadic'))} MB)` },
] as const;
/** How much more memory the more accurate pack needs, rounded to 50 MB, so the reader knows what it costs on a phone. */
function extraMemoryNote(extraMb: number): string {
  return `The more accurate pack uses about ${Math.round(extraMb / 50) * 50} MB more memory while you read, which may slow down an older phone.`;
}
const JAPANESE_MEMORY_NOTE = extraMemoryNote(languagePackMemoryMb('ja', 'sudachi') - languagePackMemoryMb('ja', 'ipadic'));
/** On an iPhone or iPad, where the more accurate pack needs more memory than Safari gives a page (analysers.ts). */
const LARGE_JAPANESE_LEFT_OUT = "The more accurate Japanese language pack can't be used on iPhone or iPad yet, because it needs more memory than Safari allows a page.";
const HANJA_OPTIONS = [
  { value: 'yes', label: 'show' },
  { value: 'no', label: "don't show" },
] as const;
const READING_OPTIONS = [
  { value: 'pinyin', label: 'pinyin' },
  { value: 'zhuyin', label: 'Zhuyin' },
  { value: 'both', label: 'Zhuyin and pinyin' },
] as const;

export function FixPage(): JSX.Element {
  const book = reader.book.value;
  const lang = language.value;
  const namesHere = book !== null && suggestsNames(lang);
  return (
    <div class="book-page-body">
      <BookSection title="Language">
        <LanguageSentence hasBook={book !== null} />
        {book !== null && <BookWordsQuestion />}
        <DictionaryLinkField />
      </BookSection>
      {namesHere && (
        <BookSection title="Names in this book">
          <Names key={lang} book={book} lang={lang} />
        </BookSection>
      )}
      <BookSection title="Word corrections">
        <Corrections lang={lang} shownAsNames={namesHere ? namesFound(book, lang) : NO_NAMES} />
      </BookSection>
    </div>
  );
}

const NO_NAMES: ReadonlySet<string> = new Set();

/** The names the book's search found: shown once, as chips under Names in this book, not again as corrections. */
function namesFound(book: Book, lang: string): ReadonlySet<string> {
  const search = nameSearchOf(book, lang);
  return search.kind === 'done' ? new Set(search.names.map((name) => name.text)) : NO_NAMES;
}

function LanguageSentence({ hasBook }: { hasBook: boolean }): JSX.Element {
  const fallback = defaultBookLanguage.value ?? learningLanguage.value;
  const chooseFallback = (code: string): void => {
    defaultBookLanguage.value = code;
    // With no book open, the language in use is the one books will be read as.
    if (!hasBook) void changeLanguage(code);
  };
  return (
    <div class="ink-sentence">
      <p class="ink-sentence-text">
        {hasBook && (
          <>
            This book is in{' '}
            <InkPill name="Book language" question="What language is this book in?" options={LANGUAGE_OPTIONS} value={language.value} onChange={(code) => changeLanguage(code)} then="." />{' '}
          </>
        )}
        Books whose file does not name a language are read as{' '}
        <InkPill name="Default book language" question="Books whose file does not name a language are read as" options={LANGUAGE_OPTIONS} value={fallback} onChange={chooseFallback} then="." />{' '}
        Look words up in <DictionaryPill then="." /> Download definitions for your page ahead of time: <FetchAheadPill then="." />
        {hasTwoSetsOfCharacters(language.value) && (
          <>
            {' '}Write Chinese words in{' '}
            <InkPill
              name="Chinese as written in"
              question="Which characters should Chinese words use?"
              options={CHINESE_OPTIONS}
              value={chineseVariant.value}
              onChange={(v) => {
                chineseVariant.value = v;
                // A choice, also of the script already shown: the next Chinese book no longer sets it.
                writeStored(CHINESE_VARIANT_KEY, v);
              }}
              then=","
            />{' '}
            and show how they sound in{' '}
            <InkPill
              name="Chinese readings in"
              question="How should Chinese readings be written?"
              options={READING_OPTIONS}
              value={chineseReadingStyle.value}
              onChange={(v) => (chineseReadingStyle.value = v)}
              then="."
            />
          </>
        )}
        {language.value === 'ko' && (
          <>
            {' '}In the word panel,{' '}
            <InkPill
              name="Hanja behind Korean words"
              question="Should the word panel show the hanja behind Korean words?"
              options={HANJA_OPTIONS}
              value={showsHanja.value === true ? 'yes' : 'no'}
              onChange={(v) => (showsHanja.value = v === 'yes')}
            />{' '}
            the hanja behind Korean words.
          </>
        )}
        {language.value === 'ja' && !largeJapanesePackFits() && <> Japanese words are split with the smaller language pack.</>}
        {language.value === 'ja' && largeJapanesePackFits() && (
          <>
            {' '}Split Japanese words with the{' '}
            <InkPill
              name="Japanese language pack"
              question="Which Japanese language pack should split words?"
              options={JAPANESE_OPTIONS}
              value={japaneseWordData.value}
              onChange={(v) => (japaneseWordData.value = v)}
            />{' '}
            language pack.
          </>
        )}
      </p>
      {/* A pack that could not be loaded is not left looking as if it were in use (R18). */}
      {(language.value === 'ko' || language.value === 'ja') && analyserStates.value[language.value]?.kind === 'failed' && (
        <>
          <p class="ink-note">This language pack could not be loaded, so HiLight finds words in a simpler way for now.</p>
          <button type="button" class="btn-secondary names-find" onClick={() => setAnalyserEnabled(language.value, true)}>
            Try again
          </button>
        </>
      )}
      {language.value === 'ja' && <p class="ink-note">{largeJapanesePackFits() ? JAPANESE_MEMORY_NOTE : LARGE_JAPANESE_LEFT_OUT}</p>}
      {hasTwoSetsOfCharacters(language.value) && <PlacedMessage place="setting" itemKey="zh-variant" class="setting-message" />}
    </div>
  );
}

/** One correction as words: the word in the book face, what was done to it in the interface's face. */
function correctionParts(correction: Correction): [string, string, string] {
  switch (correction.kind) {
    case 'form':
      // Only here (story FX4): the place is said after the form.
      return [correction.printed, 'is a form of', correction.at ? `${correction.form}, in “${[correction.at[0], correction.printed, correction.at[1]].filter(Boolean).join(' ')}”` : correction.form];
    case 'join':
      return [correction.text, 'is one word', ''];
    case 'split':
      return [correction.text, 'is split into', correction.parts.join(' + ')];
    case 'name':
      return [correction.text, 'is ignored', ''];
  }
}

/** The language's corrections, a name and its join as one row (taken back together); names found by the search are left to their own section. */
function Corrections({ lang, shownAsNames }: { lang: string; shownAsNames: ReadonlySet<string> }): JSX.Element {
  const list = correctionList(lang).filter((c) => !((c.kind === 'name' || c.kind === 'join') && shownAsNames.has(c.text)));
  const joinsOfNames = new Set(list.flatMap((c) => (c.kind === 'name' ? [c.text] : [])));
  const rows = list.flatMap((c): Correction[][] => {
    if (c.kind === 'join' && joinsOfNames.has(c.text)) return [];
    if (c.kind === 'name') return [[c, ...list.filter((j) => j.kind === 'join' && j.text === c.text)]];
    return [[c]];
  });
  return (
    <>
      {/* Empty, one line says both what is missing and where it comes from; two grey lines read as clutter (design check A2). */}
      {rows.length === 0 ? (
        <p class="try-hint">No corrections in this language yet. To correct a word, press the definition beside it in the word panel.</p>
      ) : (
        <p class="try-hint">To add one, press the definition of a word in the word panel.</p>
      )}
      {rows.length > 0 && (
        <ul class="correction-rows">
          {rows.map((group) => {
            const [word, how, target] = correctionParts(group[0]!);
            return (
              <li key={`${group[0]!.kind}:${word}:${target}`} class="correction-row">
                <span class="correction-words">
                  <span class="book-word" lang={lang}>
                    {word}
                  </span>{' '}
                  <span class="correction-how">{how}</span>{' '}
                  {target && (
                    <span class="book-word" lang={lang}>
                      {target}
                    </span>
                  )}
                </span>
                <button type="button" class="btn btn-secondary btn-small settings-action" aria-label={`Undo: ${word} ${how} ${target}`.trim()} onClick={() => removeCorrections(lang, group)}>
                  Undo
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <PlacedMessage place="corrections" itemKey={lang} class="correction-message" />
    </>
  );
}

/**
 * Before a search: what finding names does, and Find names. After it: how many
 * names were found and how many places stopped counting as unknown, and every
 * name in the dotted name mark. All of them are made names at once; tapping
 * one that isn't crosses it out, and tapping it again gives it back.
 */
function Names({ book, lang }: { book: Book; lang: string }): JSX.Element {
  const search = nameSearchOf(book, lang);
  useEffect(() => {
    if (search.kind !== 'done' || search.confirmed) return;
    joinNames(lang, search.names.filter((name) => !search.rejected.has(name.text)).map((name) => name.text));
    markNamesConfirmed(book, lang);
  }, [search]);
  const { body, said } = namesView(book, lang, search);
  // One region for the whole search, there from its start, so that its start and its end are both heard.
  return (
    <>
      <LiveRegion text={said} />
      {body}
    </>
  );
}

function namesView(book: Book, lang: string, search: NameSearchState): { body: JSX.Element; said: string | null } {
  if (search.kind === 'running') {
    return { body: <p class="try-hint">{`Looking through the book for names… ${percentText(search.progress)}`}</p>, said: 'Looking through the book for names' };
  }
  if (search.kind === 'idle') {
    const ready = canSuggestNames(lang);
    return {
      body: (
        <>
          <p class="ink-note">
            {ready
              ? 'Until HiLight finds the names in this book, they are underlined and counted as unknown words. After that, they are not.'
              : `Finding names needs the ${languageName(lang)} language pack.`}
          </p>
          {ready ? (
            <button type="button" class="btn-secondary names-find" onClick={() => startNameSearch(book, lang)}>
              Find names
            </button>
          ) : (
            <button type="button" class="btn-secondary names-find" disabled={analyserStates.value[lang]?.kind === 'loading'} onClick={() => setAnalyserEnabled(lang, true)}>
              {analyserStates.value[lang]?.kind === 'loading' ? 'Downloading the language pack…' : 'Download the language pack'}
            </button>
          )}
        </>
      ),
      said: null,
    };
  }
  if (search.names.length === 0) return { body: <p class="try-hint">HiLight found no likely names in this book.</p>, said: 'HiLight found no likely names in this book.' };
  const named = new Set(correctionsOf(lang).names);
  const kept = search.names.filter((name) => named.has(name.text) && !search.rejected.has(name.text));
  const places = kept.reduce((sum, name) => sum + name.count, 0);
  const said = `${formatCount(kept.length)} ${kept.length === 1 ? 'name' : 'names'} found`;
  return {
    body: (
      <>
        <p class="names-found">{said}</p>
        <p class="ink-note">{`${formatCount(places)} ${places === 1 ? 'place in the book is' : 'places in the book are'} no longer counted as unknown words. ${pressWord()} any of these that is not a name.`}</p>
        <div class="name-chips">
          {search.names.map((name) => (
            <NameChip key={name.text} book={book} lang={lang} text={name.text} on={!search.rejected.has(name.text)} />
          ))}
        </div>
      </>
    ),
    said,
  };
}

/** A name found: tapping it says it isn't one (crossed out, and no longer one word); tapping again gives it back. */
function NameChip({ book, lang, text, on }: { book: Book; lang: string; text: string; on: boolean }): JSX.Element {
  function toggle(): void {
    if (on) {
      rejectName(book, lang, text);
      unjoinName(lang, text);
    } else {
      acceptName(book, lang, text);
      joinNames(lang, [text]);
    }
  }
  return (
    <button type="button" class={'name-chip' + (on ? '' : ' name-chip-off')} lang={lang} aria-pressed={on} aria-label={`${text}: ${on ? 'a name' : 'not a name'}`} onClick={toggle}>
      {text}
    </button>
  );
}
