import type { JSX } from 'preact';
import { Icon } from './Icon';

const LIVE_SITE_URL = 'https://enanae.github.io/hilight/';

/** On the dev site only (docs/dev-site.md), in place of the tagline: which commit this is, and the way to the real HiLight. */
export function DevMark(): JSX.Element {
  return (
    <span class="dev-mark">
      <span class="dev-mark-commit">Dev {__DEV_COMMIT__}</span>
      <a class="btn btn-secondary btn-small link-button" href={LIVE_SITE_URL} target="_blank" rel="noopener">
        Real HiLight
        <Icon name="out" class="btn-arrow" />
      </a>
    </span>
  );
}
