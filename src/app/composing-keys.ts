/**
 * Keys that belong to typing with an input method (Japanese, Chinese, Korean) reach no key handler of the app: Enter
 * that picks the characters, the arrows and Space that move through the candidates, Escape that cancels them. Before,
 * ↓ to pick a candidate in Vocabulary's search went into the list, and Escape left the field and lost what was typed
 * (red team 21 Dec). The browser still does with the key what the input method needs: only the app's handlers are
 * kept from it. Imported first (main.tsx), so that this listener runs before any other on the window.
 */
import { isComposing } from './action-keys';

if (typeof window !== 'undefined') {
  window.addEventListener(
    'keydown',
    (event) => {
      if (!isComposing(event)) return;
      event.stopImmediatePropagation();
      // Safari ends the typing just before the keydown of the Enter that picks the characters: that Enter would also
      // send the form the field is in (Look it up as another word, a list's name). Chrome does not let this stop the pick.
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.form) event.preventDefault();
    },
    true,
  );
}
