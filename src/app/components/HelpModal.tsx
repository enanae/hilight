import type { JSX } from 'preact';
import { Fragment } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { PlaceTabs, type PlaceTab } from './PlaceTabs';
import { CardSection, PageRow, SmallAction } from './settings/parts';
import { language, levels, modal, openDataPage, sampleWords } from '../state';
import { pointsWithMouse } from '../input-modality';
import { allAnalysers } from '../../text/analysers/index';
import { SHORTCUT_SECTIONS, SHORTCUTS } from '../shortcuts';
import { ContactButtons } from './ContactButtons';
import { StarButton } from './StarButton';
import { SiteLinks } from './SiteLinks';
import { Icon } from './Icon';
import { RELEASE_NOTES_URL } from '../feedback';
import { hasDefaultName, LevelMark } from './LevelMark';
import { writtenWithoutSpaces } from '../../languages/writing';
import { nextLevelOnPath } from '../level-order';
import { Modal } from './Modal';
import { ScreenPicture } from './page-picture';
import { HomeScreenHelp } from './HomeScreenMove';
import { PracticeLevelsHelp } from './practice/PracticeLevelsHelp';
import { WhereDataGoes } from './settings/WhereDataGoes';
import { TipDemoDrawing } from './TipLine';
import { gestureScheme, tapGivesMeaning } from '../gesture-scheme';
import { clickChangesLevel } from '../level-ring';
import { gestureTips, startTipsAgain, tipsOn, tipWay, turnTipsOff } from '../tips';
import type { TipDemo } from '../tips';
import { KNOWN, LEARNING, UNKNOWN } from '../../types';
import { PLACE_NAMES } from '../place-names';

/** Help's "See the tips again": each tip can come again, when the reader next does its gesture the long way (MA8). */
function showTipsAgain(): void {
  startTipsAgain();
  modal.value = null;
}


/** A part of the reading screen, pinned on the map: its name, what it is, and what fingers (or the mouse) do there. */
interface Pin {
  name: string;
  demo: TipDemo;
  text: JSX.Element | string;
}

/** `pressMarks`: whether a press on a word marks it (else it shows the definition), for the mouse or the finger in hand. */
function pins(mouse: boolean, pressMarks: boolean): Pin[] {
  const config = levels.value;
  const unknown = <LevelMark level={UNKNOWN}>{config.find((l) => l.id === UNKNOWN)?.name ?? 'Unknown'}</LevelMark>;
  const learning = <LevelMark level={LEARNING}>{config.find((l) => l.id === LEARNING)?.name ?? 'Learning'}</LevelMark>;
  const known = config.at(-1)?.name ?? 'Known';
  const marks = (
    <>
      {' '}An underlined word is {unknown}; a highlighted word is {learning} or a level of your own. Each way a word can look is shown below.
    </>
  );
  const word: Pin = mouse
    ? pressMarks
      ? { name: 'A marked word', demo: 'click', text: <>Click it to change its level, right-click it to see the definition, and drag across words to select a phrase.{marks}</> }
      : { name: 'A marked word', demo: 'click', text: <>Click it to see the definition, then choose a level under it. Right-click it to change the level, and drag across words to select a phrase.{marks}</> }
    : pressMarks
      ? { name: 'A marked word', demo: 'tap', text: <>Tap it to mark it, and tap it again to mark it {known}. Long-press it to see the definition, and slide along the line to select a phrase.{marks}</> }
      : { name: 'A marked word', demo: 'tap', text: <>Tap it to see the definition. Long-press it and slide up to choose a level, or slide along the line to select a phrase.{marks}</> };
  const press = mouse ? 'Click' : 'Tap';
  return [
    { name: 'Home and your books', demo: mouse ? 'click' : 'tap', text: `${press} the house to see the books you opened last and to open another one. Home is at the start of that list.` },
    word,
    { name: 'The bottom bar', demo: mouse ? 'click' : 'tap', text: `In the bottom bar, you see the name of the book, the chapter you are in, and how many pages are left in the chapter, or another number you choose in Settings. ${press} any of these to open Contents, where you can go to another chapter. Once you know 40% of the words in the book, you also see how much of it you know, beside ⋯. ${press} there to see how many of the words are at each of your levels. A word that is 10 times in the book is counted 10 times. You can hide this in Settings, under Reading, then Page and text.` },
    { name: 'The menu', demo: mouse ? 'click' : 'tap', text: `${press} ⋯ to open the menu: Vocabulary, Practice, Sort words, Text, Word panel, Contents, Reading log, Backups, Settings and Help. To close any of them, ${press.toLowerCase()} Close or Done at the bottom. To open the menu, you can also ${press.toLowerCase()} anywhere else in the bottom bar, except on the name of the book, the chapter and pages under it, and how much of the book you know. With Home, at the top, you go back to the first screen, and your place in this book is kept. In Reading log you can see each time you read. There you can also read an earlier page again, and see in which chapters of this book you looked up the most words.` },
  ];
}

