import { bottomBarKnown } from '../bottom-bar';
import type { JSX } from 'preact';
import { Fragment } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { language, levels, modal, openDataPage, sampleWords } from '../state';
import { lastInput, pointsWithMouse } from '../input-modality';
import { allAnalysers } from '../../text/analysers/index';
import { SHORTCUT_SECTIONS, SHORTCUTS } from '../shortcuts';
import { ContactButtons } from './ContactButtons';
import { hasDefaultName, LevelMark } from './LevelMark';
import { writtenWithoutSpaces } from '../../text/script';
import { Modal } from './Modal';
import { HomeScreenHelp } from './HomeScreenMove';
import { PracticeLevelsHelp } from './practice/PracticeLevelsHelp';
import { WhereDataGoes } from './settings/WhereDataGoes';
import { TipDemoDrawing } from './TipLine';
import { gestureScheme, tapGivesMeaning } from '../gesture-scheme';
import { startTipsAgain, tipsOn, turnTipsOff } from '../tips';
import type { TipDemo } from '../tips';
import { KNOWN, LEARNING, UNKNOWN } from '../../types';
import { Icon } from './Icon';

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

function pins(mouse: boolean, tapMarks: boolean): Pin[] {
  const config = levels.value;
  const unknown = <LevelMark level={UNKNOWN}>{config.find((l) => l.id === UNKNOWN)?.name ?? 'Unknown'}</LevelMark>;
  const learning = <LevelMark level={LEARNING}>{config.find((l) => l.id === LEARNING)?.name ?? 'Learning'}</LevelMark>;
  const known = config.at(-1)?.name ?? 'Known';
  const marks = (
    <>
      {' '}An underlined word is {unknown}; a highlighted word is {learning} or a level of your own. Every look is listed below.
    </>
  );
  const word: Pin = mouse
    ? { name: 'A marked word', demo: 'click', text: <>Click it to change its level, right-click it for its definition, drag across words for a phrase.{marks}</> }
    : tapMarks
      ? { name: 'A marked word', demo: 'tap', text: <>Tap it to mark it, and again for {known}. Long-press it for its definition, and slide along the line for a phrase.{marks}</> }
      : { name: 'A marked word', demo: 'tap', text: <>Tap it for its definition. Long-press it and slide up for your levels, or slide along the line for a phrase.{marks}</> };
  const press = mouse ? 'Click' : 'Tap';
  return [
    { name: 'Your books', demo: mouse ? 'click' : 'tap', text: `The book's name. ${press} it for your books; More books at its end goes to the start page.` },
    word,
    { name: 'The bottom bar', demo: mouse ? 'click' : 'tap', text: `The chapter you are in and how many pages are left in it (Settings can show another number here). If you turn it on in Settings, Page, it also shows how much of the book's text you know, counted by how often each word comes up, so a common word counts more than a rare one. ${press} it to open the menu.` },
    { name: 'The menu', demo: mouse ? 'click' : 'tap', text: `⋯ opens the menu: Vocabulary, Practice, Diary, Contents, Text, Settings and Help. Each of them has Close at its foot. The Diary keeps a page for each time you read; under All books, Over time shows how many words you read for each word you looked up, month by month.` },
  ];
}

/**
 * A small drawing of the reading screen in the reader's own colours, with numbered pins on the book's name, a marked
 * word, the footline and ⋯ (story D3, mockup H1). The chosen pin's part is said under the drawing, with the tips'
 * looping drawing of what to do there.
 */
function ScreenMap(): JSX.Element {
  const [chosen, setChosen] = useState(1);
  const all = pins(pointsWithMouse(), !tapGivesMeaning(gestureScheme.value));
  const pin = all[chosen]!;
  return (
    <figure class="help-map">
      <div class="help-map-frame">
        <div class="help-map-screen" aria-hidden="true">
          {/* The drawing's own book, whose Spanish it shows: not the reader's book, which may be in another language. */}
          <div class="help-map-head" lang="es">
            El reloj de la montaña ▾
          </div>
          <div class="help-map-page" lang="es">
            Marta vivía en una casa <span class="help-map-unknown">pequeña</span> junto al río. Cada mañana abría la <span class="help-map-learning">ventana</span> y
            miraba el <span class="help-map-unknown">agua</span>, que corría despacio entre las piedras.
            {/* A second paragraph of the same page, so that the drawing reads as a page and not a near-empty screen. */}
            <span class="help-map-para">
              Su hermano Tomás hablaba poco. Pasaba las tardes en el <span class="help-map-learning">taller</span>, donde arreglaba relojes antiguos para los
              vecinos del pueblo…
            </span>
          </div>
          {/* As the reader's bottom bar shows it (round C, RK2): the pages left in the chapter, then how much is known only when turned on (PG1). */}
          <div class="help-map-foot">
            <span class="help-map-left">
              <b>2 pages left</b>
            </span>
            {bottomBarKnown.value === 'show' && <i />}
            {bottomBarKnown.value === 'show' && <span>64% known</span>}
            <span>⋯</span>
          </div>
        </div>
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
 * they are reading: each level in order, an ignored word, a saved phrase, and a phrase met in another shape.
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
          <span class="help-look-ignored">{first}</span>
        </span>
        <span>
          <b>Ignored</b>: a name or a word in another language, dotted and not counted
        </span>
      </li>
      <li>
        <span class="help-look-sample" lang={lang} dir={dir}>
          <LevelMark level={LEARNING}>{phrase}</LevelMark>
        </span>
        <span>
          <b>A saved phrase</b>: one mark under all its words, in the phrase's level
        </span>
      </li>
      <li>
        <span class="help-look-sample" lang={lang} dir={dir}>
          <span class="level-mark help-look-partial" data-level={LEARNING}>
            {phrase}
          </span>
        </span>
        <span>
          <b>The phrase in another shape</b>: dots in its level's colour, lower down
        </span>
      </li>
    </ul>
  );
}

