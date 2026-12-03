import { Fragment } from 'preact';
import { sectionNoun } from '../../reader/reader';
import { reader } from '../actions';
import { LANGUAGES } from '../state';
import { analyserFor } from '../../text/analysers/index';
import { SHORTCUT_SECTIONS, SHORTCUTS } from '../shortcuts';
import { levels, modal } from '../state';
import { FEEDBACK_URL } from '../feedback';
import { levelWord, listOf } from './LevelMark';
import { Modal } from './Modal';
import { HomeScreenHelp } from './HomeScreenMove';
import { PracticeLevelsHelp } from './practice/PracticeLevelsHelp';
import { gestureScheme } from '../gesture-scheme';
import { startTipsAgain } from '../tips';

/** What a finger does on the page, by the touch gestures chosen in Settings ("Tap for definition", "Tap to change level"). */
const FINGER_GESTURES: Record<'hold-menu' | 'ring', (levelWords: string[]) => [string, string][]> = {
  'hold-menu': () => [
    ['Tap a word', 'Open its definition, then step on through the page with the arrows'],
    ['Hold a word and slide up', 'Your levels appear above the word. Slide up to one and let go to mark it, or let go without sliding to see the definition.'],
    ['Hold a word and slide along the line', 'Select a phrase (up to 12 words, within one paragraph) to translate or save it'],
  ],
  ring: (levelWords) => [
    ['Tap a word', `Change its level: ${levelWords.join(' → ')}`],
    ['Hold a word', 'See its definition, then step on through the page with the arrows'],
    ['Hold a word and slide', 'Your levels appear above the word. Slide to one and let go to mark it.'],
    ['Slide along the line from a word', 'Select a phrase (up to 12 words, within one paragraph) to translate or save it'],
  ],
};

/** Help's "Show the tips again": the tips start over, on the page once Help is closed. */
function showTipsAgain(): void {
  startTipsAgain();
  modal.value = null;
}

/**
 * How to use the app: touch and toolbar instructions, the word-by-word mode, then the
 * keyboard shortcuts (generated from SHORTCUTS), which a touch screen without
 * a pointer that hovers does not show (style.css).
 */
