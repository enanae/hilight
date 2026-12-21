import { Component, type ComponentChildren } from 'preact';
import { actionToast } from '../state';

/** Said when a part of the screen stopped drawing; Reload draws the whole page afresh. */
export const PART_FAILED = 'Part of the screen stopped working. Your saved words are safe. Press Reload to show it again.';

interface Props {
  /** Which part, for the console. */
  name: string;
  /** Called once the part has failed, so that the caller can close what asked for it (a panel, a dialog). */
  onFail?: () => void;
  /**
   * Draw a plain message with a Reload button in the part's place, for a part without which the reader could not see
   * the message line (the messages themselves, the whole page).
   */
  plain?: boolean;
  /** For tests: what reloads. */
  reload?: () => void;
  children?: ComponentChildren;
}

/**
 * Keeps an error in one part of the screen to that part (crash list, Ane 20 Dec 2026). Without it, an error while
 * Preact draws any part took the whole page away and left the reader a blank screen. Now the part that failed is left
 * out, the rest of the screen stays, and the message line says what happened with a Reload button.
 */
export class PartGuard extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  componentDidCatch(error: unknown): void {
    console.error(`[hilight] ${this.props.name} stopped working:`, error);
    this.setState({ failed: true });
    this.props.onFail?.();
    const reload = this.props.reload ?? (() => location.reload());
    if (!this.props.plain) actionToast.value = { message: PART_FAILED, label: 'Reload', run: reload };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (!this.props.plain) return null;
    const reload = this.props.reload ?? (() => location.reload());
    return (
      <div class="part-failed" role="alert">
        <p>{PART_FAILED}</p>
        <button type="button" class="btn btn-primary" onClick={reload}>
          Reload
        </button>
      </div>
    );
  }
}
