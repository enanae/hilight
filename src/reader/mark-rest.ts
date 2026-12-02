/**
 * "Mark unknown words in this chapter as known" at the end of a chapter, below
 * its text and above Previous / Next. A press counts the words first and asks
 * once, in place of the button: "Mark 132 unknown words as known?" with Mark
 * known and Cancel. Only the answer changes anything; the undo toast that
 * follows comes from the caller.
 */

export interface MarkRestOptions {
  /** "chapter" or "section", as the other buttons call it. */
  noun(): string;
  /** How many words the press would change: the part's words still at unknown. */
  count(): Promise<number>;
  /** Mark them; resolves when done. */
  mark(): Promise<void>;
}

export interface MarkRest {
  /** The row to place after the text. */
  readonly row: HTMLElement;
  /**
   * Show the button for the section now on screen; keep its room but show nothing while a section loads
   * (so that the text does not move under a restored place when it appears); or take the row away.
   * Each drops a question asked.
   */
  reset(state: 'shown' | 'waiting' | 'gone'): void;
}

/** Placeholder text, for the writer's review. */
export const markRestLabel = (noun: string) => `Mark unknown words in this ${noun} as known`;
/** Placeholder text, for the writer's review. */
export const markRestQuestion = (count: number) => (count === 1 ? 'Mark 1 unknown word as known?' : `Mark ${count.toLocaleString()} unknown words as known?`);
/** Placeholder text, for the writer's review: shown in place of the question when nothing is left to mark. */
export const markRestNothing = (noun: string) => `No unknown words left in this ${noun}`;
/** Placeholder text, for the writer's review. */
export const MARK_REST_YES = 'Mark known';
/** Placeholder text, for the writer's review. */
export const MARK_REST_CANCEL = 'Cancel';
/** How long "No unknown words left" stays before the button comes back. */
const NOTHING_MS = 3000;

export function createMarkRest(doc: Document, options: MarkRestOptions): MarkRest {
  const row = doc.createElement('div');
  row.className = 'hl-mark-rest';
  row.hidden = true;

  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'hl-mark-rest-btn';
  // Like Previous and Next, out of the Tab order: K and the vocabulary's menu do the same from the keyboard.
  button.tabIndex = -1;

  const question = doc.createElement('span');
  question.className = 'hl-mark-rest-question';
  question.setAttribute('role', 'status');

  const yes = doc.createElement('button');
  yes.type = 'button';
  yes.className = 'hl-mark-rest-yes';
  yes.textContent = MARK_REST_YES;

  const cancel = doc.createElement('button');
  cancel.type = 'button';
  cancel.className = 'hl-mark-rest-cancel';
  cancel.textContent = MARK_REST_CANCEL;

  /** Bumped by every reset, so an answer to a question about another section is dropped. */
  let asked = 0;
  let nothingTimer: ReturnType<typeof setTimeout> | null = null;

  function showButton(): void {
    if (nothingTimer) clearTimeout(nothingTimer);
    nothingTimer = null;
    button.textContent = markRestLabel(options.noun());
    button.disabled = false;
    row.replaceChildren(button);
  }

  function ask(count: number): void {
    question.textContent = markRestQuestion(count);
    row.replaceChildren(question, yes, cancel);
    cancel.focus({ preventScroll: true });
  }

  function sayNothing(): void {
    question.textContent = markRestNothing(options.noun());
    row.replaceChildren(question);
    nothingTimer = setTimeout(showButton, NOTHING_MS);
  }

  button.addEventListener('click', async () => {
    const token = ++asked;
    button.disabled = true;
    const count = await options.count();
    if (token !== asked) return;
    if (count === 0) sayNothing();
    else ask(count);
  });

  yes.addEventListener('click', async () => {
    const token = ++asked;
    yes.disabled = cancel.disabled = true;
    try {
      await options.mark();
    } finally {
      yes.disabled = cancel.disabled = false;
      if (token === asked) showButton();
    }
  });

  cancel.addEventListener('click', () => {
    asked++;
    showButton();
    button.focus({ preventScroll: true });
  });

  return {
    row,
    reset(state) {
      asked++;
      row.hidden = state === 'gone';
      row.style.visibility = state === 'waiting' ? 'hidden' : '';
      showButton();
    },
  };
}