export function HelpModal() {
  const noun = sectionNoun(reader.book.value);
  // The reader's levels by name: "unknown → learning → known" with the default ones.
  const config = levels.value;
  const words = config.map((level) => levelWord(config, level.id));
  const notKnown = words.slice(0, -1);
  const known = words.at(-1)!;
  return (
    <Modal title="Help" class="help-content" onClose={() => (modal.value = null)}>
      <div class="help-touch">
        <p class="help-tips-again">
          <button type="button" class="btn btn-secondary" onClick={showTipsAgain}>
            Show the tips again
          </button>
          <span>One at a time, while you read</span>
        </p>
        <h3>On a touch screen</h3>
        <dl class="help-keys">
          {FINGER_GESTURES[gestureScheme.value === 'ring' ? 'ring' : 'hold-menu'](words).map(([gesture, effect]) => (
            <Fragment key={gesture}>
              <dt>{gesture}</dt>
              <dd>{effect}</dd>
            </Fragment>
          ))}
          <dt>Drag a dot at either end</dt>
          <dd>When a word or phrase is open, a dot appears at each end. Drag one to include more words or fewer. Back to one word shows its definition.</dd>
        </dl>
        <h3>With a mouse</h3>
        <dl class="help-keys">
          <dt>Click a word</dt>
          <dd>{`Change its level: ${words.join(' → ')}`}</dd>
          <dt>Right-click a word</dt>
          <dd>See its definition</dd>
          <dt>Drag across words</dt>
          <dd>Select a phrase (up to 12 words, within one paragraph) to translate or save it. Shift-click a word to extend the phrase to it.</dd>
        </dl>
        <h3>In a definition</h3>
        <dl class="help-keys">
          <dt>Fix this word</dt>
          <dd>
            Under the ⋯ button: join two words, split a word, change the form it is looked up under, or mark it as a name. For Chinese books,
            Settings can look through the book for names.
          </dd>
          <dt>This is a name</dt>
          <dd>Marks a word as a name of a person or place, so it is never underlined, counted as unknown or saved.</dd>
        </dl>
        <h3>The footline and the desk</h3>
        <p>The line at the bottom shows the {noun} you are in, how far through the book you are, and a bar of the book’s words in their levels. Tap it, or ⋯ at its end, to open the desk. The book’s name at the top opens your other books.</p>
        <dl class="help-keys">
          <dt>Vocabulary</dt>
          <dd>Your saved words and phrases, and practice. Back up to a file, or import a backup.</dd>
          <dt>Practice</dt>
          <dd>Practise your words, or the words of the pages ahead, a few minutes at a time. At the end of a {noun}, the page offers a warm-up for the next one.</dd>
          <dt>Other books</dt>
          <dd>All your books on the start page, where you can open an epub. This book keeps its place.</dd>
          <dt>Contents</dt>
          <dd>Jump to another {noun} in the book</dd>
          <dt>Text</dt>
          <dd>Change the text size, colour scheme and line spacing</dd>
          <dt>Settings</dt>
          <dd>Appearance, gestures, levels, book language, word data, word corrections and dictionary. On the start screen, top right.</dd>
        </dl>
        <p class="help-note">Once loaded, HiLight works offline. You only need an internet connection to look up a word for the first time.</p>
      </div>
      <div class="help-touch help-word-mode">
        <h3>Stepping with the arrows</h3>
        <p>
          {`Any open definition has the arrows: they step to the next or previous word, and the definition stays open. Tab starts at the first ${listOf(notKnown, 'or')} word on screen. Words marked ${known} are skipped unless “Stop at known words too” is on. Close the definition, press Esc, or tap outside a word to stop.`}
        </p>
        <dl class="help-keys">
          <dt>In the definition</dt>
          <dd>
            {`${config.map((level) => level.name).join(', ')}: set the word’s level. Previous and Next: move between words (or swipe sideways on the handle at the top). ×: close. Tap another word on the page to go straight to it.`}
          </dd>
        </dl>
      </div>
      <PracticeLevelsHelp />
      <HomeScreenHelp />
      <div class="help-touch help-privacy">
        <h3>Privacy and feedback</h3>
        <p>
          Your books and words stay on this device. Words you look up go to Wiktionary.{' '}
          <button type="button" class="btn btn-secondary help-inline-btn" onClick={() => (modal.value = 'privacy')}>
            Privacy & data
          </button>
        </p>
        <p>
          Something not working, or an idea?{' '}
          <a class="btn btn-secondary help-inline-btn" href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
            Send feedback on GitHub
          </a>
        </p>
      </div>
      <div class="help-keyboard">
        <h3>Keyboard shortcuts</h3>
        <div class="help-columns">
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
      </div>
      <div class="help-credits">
        <h3>Credits</h3>
        <ul>
          <li>
            Definitions:{' '}
            <a href="https://en.wiktionary.org/" target="_blank" rel="noopener noreferrer">
              Wiktionary
            </a>
            , written by its contributors, under{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">
              CC BY-SA 4.0
            </a>
            . HiLight shortens the entries to fit the popup; each popup links to the full entry.
          </li>
          {LANGUAGES.flatMap((l) => analyserFor(l.code) ?? []).map((info) => (
            <li key={info.language}>
              {info.name} word data: {info.credit}
            </li>
          ))}
          <li>Tables of word forms: see Settings, "Sources and licences"</li>
          <li>
            Word families (the tree in a word's entry, for Spanish, Korean and Norwegian): built from{' '}
            <a href="https://en.wiktionary.org/" target="_blank" rel="noopener noreferrer">
              Wiktionary
            </a>{' '}
            through the Wiktextract export (
            <a href="https://kaikki.org" target="_blank" rel="noopener noreferrer">
              kaikki.org
            </a>
            ), under{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">
              CC BY-SA 4.0
            </a>
            . HiLight keeps single words and cuts meanings short. The Norwegian compounds also come from Bokmålsordboka (Språkrådet and the University of Bergen), from its{' '}
            <a href="https://ord.uib.no" target="_blank" rel="noopener noreferrer">
              open data
            </a>
            .
          </li>
          <li>
            Sounds: recordings from{' '}
            <a href="https://freesound.org/" target="_blank" rel="noopener noreferrer">
              Freesound
            </a>{' '}
            in the public domain (CC0), softened for HiLight: "Marker Circle" by TubbsMedia, "pencil_check_mark_2" by jakobhandersen, "Putting a pencil on paper to write" by ani_music, "Page Turn 01" by LilMati
          </li>
          <li>
            Book font: Literata by TypeTogether, under the{' '}
            <a href="https://openfontlicense.org/" target="_blank" rel="noopener noreferrer">
              SIL Open Font License
            </a>
          </li>
        </ul>
      </div>
    </Modal>
  );
}
