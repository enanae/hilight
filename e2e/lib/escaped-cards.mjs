/**
 * A card drawn by a pseudo-element with position: absolute (a pinned band's ::before, pinned-band.css) belongs to its
 * own element only while that element is positioned. On an element left static, the card is placed against the next
 * positioned ancestor instead and can cover a whole place: the laptop Sort card showed only its buttons for that
 * reason (design check, 17 Dec). Runs in the page: every element under root whose ::before or ::after is an absolute
 * card with a fill while the element itself is static.
 */
export function escapedCards(root = 'body') {
  const found = [];
  for (const el of document.querySelector(root)?.querySelectorAll('*') ?? []) {
    if (el.getClientRects().length === 0 || getComputedStyle(el).position !== 'static') continue;
    for (const pseudo of ['::before', '::after']) {
      const s = getComputedStyle(el, pseudo);
      if (s.content === 'none' || s.content === 'normal' || s.position !== 'absolute') continue;
      if (s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.backgroundImage === 'none') continue;
      found.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')}${pseudo}`);
    }
  }
  return found;
}
