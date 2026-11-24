/**
 * One book section shown inside a shadow root, so the book's CSS and the
 * app's CSS cannot reach each other. Used by the reader and the reference pane.
 */
import themeCss from '../styles/book-theme.css?inline';
import wordsCss from '../styles/book-words.css?inline';
import type { Section } from '../types';

export interface SectionView {
  /** The element that holds the section's HTML (inside the shadow root). */
  readonly content: HTMLElement;
  /** Replace the content and the book's CSS with the section's. */
  show(section: Section): void;
  clear(): void;
}

/** Fill host's shadow root (attaching one if needed) with the book's styles, the app's styles and an empty content element. */
export function createSectionView(host: HTMLElement): SectionView {
  const doc = host.ownerDocument;
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  const bookStyle = doc.createElement('style');
  const appStyle = doc.createElement('style');
  appStyle.textContent = `${themeCss}\n${wordsCss}`;
  const content = doc.createElement('div');
  content.id = 'hilight-dark-theme';
  content.className = 'book-content';
  shadow.replaceChildren(bookStyle, appStyle, content);

  return {
    content,
    show(section) {
      bookStyle.textContent = section.css;
      content.innerHTML = section.html;
    },
    clear() {
      bookStyle.textContent = '';
      content.replaceChildren();
    },
  };
}