/**
 * A small drawing of the reading screen in the reader's own colours, with numbered pins on the house, a marked
 * word, the footline and ⋯ (story D3, mockup H1). The chosen pin's part is said under the drawing, with the tips'
 * looping drawing of what to do there.
 */
function ScreenMap(): JSX.Element {
  const [chosen, setChosen] = useState(1);
  const all = pins(pointsWithMouse(), pointsWithMouse() ? clickChangesLevel.value : !tapGivesMeaning(gestureScheme.value));
  const pin = all[chosen]!;
  const firstMark = nextLevelOnPath(UNKNOWN);
  return (
    <figure class="help-map">
      <div class="help-map-frame">
        {/* The drawing's own book, whose Spanish it shows: not the reader's book, which may be in another language. */}
        <ScreenPicture title="El reloj de la montaña" lang="es">
          <p>
            Marta vivía en una casa <LevelMark level={UNKNOWN}>pequeña</LevelMark> junto al río. Cada mañana abría la{' '}
            <LevelMark level={firstMark}>ventana</LevelMark> y miraba el <LevelMark level={UNKNOWN}>agua</LevelMark>, que corría despacio entre las piedras.
          </p>
          {/* A second paragraph of the same page, so that the drawing reads as a page and not a near-empty screen. */}
          <p>
            Su hermano Tomás hablaba poco. Pasaba las tardes en el <LevelMark level={firstMark}>taller</LevelMark>, donde arreglaba relojes antiguos para los
            vecinos del pueblo…
          </p>
        </ScreenPicture>
        <div class="help-map-pins" role="group" aria-label="Parts of the reading screen">
          {all.map((p, i) => (
            <button key={p.name} type="button" class={`help-pin help-pin-${i + 1}`} aria-pressed={i === chosen} aria-label={`${i + 1}. ${p.name}`} onClick={() => setChosen(i)}>
              <span aria-hidden="true">{i + 1}</span>
            </button>
          ))}
        </div>
      </div>
      <figcaption class="help-map-note" aria-live="polite">
        <span class="slip-demo">
          <TipDemoDrawing demo={pin.demo} />
        </span>
        <div class="help-map-text">
          <p>
            <b>{`${chosen + 1}. ${pin.name}.`}</b> {pin.text}
          </p>
          {chosen === 1 && <WordLooks />}
        </div>
      </figcaption>
    </figure>
  );
}

/** What each level says about a word, where the app's own name is kept. */
const LOOK_SAYS: Partial<Record<number, string>> = {
  [UNKNOWN]: 'not marked yet, or marked as new to you',
  [LEARNING]: 'a word you are learning',
  [KNOWN]: 'a word you know',
};

/**
 * Every look a word can have on the page (R19 Q7), in the reader's own level colours and on words of the language
 * they are reading: each level in order, an ignored word and a saved phrase.
 */
function WordLooks(): JSX.Element {
  const config = levels.value;
  // The open book's language, else the one the reader is learning: never a sample in a language they do not read.
  const { words, lang, dir } = sampleWords(language.value);
  const [first, second] = words;
  const phrase = writtenWithoutSpaces(lang) ? `${first}${second}` : `${first} ${second}`;
  const sample = (i: number) => (i % 2 === 0 ? first : second);
  return (
    <ul class="help-looks" aria-label="How a word can look">
      {config.map((level, i) => {
        const says = hasDefaultName(config, level.id) ? LOOK_SAYS[level.id] : undefined;
        return (
          <li key={level.id}>
            <span class="help-look-sample" lang={lang} dir={dir}>
              <LevelMark level={level.id}>{sample(i)}</LevelMark>
            </span>
            <span>
              <b>{level.name}</b>
              {says && `: ${says}`}
            </span>
          </li>
        );
      })}
      <li>
        <span class="help-look-sample" lang={lang} dir={dir}>
          <span class="ignored-look">{first}</span>
        </span>
        <span>
          <b>Ignored</b>: a name or a word in another language. It has a dotted underline and is left out of how much of the book you know. To see all your ignored words, {pointsWithMouse() ? 'click' : 'tap'} the dotted Aa in Vocabulary.
        </span>
      </li>
      <li>
        <span class="help-look-sample" lang={lang} dir={dir}>
          <LevelMark level={LEARNING}>{phrase}</LevelMark>
        </span>
        <span>
          <b>A saved phrase</b>: the whole phrase is marked as one, in the colour and look of its level
        </span>
      </li>
    </ul>
  );
}

