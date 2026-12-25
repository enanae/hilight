/** The ignored words' list under Vocabulary's word list: whether it is open, and how ⋯'s "Ignored words" shows it. */
import { useState } from 'preact/hooks';

export function useIgnoredList() {
  const [ignoredOpen, setIgnoredOpen] = useState(false);
  /** How often ⋯ asked for the list: each time it is brought into view. */
  const [ignoredAsked, setIgnoredAsked] = useState(0);
  const showIgnored = (): void => {
    setIgnoredOpen(true);
    setIgnoredAsked((n) => n + 1);
  };
  return { ignoredOpen, setIgnoredOpen, ignoredAsked, showIgnored };
}
