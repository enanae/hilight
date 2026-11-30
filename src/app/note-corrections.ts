/**
 * A note follows a dictionary form given by hand (Fix this word → Dictionary
 * form, corrections.ts): the note kept under the printed word moves to the
 * form typed, joined to a note there. The correction's undo moves it back,
 * when it was moved this session. A note kept under a dictionary form that
 * other forms share stays where it is: the other forms still show it.
 */
import { effect } from '@preact/signals';
import type { Corrections } from '../text/corrections';
import { notes } from '../notes/notes';
import { corrections } from './corrections';

type FormCorrection = Corrections['forms'][number];

const keyOf = (c: FormCorrection) => `${c.printed}\n${c.form}`;

/** Moves made this session, by language and correction, so that an undo can take the note back. */
const moved = new Map<string, Set<string>>();

let before: Readonly<Record<string, Corrections>> | null = null;

effect(() => {
  const now = corrections.value;
  const previous = before;
  before = now;
  if (previous === null) return;
  for (const language of new Set([...Object.keys(previous), ...Object.keys(now)])) {
    const old = new Map((previous[language]?.forms ?? []).map((c) => [keyOf(c), c]));
    const current = new Map((now[language]?.forms ?? []).map((c) => [keyOf(c), c]));
    let made = moved.get(language);
    for (const [key, c] of current) {
      if (old.has(key) || c.form === c.printed) continue;
      if (!made) moved.set(language, (made = new Set()));
      made.add(key);
      void notes.move(language, c.printed, c.form);
    }
    for (const [key, c] of old) {
      if (current.has(key) || !made?.delete(key)) continue;
      void notes.move(language, notes.keyOf(language, c.form), c.printed);
    }
  }
});
