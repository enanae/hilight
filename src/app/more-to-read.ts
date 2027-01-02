/**
 * Whether there is more to read above and below the part of a screen that scrolls, for the cue at that edge (a fade, a thin
 * line, a button that says so). This is the one place that decides it. It is written on the element itself, before the next
 * picture: drawn by Preact it came one or two pictures late, and the cue lay over the text (30 Dec 2026).
 *
 * In the styles: [data-more-above] and [data-more-below], and --scrolled-away, how far it is scrolled, for a fade that is no
 * higher than what is hidden, so that a little of that does not make a whole line pale.
 */

/** px. So little out of sight is a rounded size, and hides nothing. */
const NOTHING_HIDDEN = 2;
/** px. Past the height of any fade, which the styles limit. This only ends the writing while the reader scrolls on, so that it costs no work with the styles. */
const PAST_ANY_FADE = 100;

/**
 * Marks `frame`, the scrolling part or what stands around it. `below`: px under the lower edge, for a part that knows it
 * better than its scrollHeight does, as while something in it is still moving.
 */
export function markMoreToRead(scrolling: HTMLElement, frame = scrolling, below = scrolling.scrollHeight - scrolling.clientHeight - scrolling.scrollTop): void {
  frame.toggleAttribute('data-more-above', scrolling.scrollTop > NOTHING_HIDDEN);
  frame.toggleAttribute('data-more-below', below > NOTHING_HIDDEN);
  frame.style.setProperty('--scrolled-away', `${Math.min(scrolling.scrollTop, PAST_ANY_FADE)}px`);
}
