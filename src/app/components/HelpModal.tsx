import { Fragment } from 'preact';
import { LANGUAGES } from '../state';
import { analyserFor } from '../../text/analysers/index';
import { SHORTCUT_SECTIONS, SHORTCUTS } from '../shortcuts';
import { modal } from '../state';
import { Modal } from './Modal';

/**
 * How to use the app: touch and toolbar instructions, review mode, then the
 * keyboard shortcuts (generated from SHORTCUTS), which a touch screen without
 * a pointer that hovers does not show (style.css).
 */
export function HelpModal() {
  return (
    <Modal title="Help" class="help-content" onClose={() => (modal.value = null)}>
      <div class="help-touch">
        <h3>How to use</h3>
        <dl class="help-keys">
          <dt>Tap a word</dt>
          <dd>Cycle: unknown → learning → known</dd>
          <dt>Long-press</dt>
          <dd>Show the dictionary definition</dd>
          <dt>Right-click</dt>
          <dd>Show dictionary definition (desktop)</dd>
          <dt>Scroll</dt>
          <dd>Read through the chapter</dd>
          <dt>Fix this word</dt>
          <dd>
            At the bottom of a definition: join words, split a word, change its dictionary form, or mark it as a name. For Chinese books,
            Settings can find the book's names for you.
          </dd>
          <dt>This is a name</dt>
          <dd>Under Fix this word: the word is not highlighted, not counted as unknown and listed apart in the vocabulary panel</dd>
        </dl>
        <h3>Toolbar</h3>
        <dl class="help-keys">
          <dt>Contents</dt>
          <dd>Jump to a chapter</dd>
          <dt>Mark known</dt>
          <dd>Mark every unknown word in the chapter on screen as known</dd>
          <dt>Review</dt>
          <dd>Walk through the highlighted words of the chapter on screen one by one</dd>
          <dt>Vocab</dt>
          <dd>Browse and manage the words you have saved. Back up saves them with your corrections and settings to a file, Import restores it</dd>
          <dt>More</dt>
          <dd>The book's language, Help, Reference, Focus, Settings, Open book and Close book</dd>
          <dt>Settings</dt>
          <dd>Under More: appearance (colour scheme, text size, vertical text), the book's language, word analysis, word corrections, dictionary</dd>
          <dt>Menu</dt>
          <dd>In focus mode, show the toolbar again</dd>
        </dl>
        <p class="help-note">Once opened, the app works without a network. Looking up a new word needs one.</p>
      </div>
      <div class="help-touch help-review">
        <h3>Review</h3>
        <p>
          Review mode outlines one highlighted word at a time so you can grade it. Words you already know are skipped. Press Review to
          start, or Tab on a keyboard.
        </p>
        <dl class="help-keys">
          <dt>Touch</dt>
          <dd>Use the buttons at the bottom: Prev and Next to move, ? ~ ✓ to grade, Definition to look the word up, Exit to leave</dd>
          <dt>Keys</dt>
          <dd>Arrows or Tab to move, 1 2 3 to grade, d for the definition, Esc to leave</dd>
        </dl>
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
          <li>Definitions: Wiktionary (CC BY-SA)</li>
          {LANGUAGES.flatMap((l) => analyserFor(l.code) ?? []).map((info) => (
            <li key={info.language}>
              {info.name} word analysis: {info.credit}
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
