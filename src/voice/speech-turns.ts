/**
 * Who speaks first in the voice's worker. Supertonic takes about two seconds a word, and words the reader may ask for next
 * are made ahead (built-in-voice.ts), so a word the reader asks for must not wait behind them: work on a word stops between
 * two steps while a more urgent one is made, and then goes on where it was. The newest word asked for is the most
 * urgent, since only that one is read; words made ahead come last, in the order they were asked for.
 */
export interface Speech {
  text: string;
  lang: string;
}

/** A word made ahead; one the reader asked for has a higher number, and a newer one a higher number still. */
const AHEAD = 0;

export class SpeechTurns {
  private readonly urgency = new Map<Speech, number>();
  private asked = AHEAD;
  private paused: (() => void)[] = [];

  begin(speech: Speech, ahead: boolean): void {
    this.urgency.set(speech, ahead ? AHEAD : ++this.asked);
  }

  /** The reader asked for something that is already being made. */
  askFor({ text, lang }: Speech): void {
    for (const speech of this.urgency.keys()) if (speech.text === text && speech.lang === lang) this.urgency.set(speech, ++this.asked);
    this.wake();
  }

  /** Something made ahead is not likely to be asked for any more: work on it stops at its next step. */
  drop({ text, lang }: Speech): void {
    for (const [speech, urgency] of this.urgency) if (urgency === AHEAD && speech.text === text && speech.lang === lang) this.urgency.delete(speech);
    this.wake();
  }

  /** Between two steps: hear what was asked meanwhile, and wait while something else is more urgent. Rejects when dropped. */
  async turnOf(speech: Speech): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    while (this.mostUrgent() !== speech) {
      if (!this.urgency.has(speech)) throw new Error('No longer needed');
      await new Promise<void>((resolve) => this.paused.push(resolve));
    }
  }

  end(speech: Speech): void {
    this.urgency.delete(speech);
    this.wake();
  }

  private mostUrgent(): Speech | undefined {
    let first: Speech | undefined;
    for (const [speech, urgency] of this.urgency) if (first === undefined || urgency > this.urgency.get(first)!) first = speech;
    return first;
  }

  private wake(): void {
    const woken = this.paused;
    this.paused = [];
    for (const wake of woken) wake();
  }
}
