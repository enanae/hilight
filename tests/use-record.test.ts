import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useRecordSource from '../src/app/use-record.ts?raw';
import { deskOpen, shelfOpen, textSheetOpen } from '../src/app/light-surfaces';
import { offerUndo } from '../src/app/popup-undo';
import { pageSaid, resetSaid } from '../src/app/announce';
import { levelSetBy, setLevelBy } from '../src/app/level-source';
import { definition, modal, panel, showError, showUndo, toasts, type DefinitionPopup } from '../src/app/state';
import {
  count,
  deleteUseRecord,
  downloadUseRecord,
  flushUseRecord,
  lastDays,
  setUseRecord,
  startUseRecord,
  today,
  USE_COUNTS,
  USE_RECORD_KEY,
  USE_RECORD_MAX_DAYS,
  useRecordFile,
  useRecordOn,
  withoutCounting,
  type DayCounts,
} from '../src/app/use-record';
import { notes } from '../src/notes/notes';
import { phrase } from '../src/app/phrase-selection';
import { phraseStore, type SavedPhrase } from '../src/phrases/store';
import { saveRecord } from '../src/practice/store';
import { reportStorageProblem } from '../src/storage';
import { vocabulary } from '../src/vocab/vocabulary';

const book = signal<unknown>(null);
let stop: () => void;

const todayCounts = (): DayCounts => lastDays(1)[0]!.counts;

/** A word on a page, as the reader marks it up. */
function wordSpan(word: string): HTMLElement {
  const p = document.createElement('p');
  const span = document.createElement('span');
  span.className = 'hl-word';
  span.dataset.word = word;
  span.textContent = word;
  p.append(span);
  document.body.append(p);
  return span;
}

function popup(word: string): DefinitionPopup {
  return { word, anchor: new DOMRect(), result: null };
}

function savedPhrase(words: string[], extra: Partial<SavedPhrase> = {}): SavedPhrase {
  return { language: 'es', id: words.join(' '), text: words.join(' '), words, translation: null, sentence: null, book: null, level: 1, saved: new Date().toISOString(), ...extra };
}

beforeEach(async () => {
  localStorage.clear();
  definition.value = null;
  panel.value = null;
  modal.value = null;
  phrase.value = null;
  toasts.value = [];
  deskOpen.value = false;
  shelfOpen.value = false;
  textSheetOpen.value = false;
  book.value = null;
  useRecordOn.value = false;
  deleteUseRecord();
  localStorage.clear();
  stop = startUseRecord({ book });
});

afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe('the use record', () => {
  it('is off by default and counts nothing until it is turned on', async () => {
    expect(useRecordOn.value).toBe(false);
    definition.value = popup('casa');
    panel.value = 'vocab';
    await vocabulary.set('es', [{ word: 'perro', level: 2 }]);
    flushUseRecord();
    expect(localStorage.getItem(USE_RECORD_KEY)).toBeNull();
    expect(todayCounts()).toEqual({});
  });

  it('turning it on counts from then on, and off stops counting but keeps what is there', () => {
    setUseRecord(true);
    panel.value = 'toc';
    expect(todayCounts()).toEqual({ 'open-contents': 1 });
    setUseRecord(false);
    panel.value = null;
    panel.value = 'toc';
    expect(todayCounts()).toEqual({ 'open-contents': 1 });
    flushUseRecord();
    expect(JSON.parse(localStorage.getItem(USE_RECORD_KEY)!)).toEqual({ on: false, days: { [today()]: { 'open-contents': 1 } } });
  });

  it('keeps the switch across a reload and writes per day, as counts only', () => {
    setUseRecord(true);
    count('lookup', 3);
    flushUseRecord();
    const stored = JSON.parse(localStorage.getItem(USE_RECORD_KEY)!) as { on: boolean; days: Record<string, Record<string, number>> };
    expect(stored).toEqual({ on: true, days: { [today()]: { lookup: 3 } } });
  });

  describe('counts', () => {
    beforeEach(() => setUseRecord(true));

    it('a definition opened is a lookup; loading its result is not another; Next or Previous is a step, a tap on another word is told apart', () => {
      const first = popup('casa');
      definition.value = first;
      definition.value = { ...first, result: { ok: false, reason: 'not-found' } as never };
      expect(todayCounts()).toEqual({ lookup: 1 });
      definition.value = { ...popup('perro'), openedBy: 'step' };
      expect(todayCounts()).toEqual({ lookup: 1, stepped: 1 });
      definition.value = { ...popup('gato'), openedBy: 'click' };
      expect(todayCounts()).toEqual({ lookup: 1, stepped: 1, 'tapped-to': 1 });
      // Another word reached some other way (a word of the phrase sheet) is neither.
      definition.value = popup('mesa');
      expect(todayCounts()).toEqual({ lookup: 1, stepped: 1, 'tapped-to': 1 });
      definition.value = null;
      definition.value = popup('perro');
      expect(todayCounts().lookup).toBe(2);
    });

    it('a level is counted by what set it: a tap, a popup button, a key, the ring; one with no source told is not counted', async () => {
      const span = wordSpan('casa');
      levelSetBy('tap', span);
      await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
      expect(todayCounts()).toEqual({ 'tap-level': 1 });
      definition.value = popup('casa');
      await setLevelBy('button', span, 2, async () => void (await vocabulary.set('es', [{ word: 'casa', level: 2 }])));
      await setLevelBy('key', span, 1, async () => void (await vocabulary.set('es', [{ word: 'casa', level: 1 }])));
      definition.value = null;
      await setLevelBy('ring', span, 2, async () => void (await vocabulary.set('es', [{ word: 'casa', level: 2 }])));
      expect(todayCounts()).toEqual({ lookup: 1, 'tap-level': 1, 'popup-level': 1, 'key-level': 1, 'ring-level': 1 });
      // A change that changes nothing is not announced, and its source is not used by a later change with none.
      await setLevelBy('button', span, 2, async () => void (await vocabulary.set('es', [{ word: 'casa', level: 2 }])));
      await vocabulary.set('es', [{ word: 'casa', level: 0 }]);
      expect(todayCounts()['popup-level']).toBe(1);
      span.parentElement!.remove();
    });

    it('a level set with a source is said by the page live region as "word: level"', async () => {
      resetSaid();
      const span = wordSpan('Perro');
      levelSetBy('tap', span);
      await vocabulary.set('es', [{ word: 'perro', level: 1 }]);
      expect(pageSaid.value).toBe('Perro: Learning');
      span.parentElement!.remove();
    });

    it('does not count levels set in the vocabulary panel, in a dialog or several at once', async () => {
      panel.value = 'vocab';
      await vocabulary.set('es', [{ word: 'a', level: 1 }]);
      panel.value = null;
      modal.value = 'practice';
      await vocabulary.set('es', [{ word: 'b', level: 1 }]);
      modal.value = null;
      await vocabulary.set('es', [{ word: 'c', level: 1 }, { word: 'd', level: 1 }]);
      const counts = todayCounts();
      expect(counts['tap-level']).toBeUndefined();
      expect(counts['popup-level']).toBeUndefined();
    });

    it('counts a phrase selected, but not one opened from the vocabulary', () => {
      phrase.value = { saved: savedPhrase(['a', 'b']) } as never;
      expect(todayCounts()['phrase-selected']).toBeUndefined();
      phrase.value = null;
      phrase.value = { words: [], text: 'a b' } as never;
      expect(todayCounts()['phrase-selected']).toBe(1);
    });

    it('counts a phrase saved, a phrase marked as another form, a suggestion turned down and a note on a phrase', async () => {
      stop();
      stop = startUseRecord({ book });
      await vi.waitFor(async () => {
        await phraseStore.load('es');
      });
      const { prime } = await import('../src/app/use-record');
      await prime();
      const row = savedPhrase(['dar', 'igual']);
      await phraseStore.put(row);
      expect(todayCounts()['phrase-saved']).toBe(1);
      await phraseStore.put({ ...row, translation: 'translated' });
      expect(todayCounts()['phrase-saved']).toBe(1);
      await phraseStore.put({ ...row, variants: [{ words: ['da', 'igual'], text: 'da igual' }] as never });
      expect(todayCounts()['same-expression']).toBe(1);
      await phraseStore.put({ ...row, variants: [{ words: ['da', 'igual'], text: 'da igual' }] as never, notSame: ['x y'] });
      expect(todayCounts()['not-same']).toBe(1);
      await phraseStore.put({ ...row, note: 'a note' });
      expect(todayCounts().note).toBe(1);
    });

    it('counts a note written on a word once per change of its text', async () => {
      const { prime } = await import('../src/app/use-record');
      await prime();
      await notes.set('es', 'casa', 'house');
      await notes.set('es', 'casa', 'house');
      await notes.set('es', 'casa', 'a house');
      await notes.set('es', 'casa', '');
      expect(todayCounts().note).toBe(2);
    });

    it('counts a practice session once per opening of the dialog and every card answered', () => {
      modal.value = 'practice';
      saveRecord('es', 'casa', { box: 1, due: 1 });
      saveRecord('es', 'perro', { box: 1, due: 1 });
      expect(todayCounts()['practice-session']).toBe(1);
      expect(todayCounts()['practice-card']).toBe(2);
      expect(todayCounts()['open-practice']).toBe(1);
      modal.value = null;
      modal.value = 'practice';
      saveRecord('es', 'gato', { box: 1, due: 1 });
      expect(todayCounts()['practice-session']).toBe(2);
    });

    it('counts panels and dialogs by name', () => {
      panel.value = 'toc';
      panel.value = 'vocab';
      panel.value = null;
      modal.value = 'settings';
      modal.value = 'help';
      modal.value = null;
      textSheetOpen.value = true;
      deskOpen.value = true;
      shelfOpen.value = true;
      expect(todayCounts()).toEqual({
        'open-contents': 1,
        'open-vocabulary': 1,
        'open-settings': 1,
        'open-help': 1,
        'open-text': 1,
        'open-desk': 1,
        'open-shelf': 1,
      });
    });

    it('counts an undo from a toast and one from the popup, once each, and not the levels the undo restores', async () => {
      const span = wordSpan('casa');
      levelSetBy('tap', span);
      await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
      span.parentElement!.remove();
      const back = vi.fn(() => vocabulary.set('es', [{ word: 'casa', level: 0 }]));
      showUndo('Marked', back);
      const toast = toasts.value.find((t) => t.kind === 'undo')!;
      await toast.undo!();
      expect(back).toHaveBeenCalledTimes(1);
      const counts = todayCounts();
      expect(counts.undo).toBe(1);
      expect(counts['tap-level']).toBe(1);
      offerUndo('Name', async () => undefined);
      const { popupUndo } = await import('../src/app/popup-undo');
      await popupUndo.value!.undo();
      expect(todayCounts().undo).toBe(2);
      // The same function handed on to a toast is not wrapped twice.
      showUndo('Moved', popupUndo.value!.undo);
      await toasts.value.filter((t) => t.kind === 'undo').at(-1)!.undo!();
      expect(todayCounts().undo).toBe(3);
    });

    it('counts error toasts once and storage problems', () => {
      showError('Something went wrong');
      toasts.value = [...toasts.value];
      expect(todayCounts().error).toBe(1);
      reportStorageProblem('full');
      expect(todayCounts()['storage-problem']).toBe(1);
    });

    it('counts a book opened, and minutes only while a book is open and the page is visible', () => {
      // At midday: three minutes pass here, and run just before midnight they went into two days' counts.
      vi.useFakeTimers({ now: new Date(2026, 11, 24, 12) });
      stop();
      stop = startUseRecord({ book });
      vi.advanceTimersByTime(60_000);
      expect(todayCounts()['book-seconds']).toBeUndefined();
      book.value = { title: 'x' };
      expect(todayCounts().book).toBe(1);
      vi.advanceTimersByTime(60_000);
      expect(todayCounts()['book-seconds']).toBe(60);
      const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      vi.advanceTimersByTime(60_000);
      expect(todayCounts()['book-seconds']).toBe(60);
      hidden.mockRestore();
    });

    it('counts nothing while a backup is being restored', async () => {
      await withoutCounting(async () => {
        await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
        count('lookup');
      });
      expect(todayCounts()).toEqual({});
    });
  });

  describe('keeping', () => {
    beforeEach(() => setUseRecord(true));

    it('keeps at most 400 days, the newest', () => {
      const days: Record<string, Record<string, number>> = {};
      for (let i = 0; i < 450; i++) days[new Date(2020, 0, 1 + i).toISOString().slice(0, 10)] = { lookup: 1 };
      localStorage.setItem(USE_RECORD_KEY, JSON.stringify({ on: true, days }));
      count('lookup');
      flushUseRecord();
      const stored = JSON.parse(localStorage.getItem(USE_RECORD_KEY)!) as { days: Record<string, unknown> };
      const dates = Object.keys(stored.days).sort();
      expect(dates).toHaveLength(USE_RECORD_MAX_DAYS);
      expect(dates.at(-1)).toBe(today());
      expect(dates[0]).toBe(Object.keys(days).sort().slice(-USE_RECORD_MAX_DAYS + 1)[0]);
    });

    it('adds to what another tab wrote instead of replacing it', () => {
      count('lookup', 2);
      localStorage.setItem(USE_RECORD_KEY, JSON.stringify({ on: true, days: { [today()]: { lookup: 5, undo: 1 } } }));
      flushUseRecord();
      expect(JSON.parse(localStorage.getItem(USE_RECORD_KEY)!).days[today()]).toEqual({ lookup: 7, undo: 1 });
    });

    it('drops a write the browser refuses without a word', () => {
      const failing = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError');
      });
      count('lookup');
      expect(() => flushUseRecord()).not.toThrow();
      failing.mockRestore();
      expect(toasts.value).toEqual([]);
    });

    it('ignores what is malformed in storage', () => {
      localStorage.setItem(USE_RECORD_KEY, JSON.stringify({ on: true, days: { nonsense: { lookup: 1 }, [today()]: { lookup: -1, other: 4, undo: 2.5, error: 3 } } }));
      expect(todayCounts()).toEqual({ error: 3 });
      localStorage.setItem(USE_RECORD_KEY, '{not json');
      expect(todayCounts()).toEqual({});
    });

    it('lists the last seven days, oldest first, with today last', () => {
      const days = lastDays(7);
      expect(days).toHaveLength(7);
      expect(days.at(-1)!.date).toBe(today());
      expect(days.map((d) => d.date)).toEqual([...days.map((d) => d.date)].sort());
    });

    it('makes a file of every day with counts only, and minutes in place of seconds', () => {
      const stored = {
        on: true,
        days: {
          '2026-11-29': { lookup: 4, 'book-seconds': 1500 },
          '2026-11-30': { 'tap-level': 2, 'book-seconds': 20 },
        },
      };
      localStorage.setItem(USE_RECORD_KEY, JSON.stringify(stored));
      const file = JSON.parse(useRecordFile(new Date('2026-12-01T10:00:00Z'))) as Record<string, unknown>;
      expect(file).toEqual({
        app: 'hilight',
        useRecord: 1,
        created: '2026-12-01T10:00:00.000Z',
        days: { '2026-11-29': { lookup: 4, minutes: 25 }, '2026-11-30': { 'tap-level': 2 } },
      });
      // Only names of counts and numbers: no words, no text.
      const known = new Set<string>([...USE_COUNTS.map((c) => c.id), 'minutes']);
      for (const day of Object.values(file.days as Record<string, Record<string, unknown>>)) {
        for (const [key, value] of Object.entries(day)) {
          expect(known.has(key)).toBe(true);
          expect(typeof value).toBe('number');
        }
      }
    });

    it('hands the file to the browser under a dated name', () => {
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();
      count('lookup');
      expect(downloadUseRecord()).toBe(`hilight-use-record-${today()}.json`);
      expect(click).toHaveBeenCalledTimes(1);
      click.mockRestore();
    });

    it('delete removes every count, those not written yet too, and leaves the switch', () => {
      count('lookup');
      flushUseRecord();
      count('undo');
      deleteUseRecord();
      expect(todayCounts()).toEqual({});
      expect(JSON.parse(localStorage.getItem(USE_RECORD_KEY)!)).toEqual({ on: true, days: {} });
      expect(useRecordOn.value).toBe(true);
    });
  });

  describe('never leaves the device', () => {
    it('makes no network call while counting, saving, deleting', async () => {
      const calls: string[] = [];
      const track = (name: string) => () => {
        calls.push(name);
        throw new Error(name);
      };
      vi.stubGlobal('fetch', vi.fn(track('fetch')));
      vi.stubGlobal('XMLHttpRequest', vi.fn(track('XMLHttpRequest')));
      vi.stubGlobal('WebSocket', vi.fn(track('WebSocket')));
      Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: vi.fn(track('sendBeacon')) });
      setUseRecord(true);
      definition.value = popup('casa');
      await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
      count('book-seconds', 15);
      flushUseRecord();
      useRecordFile();
      deleteUseRecord();
      vi.unstubAllGlobals();
      expect(calls).toEqual([]);
    });

    it('does not mention a network API in its source', () => {
      // The comments say what it does not do.
      const source = useRecordSource
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      for (const name of ['fetch', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource']) expect(source).not.toContain(name);
    });
  });
});
