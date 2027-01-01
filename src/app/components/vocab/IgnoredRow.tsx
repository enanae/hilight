import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { formatCount } from '../../format';
import { removeName } from '../../corrections';
import { stopIgnoringForms } from '../../../vocab/ignored-words';
import { notForMe, notForMeVersion } from '../../../vocab/not-for-me';
import { scrollerOf } from '../../keep-under-finger';

/** How many words are ignored: kept as names, or ignored in a sort. */
export function ignoredCount(lang: string, names: readonly string[]): number {
  void notForMeVersion.value;
  return names.length + notForMe(lang).size;
}

/**
 * Whether the ignored words' list is open under the word list, and how often ⋯'s "Ignored words" asked for it: each
 * time it is brought into view, once `drawEnd` has drawn the end of the word list above it.
 */
export function useIgnoredList(drawEnd: () => void): { open: boolean; asked: number; toggle(): void; show(): void } {
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(0);
  const show = () => {
    drawEnd();
    setOpen(true);
    setAsked((n) => n + 1);
  };
  return { open, asked, toggle: () => setOpen(!open), show };
}

/**
 * Every ignored word in one list (one Ignore, Ane 6 Dec): those ignored from the reading panel, kept as names with
 * their capitals, and the words ignored in every form (src/vocab/ignored-words.ts). "3 words ignored", or "Ignored words" in ⋯, opens the
 * list; Stop ignoring gives a word back the level it had.
 */
export function IgnoredRow({ lang, names, open, asked, onToggle }: { lang: string; names: readonly string[]; open: boolean; asked: number; onToggle(): void }): JSX.Element | null {
  void notForMeVersion.value;
  const list = useRef<HTMLUListElement>(null);
  // Opened, the list is brought into view: it sits under the word list, at the panel's foot.
  useEffect(() => {
    if (open) list.current?.scrollIntoView?.({ block: 'nearest' });
  }, [open, asked]);
  const words: { text: string; stop(): void }[] = [
    ...names.map((name) => ({ text: name, stop: () => removeName(lang, name, name) })),
    ...[...notForMe(lang)].map((word) => ({ text: word, stop: () => stopIgnoringForms(lang, [word]) })),
  ].sort((a, b) => a.text.localeCompare(b.text, lang));
  if (words.length === 0) return null;
  return (
    <div class="vocab-names-row vocab-aside">
      <button type="button" class="vb-show-more vocab-names-btn" aria-expanded={open} onClick={onToggle}>
        {formatCount(words.length)} {words.length === 1 ? 'word' : 'words'} ignored
      </button>
      {open && (
        <ul ref={list} class="vocab-aside-list">
          {words.map((word) => (
            <li key={word.text}>
              <span class="book-lang" lang={lang}>
                {word.text}
              </span>
              <button
                type="button"
                class="btn-secondary btn-small"
                onClick={() => {
                  word.stop();
                  keepInView(list.current);
                }}
              >
                Stop ignoring
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Keep the ignored list in view while the word list fills again after Stop ignoring (the word goes back into it), so
 * the next word can be taken back without scrolling down again. Watches for a short while, as the list fills late.
 */
function keepInView(element: HTMLElement | null): void {
  if (!element) return;
  const until = performance.now() + 800;
  const check = () => {
    if (!element.isConnected) return;
    const box = element.getBoundingClientRect();
    const view = scrollerOf(element)?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
    if (box.bottom < view.top || box.top > view.bottom) element.scrollIntoView?.({ block: 'nearest' });
    if (performance.now() < until) requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}
