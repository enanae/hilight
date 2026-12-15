import type { JSX } from 'preact';
import { Icon } from './Icon';
import { STAR_URL } from '../feedback';

/**
 * A button for readers who like HiLight: it opens the repository on GitHub, where they can star it. Shaped and spaced
 * like ContactButtons, and offered only where those are, never as a pop-up.
 */
export function StarButton(): JSX.Element {
  return (
    <span class="contact-buttons">
      <a class="btn btn-secondary" href={STAR_URL} target="_blank" rel="noopener noreferrer">
        Star HiLight on GitHub
        <Icon name="out" class="btn-arrow" />
      </a>
    </span>
  );
}
