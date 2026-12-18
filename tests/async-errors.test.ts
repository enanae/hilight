// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UNKNOWN_WORDS_SAFE, failureKind, reportFailure, reportUrl } from '../src/app/async-errors';
import { actionToast, toasts, unsavedWarning } from '../src/app/state';

afterEach(() => {
  actionToast.value = null;
  toasts.value = [];
});

const typeError = (message: string) => new TypeError(message);
const domError = (name: string, message: string) => new DOMException(message, name);

describe('what kind of thing failed, told from the error', () => {
  it('a part of the app that could not load, in each browser', () => {
    expect(failureKind(typeError('Failed to fetch dynamically imported module: https://x/assets/a.js'))).toBe('app-part');
    expect(failureKind(typeError('Importing a module script failed.'))).toBe('app-part');
    expect(failureKind(typeError('error loading dynamically imported module: https://x/a.js'))).toBe('app-part');
  });

  it('a part of the app that could not load while offline is the connection, not a new version', () => {
    vi.stubGlobal('navigator', { onLine: false });
    try {
      expect(failureKind(typeError('Failed to fetch dynamically imported module: https://x/assets/a.js'))).toBe('network');
      expect(failureKind(typeError('Importing a module script failed.'))).toBe('network');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('no internet, in each browser', () => {
    expect(failureKind(typeError('Failed to fetch'))).toBe('network');
    expect(failureKind(typeError('Load failed'))).toBe('network');
    expect(failureKind(typeError('NetworkError when attempting to fetch resource.'))).toBe('network');
  });

  it("the device's storage: full, or lost after the phone put the app away", () => {
    expect(failureKind(domError('QuotaExceededError', 'The quota has been exceeded.'))).toBe('storage-full');
    expect(failureKind(domError('UnknownError', 'Connection to Indexed Database server lost. Refresh the page to try again'))).toBe('storage-lost');
    expect(failureKind(domError('InvalidStateError', "Failed to execute 'transaction' on 'IDBDatabase': The database connection is closing."))).toBe('storage-lost');
    expect(failureKind(domError('UnknownError', 'Attempt to delete range from database without an in-progress transaction'))).toBe('storage-lost');
  });

  it('anything else, a plain TypeError from the app included', () => {
    expect(failureKind(typeError("undefined is not an object (evaluating 'a.b')"))).toBe('unknown');
    expect(failureKind('a string')).toBe('unknown');
    expect(failureKind(undefined)).toBe('unknown');
  });
});

describe('the message the reader gets', () => {
  it('no internet: the message alone, as an error', () => {
    reportFailure(typeError('Load failed'));
    expect(toasts.value.map((t) => [t.kind, t.message])).toEqual([['error', 'HiLight could not reach the internet just now. Check your connection, then try again.']]);
    expect(actionToast.value).toBeNull();
  });

  it('a part that could not load offers Reload', () => {
    const reload = vi.fn();
    reportFailure(typeError('Importing a module script failed.'), reload);
    expect(actionToast.value?.label).toBe('Reload');
    actionToast.value?.run();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('anything else offers Report a problem, with the error filled in', () => {
    const open = vi.fn();
    const error = new TypeError("undefined is not an object (evaluating 'a.b')");
    reportFailure(error, vi.fn(), open);
    expect(actionToast.value?.message).toMatch(/^Something went wrong\./);
    expect(actionToast.value?.label).toBe('Report a problem');
    actionToast.value?.run();
    expect(open).toHaveBeenCalledWith(reportUrl(error));
  });

  it('anything else says the saved words are not affected, while no change waits unsaved', () => {
    reportFailure(new TypeError('boom'), vi.fn(), vi.fn());
    expect(actionToast.value?.message).toBe(UNKNOWN_WORDS_SAFE);
  });

  it('anything else does not promise the words are safe while changes wait unsaved', () => {
    unsavedWarning.value = { things: ['words'], full: false, message: 'Your words are not saved.', detail: '' };
    reportFailure(new TypeError('boom'), vi.fn(), vi.fn());
    expect(actionToast.value?.message).toBe('Something went wrong. If it happens again, please tell us what you were doing.');
    unsavedWarning.value = null;
  });

  it('a full device names the next step and offers Back up now', () => {
    reportFailure(domError('QuotaExceededError', 'The quota has been exceeded.'));
    expect(actionToast.value?.message).toBe('This device is full, so new changes may not be saved. Back up now, then make room in Settings, on the Data tab.');
    expect(actionToast.value?.label).toBe('Back up now');
  });

  it('the report keeps the version line and adds the error under the reader\'s words', () => {
    const url = new URL(reportUrl(new TypeError('boom'), 'https://github.com/o/r/issues/new?body=%0A%0A---%0AHiLight+1.2'));
    const body = url.searchParams.get('body')!;
    expect(body.startsWith('What I was doing:\n')).toBe(true);
    expect(body).toContain('HiLight 1.2');
    expect(body).toContain('TypeError: boom');
  });
});
