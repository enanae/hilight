import type { JSX } from 'preact';
import { Icon } from './Icon';

/** The site's own pages (written by tools/site-pages/build.mjs), as paths under the app's address. */
const PAGES = [
  { path: 'features/', label: 'Features' },
  { path: 'compare/', label: 'Compare with LingQ' },
];

/**
 * Buttons to the website's Features and Compare pages, side by side like ContactButtons. They open in a new tab,
 * so the reader's place in the app stays as it was. Help and Privacy have their own places in the app already.
 */
export function SiteLinks(): JSX.Element {
  return (
    <span class="contact-buttons site-links">
      {PAGES.map(({ path, label }) => (
        <a key={path} class="btn btn-secondary" href={`${import.meta.env.BASE_URL}${path}`} target="_blank" rel="noopener">
          {label}
          <Icon name="out" class="btn-arrow" />
        </a>
      ))}
    </span>
  );
}
