/**
 * Words that stand where an answer is waited for ("Looking up…"): the one way to say so. They are seen only once the wait
 * is long enough to notice (use-arrives-after-wait.ts), since most answers come in the next picture and the words flashed.
 */
import type { JSX } from 'preact';

export const WaitWords = ({ children }: { children: string }): JSX.Element => <span class="hl-wait-words">{children}</span>;
