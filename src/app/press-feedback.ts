/**
 * Safari on an iPhone draws a control's :active look (the press tint, native-touch.css) only where a touchstart
 * listener is waiting above it. One passive listener on the document gives every control its press look at the
 * moment the finger lands. It does nothing else, and never delays scrolling.
 */
export function startPressFeedback(): void {
  document.addEventListener('touchstart', ignore, { passive: true });
}

function ignore(): void {}