function Shortcuts(): JSX.Element {
  return (
    <>
      {SHORTCUT_SECTIONS.map((section) => (
        <CardSection key={section} title={section}>
          <dl class="help-keys">
            {SHORTCUTS.filter((s) => s.section === section).map((s) => (
              <Fragment key={`${s.mode}${s.label}`}>
                <dt>
                  <kbd>{s.label}</kbd>
                </dt>
                <dd>{s.help}</dd>
              </Fragment>
            ))}
          </dl>
        </CardSection>
      ))}
    </>
  );
}

const WIKTIONARY = 'https://en.wiktionary.org/';
const SIMPLE_WIKTIONARY = 'https://simple.wiktionary.org/';
const CC_BY_SA = 'https://creativecommons.org/licenses/by-sa/4.0/';

function Credits(): JSX.Element {
  return (
    <ul class="help-credits">
      <li>
        Definitions: <a href={WIKTIONARY} target="_blank" rel="noopener noreferrer">Wiktionary</a>, written by its contributors, under{' '}
        <a href={CC_BY_SA} target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. HiLight shortens the entries to fit the word panel, which links to each full entry.
      </li>
      <li>
        Simple definitions of English words: <a href={SIMPLE_WIKTIONARY} target="_blank" rel="noopener noreferrer">Simple English Wiktionary</a>, written by its
        contributors, through the Wiktextract export (<a href="https://kaikki.org" target="_blank" rel="noopener noreferrer">kaikki.org</a>), under{' '}
        <a href={CC_BY_SA} target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. HiLight shows up to three definitions for each word class, and shortens
        definitions such as “A letter is a written message” to “a written message”.
      </li>
      <li>
        Definitions of about 3,000 common Norwegian words Wiktionary has no entry for (such as "nødt" and "dit"): written for HiLight in English from the
        explanations in Bokmålsordboka (Språkrådet and the University of Bergen), from its <a href="https://ord.uib.no" target="_blank" rel="noopener noreferrer">open data</a>, under{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
      </li>
      <li>
        Definitions of about 25,000 Korean words Wiktionary has no entry for (such as "고스란히" and "능청스럽다"), and the Hanja of about 8,000 words for their
        families (such as "기초적" 基礎的): from the Korean Learners' Dictionary
        (한국어기초사전) of the National Institute of Korean Language, from its <a href="https://krdict.korean.go.kr" target="_blank" rel="noopener noreferrer">open data</a>, under{' '}
        <a href="https://creativecommons.org/licenses/by-sa/2.0/kr/" target="_blank" rel="noopener noreferrer">CC BY-SA 2.0 KR</a>
      </li>
      <li>
        Definitions of about 5,400 more Korean words that neither Wiktionary nor the Korean Learners' Dictionary has (such as "천운" and "부지하다"): from{' '}
        <a href="https://github.com/garfieldnate/kengdic" target="_blank" rel="noopener noreferrer">Kengdic</a>, the open Korean-English dictionary by Joe Speigle and its
        contributors, under the <a href="https://www.mozilla.org/MPL/2.0/" target="_blank" rel="noopener noreferrer">Mozilla Public License 2.0</a>
      </li>
      <li>
        Word histories (on a word's page in Vocabulary): the Etymology section of the word's page on{' '}
        <a href={WIKTIONARY} target="_blank" rel="noopener noreferrer">Wiktionary</a>, written by its contributors, under{' '}
        <a href={CC_BY_SA} target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. HiLight shows its first sentence or draws it; "Read more on Wiktionary" opens the
        whole word history.
      </li>
      {allAnalysers().map((info) => (
        <li key={info.credit}>
          {info.name} language pack: {info.credit}
        </li>
      ))}
      <li>
        Conjugation and declension tables (a word's Forms tab, and the words to choose from in Practice): built from{' '}
        <a href={WIKTIONARY} target="_blank" rel="noopener noreferrer">Wiktionary</a> through the Wiktextract export (
        <a href="https://kaikki.org" target="_blank" rel="noopener noreferrer">kaikki.org</a>), under{' '}
        <a href={CC_BY_SA} target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. HiLight keeps the forms of the usual grammar-book tables, without stress marks. The full credits and changes for each language are in Settings, under Data, in "Sources and licences".
      </li>
      <li>
        Vietnamese words of more than one syllable (so that "xe đạp" is one word): the Vietnamese headwords of{' '}
        <a href={WIKTIONARY} target="_blank" rel="noopener noreferrer">Wiktionary</a>, through the Wiktextract export (
        <a href="https://kaikki.org" target="_blank" rel="noopener noreferrer">kaikki.org</a>), under{' '}
        <a href={CC_BY_SA} target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>
      </li>
      <li>
        Thai word list (to join Thai words the browser splits in two): words_th.txt from{' '}
        <a href="https://github.com/PyThaiNLP/pythainlp" target="_blank" rel="noopener noreferrer">PyThaiNLP</a>, in the public domain (CC0 1.0). Foreign names and borrowed words come from the page titles of{' '}
        <a href="https://th.wikipedia.org" target="_blank" rel="noopener noreferrer">Thai Wikipedia</a>, under{' '}
        <a href={CC_BY_SA} target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>, and from the{' '}
        <a href="https://github.com/wannaphong/thai-english-transliteration-dictionary" target="_blank" rel="noopener noreferrer">Thai-English transliteration dictionary</a>{' '}
        by Wannaphong Phatthiyaphaibun, under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
      </li>
      <li>
        Chinese word counts (to split Chinese text into the words people use most): dict.txt.big from{' '}
        <a href="https://github.com/fxsjy/jieba" target="_blank" rel="noopener noreferrer">jieba</a>, under the MIT License
      </li>
      <li>
        Word families (the tree on a word's page, in the languages that have one): built from <a href={WIKTIONARY} target="_blank" rel="noopener noreferrer">Wiktionary</a>{' '}
        through the Wiktextract export (<a href="https://kaikki.org" target="_blank" rel="noopener noreferrer">kaikki.org</a>), under{' '}
        <a href={CC_BY_SA} target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. HiLight keeps single words and cuts definitions short. The Norwegian compounds also come
        from Bokmålsordboka (Språkrådet and the University of Bergen), from its <a href="https://ord.uib.no" target="_blank" rel="noopener noreferrer">open data</a>. The
        Japanese words are chosen by how often they are used, from the word list of{' '}
        <a href="https://github.com/rspeer/wordfreq" target="_blank" rel="noopener noreferrer">wordfreq</a> (Robyn Speer), under CC BY-SA 4.0.
      </li>
      <li>
        Sounds: recordings from <a href="https://freesound.org/" target="_blank" rel="noopener noreferrer">Freesound</a> in the public domain (CC0), softened for HiLight:
        "Marker Circle" by TubbsMedia, "pencil_check_mark_2" by jakobhandersen, "Putting a pencil on paper to write" by ani_music, "Page Turn 01" by LilMati
      </li>
      <li>
        Norwegian fixed expressions (such as "se seg for") and what a word takes ("lengte etter noe"): from Bokmålsordboka (Språkrådet and the University of Bergen), from
        its <a href="https://ord.uib.no" target="_blank" rel="noopener noreferrer">open data</a>, under{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
      </li>
      <li>
        Offline translation: the Bergamot translation engine and the Firefox Translations models, both by Mozilla, under the{' '}
        <a href="https://www.mozilla.org/MPL/2.0/" target="_blank" rel="noopener noreferrer">Mozilla Public License 2.0</a>
      </li>
      <li>
        Fonts: Literata by TypeTogether, and Eczar, Noto Sans Thai Looped, Noto Serif KR, SC and TC, Scheherazade New and Zen Old Mincho for books in other scripts, all
        under the <a href="https://openfontlicense.org/" target="_blank" rel="noopener noreferrer">SIL Open Font License</a>
      </li>
      <li>
        Code: HiLight is built with Preact, DOMPurify, fflate, idb, Kiwi, Lindera, Sudachi, pdf.js and foliate-js, each under its own open licence. The licence of everything HiLight is built
        from:{' '}
        <a href={`${import.meta.env.BASE_URL}licences/README.txt`} target="_blank" rel="noopener noreferrer">
          the full list of licences
        </a>
      </li>
    </ul>
  );
}

type HelpTab = 'reading' | 'words' | 'keys';
type HelpPage = HelpTab | 'looks' | 'map' | 'practice' | 'sources';

const TABS: readonly PlaceTab<HelpTab>[] = [
  { id: 'reading', label: 'Reading', icon: 'tab-reading' },
  { id: 'words', label: 'Your words', icon: 'vocabulary' },
  { id: 'keys', label: 'Keyboard', icon: 'tab-keys' },
];

/** The title of each inner page, and the tab it is one step in from. */
const INNER: Record<Exclude<HelpPage, HelpTab>, { title: string; tab: HelpTab }> = {
  looks: { title: 'What the marks mean', tab: 'reading' },
  map: { title: 'The reading screen', tab: 'reading' },
  practice: { title: 'Practice and your levels', tab: 'words' },
  sources: { title: 'Sources and licences', tab: 'words' },
};

function isTab(page: HelpPage): page is HelpTab {
  return page === 'reading' || page === 'words' || page === 'keys';
}

/** Where Help was when it opened Settings, for its next opening (back from Settings); otherwise Reading at its top. */
let leftAt: { page: HelpPage; scroll: number } | null = null;

/**
 * Help (shared parts SP2, SP3, drawing 17): the same title row, grouped rows and tabs as Settings. Reading: a key of
 * how words are marked, the reading screen and every gesture tip. Your words: where they are kept and sent, practice,
 * writing to the maker and the sources. Keys: the keyboard. A row with › goes one step in, "‹ Help | Close".
 */
export function HelpModal() {
  const [page, setPage] = useState<HelpPage>(() => leftAt?.page ?? 'reading');
  const body = useRef<HTMLDivElement>(null);
  // Back from Settings: the page as it was left, so that "Privacy" is under the finger again.
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = leftAt?.scroll ?? 0;
    leftAt = null;
  }, []);
  // Each page opens at its top, so the tab just pressed stays under the finger.
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) first.current = false;
    else body.current?.scrollTo?.({ top: 0 });
  }, [page]);
  function openDataPageHere(): void {
    leftAt = { page, scroll: body.current?.scrollTop ?? 0 };
    openDataPage('help');
  }
  const inner = isTab(page) ? null : INNER[page];
  return (
    <Modal
      title={inner?.title ?? PLACE_NAMES.help}
      class="help-content"
      place="help"
      bodyRef={body}
      back={inner ? { label: PLACE_NAMES.help, onBack: () => setPage(inner.tab) } : null}
      onClose={() => (modal.value = null)}
      footer={inner ? null : <PlaceTabs<HelpTab> tabs={TABS} chosen={page as HelpTab} onPick={(tab) => setPage(tab)} label="Help pages" />}
    >
      <div key={page} class="book-page" data-page={page}>
        {page === 'reading' && <ReadingHelp onGo={setPage} />}
        {page === 'words' && <WordsHelp onGo={setPage} onSends={openDataPageHere} />}
        {page === 'keys' && (
          <div class="book-page-body settings-rows">
            <Shortcuts />
          </div>
        )}
        {page === 'looks' && (
          <div class="book-page-body help-inner">
            <WordLooks />
          </div>
        )}
        {page === 'map' && (
          <div class="book-page-body help-inner">
            <ScreenMap />
          </div>
        )}
        {page === 'practice' && (
          <div class="book-page-body help-inner">
            <PracticeLevelsHelp />
          </div>
        )}
        {page === 'sources' && (
          <div class="book-page-body help-inner">
            <Credits />
          </div>
        )}
      </div>
    </Modal>
  );
}

