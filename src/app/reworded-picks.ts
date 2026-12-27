/**
 * A definition the reader picked stays picked when HiLight changes its text (dictionary/reworded-definitions.ts): the
 * pick is kept as the new text from then on. It holds for picks from an earlier version, from a restored backup and from
 * another tab alike, since it looks at the picks each time they change. A language's list is fetched only if the reader
 * has picked a definition in that language.
 */
import { effect } from '@preact/signals';
import { loadReworded } from '../dictionary/reworded-definitions';
import { pickedSense, pickedWords, pickSense } from './sense-picks';

/** Keep the language's picks as the texts their definitions have now. */
export async function rewordPicks(language: string): Promise<void> {
  const reworded = await loadReworded(language);
  if (!reworded) return;
  for (const word of pickedWords().get(language) ?? []) {
    const picked = pickedSense(language, word);
    const now = picked === null ? undefined : reworded.get(word)?.get(picked);
    if (now !== undefined) pickSense(language, word, now);
  }
}

/** Do so now, and each time the picks change. Returns how to stop. */
export function followRewordedPicks(): () => void {
  return effect(() => {
    for (const language of pickedWords().keys()) void rewordPicks(language);
  });
}