/** A fold-out (pattern B8): a paper button whose chevron turns, the part under it shown while open. */
function FoldOut({ label, children }: { label: string; children: JSX.Element }): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" class="btn btn-secondary help-fold" aria-expanded={open} onClick={() => setOpen(!open)}>
        {label}
        <Icon name="chevron-down" size={16} />
      </button>
      {open && <div class="help-fold-part">{children}</div>}
    </>
  );
}

function Shortcuts(): JSX.Element {
  return (
    <div class="help-keyboard">
      {SHORTCUT_SECTIONS.map((section) => (
        <div key={section} class="help-section">
          <h4>{section}</h4>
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
        </div>
      ))}
    </div>
  );
}

const WIKTIONARY = 'https://en.wiktionary.org/';
const CC_BY_SA = 'https://creativecommons.org/licenses/by-sa/4.0/';

function Credits(): JSX.Element {
  return (
    <ul class="help-credits">
      <li>
        Definitions: <a href={WIKTIONARY} target="_blank" rel="noopener noreferrer">Wiktionary</a>, written by its contributors, under{' '}
        <a href={CC_BY_SA} target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. HiLight shortens the entries to fit the popup; each popup links to the full entry.
      </li>
      {allAnalysers().map((info) => (
        <li key={info.credit}>
          {info.name} language pack: {info.credit}
        </li>
      ))}
      <li>Tables of word forms: see Settings, "Sources and licences"</li>
      <li>
        Word families (the tree in a word's entry, for Spanish, Korean and Norwegian): built from <a href={WIKTIONARY} target="_blank" rel="noopener noreferrer">Wiktionary</a>{' '}
        through the Wiktextract export (<a href="https://kaikki.org" target="_blank" rel="noopener noreferrer">kaikki.org</a>), under{' '}
        <a href={CC_BY_SA} target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. HiLight keeps single words and cuts definitions short. The Norwegian compounds also come
        from Bokmålsordboka (Språkrådet and the University of Bergen), from its <a href="https://ord.uib.no" target="_blank" rel="noopener noreferrer">open data</a>.
      </li>
      <li>
        Sounds: recordings from <a href="https://freesound.org/" target="_blank" rel="noopener noreferrer">Freesound</a> in the public domain (CC0), softened for HiLight:
        "Marker Circle" by TubbsMedia, "pencil_check_mark_2" by jakobhandersen, "Putting a pencil on paper to write" by ani_music, "Page Turn 01" by LilMati
      </li>
      <li>
        Book font: Literata by TypeTogether, under the <a href="https://openfontlicense.org/" target="_blank" rel="noopener noreferrer">SIL Open Font License</a>
      </li>
    </ul>
  );
}

/** How far down Help was when it opened Settings, for its next opening (back from Settings); otherwise its top. */
let scrollWhenLeft = 0;

/**
 * Help (story D3, mockup H1 with the colophon): a book page. A map of the reading screen answers "what is this?";
 * then the page ends as a colophon, short paragraphs that each end in a paper button: what HiLight keeps and sends,
 * writing to the maker, the tips and the keys, and the sources. Close is at the bottom (pattern A6).
 */
export function HelpModal() {
  const body = useRef<HTMLDivElement>(null);
  // Back from Settings: the page as it was left, so that "What HiLight sends" is under the finger again.
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = scrollWhenLeft;
    scrollWhenLeft = 0;
  }, []);
  function openDataPageHere(): void {
    scrollWhenLeft = body.current?.scrollTop ?? 0;
    openDataPage('help');
  }
  return (
    <Modal title="Help" class="help-content" place="help" bodyRef={body} onClose={() => (modal.value = null)}>
      <ScreenMap />
      <section class="help-colophon" aria-labelledby="help-colophon-title">
        <p class="help-ornament" aria-hidden="true">
          ❦
        </p>
        <h3 id="help-colophon-title">About this copy of HiLight</h3>
        <p>
          It runs in your browser and keeps your words and books on this device. Only the words you look up go to Wiktionary, and once a day
          HiLight counts that someone opened it, nothing more.
        </p>
        <WhereDataGoes />
        <div class="help-buttons">
          <button type="button" class="btn btn-secondary" onClick={openDataPageHere}>
            What HiLight sends
          </button>
        </div>
        <p>Something wrong, or missing?</p>
        <div class="help-buttons">
          <ContactButtons />
        </div>
        <p>New here, or forgot a gesture?</p>
        <div class="help-buttons">
          {tipsOn.value ? (
            <button type="button" class="btn btn-secondary" onClick={turnTipsOff}>
              Turn tips off
            </button>
          ) : (
            <button type="button" class="btn btn-secondary" onClick={showTipsAgain}>
              See the tips again
            </button>
          )}
          {(pointsWithMouse() || lastInput() === 'keyboard') && (
            <FoldOut label="Keys on a laptop">
              <Shortcuts />
            </FoldOut>
          )}
        </div>
        <p>How does practice choose where a word starts?</p>
        <div class="help-buttons">
          <FoldOut label="Practice and your levels">
            <PracticeLevelsHelp />
          </FoldOut>
        </div>
        <HomeScreenHelp />
        <p class="help-sources-line">Dictionary: Wiktionary (CC BY-SA). Word families: Wiktextract. Fonts: Literata (OFL).</p>
        <div class="help-buttons">
          <FoldOut label="Sources and licences">
            <Credits />
          </FoldOut>
        </div>
      </section>
    </Modal>
  );
}