/** A key of how words are marked: a sample word in the first level, Learning, the last level, and ignored. */
function MarkKey(): JSX.Element {
  const config = levels.value;
  const { words, lang, dir } = sampleWords(language.value);
  const name = (id: number, fallback: string) => config.find((l) => l.id === id)?.name ?? fallback;
  const last = config.at(-1);
  const keys: { word: string; name: string; look: JSX.Element }[] = [
    { word: words[0], name: name(UNKNOWN, 'Unknown'), look: <LevelMark level={UNKNOWN}>{words[0]}</LevelMark> },
    { word: words[1], name: name(LEARNING, 'Learning'), look: <LevelMark level={LEARNING}>{words[1]}</LevelMark> },
    { word: words[0], name: last?.name ?? 'Known', look: <LevelMark level={last?.id ?? KNOWN}>{words[0]}</LevelMark> },
    { word: words[1], name: 'Ignored', look: <span class="ignored-look">{words[1]}</span> },
  ];
  return (
    <ul class="help-key" aria-label="How words are marked">
      {keys.map((key) => (
        <li key={key.name}>
          <span class="help-key-word" lang={lang} dir={dir}>
            {key.look}
          </span>
          <span class="help-key-name">{key.name}</span>
        </li>
      ))}
    </ul>
  );
}

