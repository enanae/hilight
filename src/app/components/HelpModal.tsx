import { Fragment } from 'preact';
import { LANGUAGES } from '../state';
import { analyserFor } from '../../text/analysers/index';
import { SHORTCUT_SECTIONS, SHORTCUTS } from '../shortcuts';
import { modal } from '../state';
import { Modal } from './Modal';

/** How to use the app: touch instructions on small screens, the keyboard shortcuts elsewhere. */
export function HelpModal() {
  return (
    <Modal title="Help" class="help-content" onClose={() => (modal.value = null)}>
      <div class="help-touch">
        <h3>How to use</h3>
        <dl class="help-keys">
          <dt>Tap a word</dt>
          <dd>Cycle: unknown → learning → known</dd>
          <dt>Long-press</dt>
          <dd>Show dictionary definition</dd>
          <dt>Right-click</dt>
          <dd>Show dictionary definition (desktop)</dd>
          <dt>Scroll</dt>
          <dd>Read through the chapter</dd>
        </dl>
        <h3>Toolbar</h3>
        <dl class="help-keys">
          <dt>☰ Contents</dt>
          <dd>Open table of contents</dd>
          <dt>📚 Vocab</dt>
          <dd>Browse and manage vocabulary</dd>
          <dt>◉ Focus</dt>
          <dd>Hide menus for distraction-free reading</dd>
          <dt>↩ Close book</dt>
          <dd>Close the current book</dd>
        </dl>
      </div>
      <div class="help-keyboard">
        <div class="help-columns">
          {SHORTCUT_SECTIONS.map((section) => (
            <div key={section} class="help-section">
              <h3>{section}</h3>
              <dl class="help-keys">
                {SHORTCUTS.filter((s) => s.section === section).map((s) => (
                  <Fragment key={s.label}>
                    <dt>{s.label}</dt>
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
      <p class="help-hint">Click a word to cycle its level. Long-press or right-click it for a definition.</p>
    </Modal>
  );
}
