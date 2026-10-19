/**
 * What the reader and the reference pane share when they show an epub:
 * the theme and font size inside the book's iframe, chapter banners at the
 * ends of a section, and paging by one screen before the next section.
 */
import tokensCss from './theme-tokens.css?raw';
import themeCss from './book-theme.css?raw';
import { addManagedScrollListener, getScrollContainer } from './epub-adapter.js';

const SCREEN_OVERLAP_PX = 40;

/** Style a rendered section: the dark theme, the font size, and extra rules. */
export function styleSection(doc, fontSize, extraCss = '') {
  doc.body.id = 'hilight-dark-theme';
  const style = doc.createElement('style');
  style.textContent = `${tokensCss}\n${themeCss}\n${extraCss}`;
  doc.head.appendChild(style);
  setSectionFontSize(doc, fontSize);
}

export function setSectionFontSize(doc, fontSize) {
  doc.documentElement.style.setProperty('--hl-font-size', `${fontSize || 16}px`);
}

/**
 * Show "Previous chapter" near the top and "Next chapter" near the bottom of
 * a section. Returns the function that removes the scroll listener.
 */
export function addChapterBanners(rendition, viewerEl, { onPrevious, onNext }) {
  const container = getScrollContainer(rendition);
  if (!container) return () => {};
  container.style.webkitOverflowScrolling = 'touch';
  viewerEl.style.position = 'relative';
  const endBanner = banner(viewerEl, 'hl-end-banner', 'Next chapter &#8594;', onNext);
  const startBanner = banner(viewerEl, 'hl-start-banner', '&#8592; Previous chapter', onPrevious);

  // The banners overlay the container; padding keeps them off the text.
  container.style.paddingTop = '36px';
  container.style.paddingBottom = '36px';
  const onScroll = () => {
    endBanner.classList.toggle('visible', container.scrollTop + container.clientHeight >= container.scrollHeight - 20);
    startBanner.classList.toggle('visible', container.scrollTop <= 5);
  };
  const dispose = addManagedScrollListener(container, onScroll);
  onScroll();
  return dispose;
}

function banner(viewerEl, className, html, onClick) {
  let el = viewerEl.querySelector(`.${className}`);
  if (!el) {
    el = document.createElement('div');
    el.className = className;
    el.innerHTML = html;
    el.addEventListener('click', onClick);
    viewerEl.appendChild(el);
  }
  return el;
}

/** Scroll one screen down, or open the next section at the bottom. */
export function pageForward(rendition) {
  const container = getScrollContainer(rendition);
  if (container && container.scrollTop + container.clientHeight < container.scrollHeight - 5) {
    container.scrollBy({ top: container.clientHeight - SCREEN_OVERLAP_PX, behavior: 'smooth' });
    return undefined;
  }
  return rendition.next();
}

/** Scroll one screen up, or open the previous section at the top. */
export function pageBack(rendition) {
  const container = getScrollContainer(rendition);
  if (container && container.scrollTop > 5) {
    container.scrollBy({ top: -(container.clientHeight - SCREEN_OVERLAP_PX), behavior: 'smooth' });
    return undefined;
  }
  return rendition.prev();
}
