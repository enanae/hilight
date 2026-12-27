/**
 * What the reader is told after HiLight closed unexpectedly (crash-guard.ts). Fetched only then: the names of the voices
 * come with their whole table of files.
 */
import type { BigWorkerKind } from '../big-workers';
import { voiceName } from '../voice/voice-table';
import { lightVisit, unexpectedClose, type UnexpectedClose } from './crash-guard';
import { actionToast, languageName, showNotice } from './state';

/** The big worker as the reader knows it: "the Korean language pack", "the Piper Spanish voice". */
export function nameOf(holder: BigWorkerKind): string {
  const name = languageName(holder.language);
  if (holder.kind === 'pack') return `the ${name} language pack`;
  if (holder.kind === 'voice') return voiceName(holder.language, name) ?? `the ${name} voice`;
  return `translation from ${name} on this device`;
}

/** The message after an unexpected close, with its button: what was running and is off now, or the book not opened. */
export function closeMessage(close: UnexpectedClose, lastTitle: string | null): { message: string; label: string } {
  if (close.inARow >= 2 && lastTitle !== null) {
    return { message: `HiLight closed unexpectedly twice while you were reading ${lastTitle}. Your words are saved.`, label: 'Open the book again' };
  }
  if (close.holder && close.holder.kind !== 'translation') {
    const thing = close.holder.kind === 'pack' ? 'the language pack' : 'the voice';
    return { message: `HiLight closed unexpectedly while ${nameOf(close.holder)} was in use. To use less memory, HiLight has turned ${thing} off.`, label: 'Turn it back on' };
  }
  return { message: 'HiLight closed unexpectedly. To use less memory, HiLight has turned off language packs and voices.', label: 'Turn them back on' };
}

/** The message after a close while the language pack split a book and had got further: it goes on from there. */
export function carriedOnMessage(holder: BigWorkerKind): string {
  return `HiLight closed unexpectedly while getting this book ready with ${nameOf(holder)}. HiLight carries on from where it stopped, and your words are saved.`;
}

/**
 * Tell the reader once the page is ready. `reopen` opens the last book (after two closes in a row), still light: what
 * was running may be what closed it. `resume` starts what a light visit holds back.
 */
export function tellUnexpectedClose(lastTitle: string | null, actions: { reopen: () => void; resume: () => void }): void {
  const close = unexpectedClose.peek();
  if (!close) return;
  if (close.carriedOn && close.holder) {
    // Nothing is held back, so there is nothing to turn back on: the reader is told what happened and what goes on.
    showNotice(carriedOnMessage(close.holder));
    return;
  }
  const { message, label } = closeMessage(close, lastTitle);
  actionToast.value = {
    message,
    label,
    run: () => {
      if (close.inARow >= 2 && lastTitle !== null) {
        actions.reopen();
        return;
      }
      lightVisit.value = false;
      actions.resume();
    },
  };
}
