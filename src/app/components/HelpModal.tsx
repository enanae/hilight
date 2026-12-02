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
        <h3>How to use</h3>
        <dl class="help-keys">
          <dt>Tap a word</dt>
          <dd>{`Change its status: ${words.join(' → ')}`}</dd>
          <dt>Press and hold (or right-click)</dt>
          <dd>Open the dictionary definition for that word, and go on word by word from there</dd>
          {/* Placeholder text, for the writer. */}
          <dt>Hold a word, then slide</dt>
          <dd>On a phone: a ring of your levels opens around your finger. Slide to a level and lift to set it; lift in the middle to cancel.</dd>
          <dt>Slide along the line from a word</dt>
          <dd>Select several words (up to 12, in one paragraph) to translate them as a phrase. With a mouse, drag across the words.</dd>
          <dt>Drag a dot at either end</dt>
          <dd>When a word or a phrase is open, a dot marks each end. Drag one to take in more words or fewer; back to one word shows its definition.</dd>
          <dt>Scroll</dt>
          <dd>Read through the current {noun}</dd>
          <dt>Fix this word</dt>
          <dd>
            In a definition, under the ⋯ button: join two words together, split a word apart, change its base dictionary form, or mark it as a
            name. For Chinese books, Settings can scan the book for names automatically.
          </dd>
          <dt>This is a name</dt>
          <dd>
            In a definition popup: marks a word as a person or place name so it is never underlined, counted as unknown, or added to your
            vocabulary.
          </dd>
        </dl>
        <h3>Toolbar</h3>
        <dl class="help-keys">
          <dt>Contents</dt>
          <dd>Jump to another {noun} in the book</dd>
          <dt>Text</dt>
          <dd>Change the text size, colour scheme and line spacing</dd>
          <dt>Review</dt>
          <dd>{`Go word by word from the first ${listOf(notKnown, 'or')} word on screen`}</dd>
          <dt>Vocab</dt>
          <dd>Browse your saved vocabulary, save a backup file, or restore a previous backup</dd>
          <dt>More</dt>
          <dd>
            Practise, open Help, turn on Focus mode, open Settings, or close the book (plus Reference and Open book on wider screens)
          </dd>
          {/* Placeholder text, for the writer. */}
          <dt>Practice</dt>
          <dd>In More, at the top of Vocab, or with the L key: practise your saved words with cards</dd>
          <dt>Settings</dt>
          <dd>
            In More (or top-right on the start screen): adjust appearance, text layout, book language, word data, word corrections, and
            dictionary
          </dd>
          <dt>Exit focus</dt>
          <dd>In focus mode, bring back the top and bottom bars</dd>
        </dl>
        <p class="help-note">Once loaded, HiLight works offline—you only need an internet connection when looking up a new word's definition.</p>
      </div>
      {/* Placeholder text, for the writer, including the mode's name. */}
      <div class="help-touch help-word-mode">
        <h3>Word by word</h3>
        <p>
          {`One word at a time, with its definition open. Start it by pressing and holding a word, or with Review or Tab, which start at the first ${listOf(notKnown, 'or')} word on screen. Words marked ${known} are skipped unless "All words" is on. It stays on until you close the definition, press Esc, or tap the page outside a word.`}
        </p>
        <dl class="help-keys">
          <dt>Touch</dt>
          <dd>
            {`In the definition: ${config.map((level) => level.name).join(' / ')} to mark the word, Previous and Next to move (or swipe sideways on the handle at the top), and × to stop. Tap another word to go there.`}
          </dd>
        </dl>
      </div>
      {/* Placeholder text, for the writer's review. */}
      <div class="help-touch help-privacy">
        <h3>Privacy and feedback</h3>
        <p>
          Your books and words stay on this device. Words you look up go to Wiktionary.{' '}
          <button type="button" class="upload-link" onClick={() => (modal.value = 'privacy')}>
            What HiLight sends
          </button>
        </p>
        <p>
          Something not working, or an idea?{' '}
          <a class="upload-link" href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
            Send feedback
          </a>{' '}
          (opens GitHub)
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