function ReadingHelp({ onGo }: { onGo(page: HelpPage): void }): JSX.Element {
  return (
    <div class="book-page-body settings-rows">
      <CardSection title="Reading">
        <MarkKey />
      </CardSection>
      <div class="card-section-card help-rows">
        <PageRow label="What the marks mean" value={null} onClick={() => onGo('looks')} />
        <PageRow label="The reading screen" value={null} onClick={() => onGo('map')} />
      </div>
      <CardSection title="Tips">
        {gestureTips(tipWay.value).map((tip) => (
          <div key={tip.text} class="settings-row help-tip">
            <span class="slip-demo" aria-hidden="true">
              <TipDemoDrawing demo={tip.demo} />
            </span>
            <span class="help-tip-text">{tip.text}</span>
          </div>
        ))}
        {/* An action, so a small soft button like Settings' actions, not a plain row (design check E4, 17 Dec 2026). */}
        <div class="settings-row-block">
          <div class="settings-row-actions">
            {tipsOn.value ? <SmallAction onClick={turnTipsOff}>Turn tips off</SmallAction> : <SmallAction onClick={showTipsAgain}>See the tips again</SmallAction>}
          </div>
        </div>
      </CardSection>
      <HomeScreenHelp />
    </div>
  );
}

function WordsHelp({ onGo, onSends }: { onGo(page: HelpPage): void; onSends(): void }): JSX.Element {
  return (
    <div class="book-page-body settings-rows">
      {/* The drawing lies on the desk with its own cards; the sentence and the row under it are on one card. */}
      <section class="card-section help-data" aria-labelledby="help-data-title">
        <h3 id="help-data-title" class="card-section-title">
          Where your data goes
        </h3>
        <WhereDataGoes />
        <div class="card-section-card">
          <p class="help-card-text">HiLight sends words from your book to Wiktionary to look up definitions. Once a day, HiLight also tells GoatCounter that it was opened, to count how many people use it. You can turn this off in Settings, under Data.</p>
          <PageRow label="Privacy" value={null} onClick={onSends} />
        </div>
      </section>
      <CardSection title={PLACE_NAMES.practice}>
        <PageRow label="Practice and your levels" value={null} onClick={() => onGo('practice')} />
      </CardSection>
      <CardSection title="Is something wrong or missing?">
        <div class="help-card-text help-buttons">
          <ContactButtons />
          {/* Where the buttons go, and what writing there needs (promise E-001). */}
          <p class="help-card-note">Both open GitHub. To write there, you need a free GitHub account.</p>
        </div>
      </CardSection>
      <CardSection title="Do you like HiLight?">
        <div class="help-card-text help-buttons">
          <StarButton />
        </div>
      </CardSection>
      <CardSection title="On the website">
        <div class="help-card-text help-buttons">
          <SiteLinks />
        </div>
      </CardSection>
      <CardSection title="Sources">
        <PageRow label="Sources and licences" value={null} onClick={() => onGo('sources')} />
      </CardSection>
      <CardSection title={__DEV_COMMIT__ ? `Version ${__APP_VERSION__}, dev ${__DEV_COMMIT__}` : `Version ${__APP_VERSION__}`}>
        <div class="help-card-text help-buttons">
          <a class="btn btn-secondary" href={RELEASE_NOTES_URL} target="_blank" rel="noopener">
            Release notes
            <Icon name="out" class="btn-arrow" />
          </a>
        </div>
      </CardSection>
    </div>
  );
}
