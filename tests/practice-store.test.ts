import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRACTICE_KEY, prune, records, saveRecord } from '../src/practice/store';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('practice store', () => {
  it('stores records per language under one key', () => {
    saveRecord('es', 'casa', { box: 1, due: 100 });
    saveRecord('es', 'perro', { box: 0, due: 50, missed: true });
    saveRecord('fr', 'maison', { box: 2, due: 300 });
    expect(records('es')).toEqual({ casa: { box: 1, due: 100 }, perro: { box: 0, due: 50, missed: true } });
    expect(JSON.parse(localStorage.getItem(PRACTICE_KEY)!)).toEqual({
      es: { casa: { box: 1, due: 100 }, perro: { box: 0, due: 50, missed: true } },
      fr: { maison: { box: 2, due: 300 } },
    });
  });

  it('replaces a word\'s record', () => {
    saveRecord('es', 'casa', { box: 1, due: 100 });
    saveRecord('es', 'casa', { box: 2, due: 400 });
    expect(records('es')).toEqual({ casa: { box: 2, due: 400 } });
  });

  it('ignores what is not JSON, not an object, or not a record', () => {
    localStorage.setItem(PRACTICE_KEY, '{not json');
    expect(records('es')).toEqual({});
    localStorage.setItem(PRACTICE_KEY, '[1,2]');
    expect(records('es')).toEqual({});
    localStorage.setItem(PRACTICE_KEY, JSON.stringify({ es: { casa: { box: 9, due: 1 }, perro: { box: 1, due: 2 } }, fr: 'x' }));
    expect(records('es')).toEqual({ perro: { box: 1, due: 2 } });
    expect(records('fr')).toEqual({});
  });

  it('drops the records of words no longer saved', () => {
    saveRecord('es', 'casa', { box: 1, due: 100 });
    saveRecord('es', 'perro', { box: 1, due: 100 });
    saveRecord('fr', 'maison', { box: 1, due: 100 });
    prune('es', new Set(['casa']));
    expect(records('es')).toEqual({ casa: { box: 1, due: 100 } });
    expect(records('fr')).toEqual({ maison: { box: 1, due: 100 } });
  });

  it('keeps working in memory when storage refuses reads and writes', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(records('es')).toEqual({});
    expect(() => saveRecord('es', 'casa', { box: 1, due: 100 })).not.toThrow();
    expect(records('es')).toEqual({ casa: { box: 1, due: 100 } });
  });
});
