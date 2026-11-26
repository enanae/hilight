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
