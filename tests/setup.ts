// jsdom has no IndexedDB; the storage modules get an in-memory one.
import 'fake-indexeddb/auto';

// jsdom has the <dialog> element but not its methods. Enough of them for the
// app's dialogs (Modal.tsx): showModal and close set the open attribute, and
// Escape fires a cancelable `cancel` on the last dialog opened, closing it
// unless that is prevented. Focus and the inert page behind are left to the
// browser tests (e2e/). Test files run in Node have no DOM at all.
if (typeof HTMLDialogElement !== 'undefined') {
  const modals: HTMLDialogElement[] = [];
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
    modals.push(this);
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.open) return;
    this.removeAttribute('open');
    modals.splice(modals.indexOf(this), 1);
    this.dispatchEvent(new Event('close'));
  };
  document.addEventListener('keydown', (event) => {
    const top = modals.at(-1);
    if (event.key !== 'Escape' || event.defaultPrevented || !top?.isConnected) return;
    if (top.dispatchEvent(new Event('cancel', { cancelable: true }))) top.close();
  });
}

// Preact runs an effect's cleanup after the next paint (a frame, or 100 ms at most). A test file that ends right after
// a render would have it run once jsdom is gone ("window is not defined", an unhandled error that fails the run):
// each DOM test file waits for it before its environment is torn down.
if (typeof window !== 'undefined') {
  const { afterAll } = await import('vitest');
  afterAll(() => new Promise((resolve) => setTimeout(resolve, 150)));
}

// A screen reader's copy of a message (LiveRegion.tsx) takes its text 150 ms after its region is drawn, so on a busy
// machine a test could find a message twice, once on screen and once in the hidden copy, and fail now and then.
// Text queries look only at what is on screen; tests about what is said read the region itself.
if (typeof window !== 'undefined') {
  const { configure } = await import('@testing-library/preact');
  configure({ defaultIgnore: 'script, style, .visually-hidden[aria-live]' });
}

// Every language's grammar lists (src/text/grammar-lists.ts), as a book in it would have loaded them: rules that read a
// word through the word before it hold from the first call.
import { readdirSync, readFileSync } from 'node:fs';
import { useGrammarLists } from '../src/text/grammar-lists';

// Since 31.1 jsdom answers media queries, always as a laptop 1024 px wide with a mouse, whatever width a test gives the
// window. The app then took a phone test for a laptop. A test that is about a kind of screen says so with its own stub.
if (typeof window !== 'undefined') Reflect.deleteProperty(window, 'matchMedia');
for (const file of readdirSync('src/text/grammar')) {
  if (file.endsWith('.txt')) useGrammarLists(file.slice(0, -4), readFileSync(`src/text/grammar/${file}`, 'utf8'));
}

// jsdom's browser lists only English, which a new reader's guess now takes as the reader's own language and so guesses
// Spanish as the one learned (state.ts, guessLearningLanguage). The tests were written for a reader learning English:
// their browser lists their own language first, then English, as a learner's browser does.
if (typeof navigator !== 'undefined') {
  Object.defineProperty(navigator, 'languages', { configurable: true, get: () => ['nb-NO', 'en-US'] });
}

// Some stores write a moment later (writeStoredLater in src/storage.ts). A test that clears localStorage starts a new
// device: a write still waiting from the test before must not land in it, and the
// stores that hold more in memory (src/practice/store.ts) hold nothing from before.
if (typeof window !== 'undefined') {
  const { forgetLaterWrites } = await import('../src/storage');
  const clear = Storage.prototype.clear;
  Storage.prototype.clear = function clearAndForget(this: Storage) {
    forgetLaterWrites();
    clear.call(this);
  };
}
