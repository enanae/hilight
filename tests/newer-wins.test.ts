import { describe, expect, it } from 'vitest';
import { planImport, planReplace, withPicks, type WordsHere } from '../src/vocab/newer-wins';
import { deviceKindOf, withArticle, isDeviceKind } from '../src/device-kind';
import { backupFileName } from '../src/app/backup';
import type { Level, VocabRow } from '../src/types';

const NOW = Date.UTC(2026, 11, 7, 12);
const DAY = 24 * 60 * 60 * 1000;

function here(words: Record<string, { level: Level; changed?: number }>, forms: Record<string, string> = {}): WordsHere {
  return {
    level: (w) => words[w]?.level ?? 0,
    changedAt: (w) => words[w]?.changed,
    key: (w) => forms[w] ?? w,
  };
}
const row = (word: string, level: VocabRow['level'], changed?: number): VocabRow => (changed === undefined ? { language: 'es', word, level } : { language: 'es', word, level, changed });

describe('planImport (story KW1: the level that changed last is kept)', () => {
  it('adds words this device has no level for, even without a date', () => {
    const plan = planImport('es', [row('casa', 5), row('perro', 2, NOW - DAY)], here({}), NOW);
    expect(plan).toMatchObject({ added: 2, newer: 0, keptHere: 0, same: 0 });
    expect(plan.rows.map((r) => r.word)).toEqual(['casa', 'perro']);
  });

  it('takes the copy only where its change is newer', () => {
    const plan = planImport('es', [row('casa', 5, NOW - 2 * DAY), row('perro', 1, NOW - DAY)], here({ casa: { level: 2, changed: NOW - DAY }, perro: { level: 3, changed: NOW - 3 * DAY } }), NOW);
    expect(plan).toMatchObject({ added: 0, newer: 1, keptHere: 1 });
    expect(plan.rows).toEqual([row('perro', 1, NOW - DAY)]);
  });

  it('counts the same level as the same, whatever the dates', () => {
    expect(planImport('es', [row('casa', 5, NOW)], here({ casa: { level: 5, changed: NOW - DAY } }), NOW).same).toBe(1);
  });

  it('a dated change beats a level here set before dates were kept', () => {
    expect(planImport('es', [row('casa', 5, NOW - DAY)], here({ casa: { level: 2 } }), NOW).newer).toBe(1);
  });

  it('an undated row never replaces a level here', () => {
    expect(planImport('es', [row('casa', 5)], here({ casa: { level: 2 } }), NOW).keptHere).toBe(1);
  });

  it('a date from a wrong clock (more than a day ahead) counts as no date', () => {
    const plan = planImport('es', [row('casa', 5, NOW + 3 * DAY)], here({ casa: { level: 2, changed: NOW - DAY } }), NOW);
    expect(plan.keptHere).toBe(1);
    expect(planImport('es', [row('perro', 5, NOW + 3 * DAY)], here({}), NOW).rows).toEqual([row('perro', 5)]);
  });

  it('a date here from a wrong clock does not keep the level against every later copy', () => {
    const plan = planImport('es', [row('casa', 5, NOW - DAY)], here({ casa: { level: 2, changed: NOW + 700 * DAY } }), NOW);
    expect(plan.rows).toEqual([row('casa', 5, NOW - DAY)]);
  });

  it('several forms of one word: the newest dated one speaks for it', () => {
    const plan = planImport('es', [row('corre', 2, NOW - 3 * DAY), row('corrió', 5, NOW - DAY), row('correr', 1)], here({}, { corre: 'correr', corrió: 'correr' }), NOW);
    expect(plan.rows).toEqual([row('correr', 5, NOW - DAY)]);
    expect(plan.added).toBe(1);
  });
});

describe('words with another level (story KW10)', () => {
  const words = { casa: { level: 2 as Level, changed: NOW - DAY }, perro: { level: 3 as Level, changed: NOW - 3 * DAY } };
  const rows = [row('casa', 5, NOW - 2 * DAY), row('perro', 1, NOW - DAY), row('gato', 1)];

  it('lists each word with another level, with both sides and the one the newer change keeps', () => {
    const plan = planImport('es', rows, here(words), NOW);
    expect(plan.clashes).toEqual([
      { word: 'casa', copy: { level: 5, changed: NOW - 2 * DAY }, here: { level: 2, changed: NOW - DAY }, kept: 'here' },
      { word: 'perro', copy: { level: 1, changed: NOW - DAY }, here: { level: 3, changed: NOW - 3 * DAY }, kept: 'copy' },
    ]);
  });

  it('the reader can pick the other side of each, and the counts follow', () => {
    const plan = withPicks('es', planImport('es', rows, here(words), NOW), new Map([['casa', 'copy'], ['perro', 'here']] as const));
    expect(plan).toMatchObject({ added: 1, newer: 1, keptHere: 1 });
    expect(plan.rows.map((r) => `${r.word}:${r.level}`).sort()).toEqual(['casa:5', 'gato:1']);
  });
});

describe('planReplace (story KW9: replace one language with a backup)', () => {
  it('gives every word the backup holds its level there, and removes words the backup does not hold', () => {
    const words = { casa: { level: 2 as Level, changed: NOW - DAY }, perro: { level: 1 as Level }, sol: { level: 5 as Level } };
    const plan = planReplace([row('casa', 5, NOW - 2 * DAY), row('perro', 1), row('gato', 3, NOW - DAY)], here(words), [
      { word: 'casa', level: 2 },
      { word: 'perro', level: 1 },
      { word: 'sol', level: 5 },
    ], NOW);
    expect(plan).toMatchObject({ changeLevel: 1, added: 1, removed: 1 });
    expect(plan.entries).toEqual([
      { word: 'casa', level: 5, changed: NOW - 2 * DAY },
      { word: 'gato', level: 3, changed: NOW - DAY },
      { word: 'sol', level: 0 },
    ]);
  });

  it('a form here of a word the backup holds is not removed', () => {
    const plan = planReplace([row('correr', 5)], here({ correr: { level: 5 } }, { corrió: 'correr' }), [{ word: 'corrió', level: 5 }], NOW);
    expect(plan).toMatchObject({ changeLevel: 0, added: 0, removed: 0, entries: [] });
  });
});

describe('device kind and file name (story KW8)', () => {
  it('names the device from the browser', () => {
    expect(deviceKindOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iPhone');
    expect(deviceKindOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('iPad');
    expect(deviceKindOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, 744)).toBe('iPad');
    // An iPhone asking for desktop sites calls itself a Mac too (Ane, 10 Dec: "Kept on this iPad" on her iPhone).
    expect(deviceKindOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, 402)).toBe('iPhone');
    expect(deviceKindOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('Mac');
    expect(deviceKindOf('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari')).toBe('Android phone');
    expect(deviceKindOf('Mozilla/5.0 (Linux; Android 14; SM-X710) Safari')).toBe('Android tablet');
    expect(deviceKindOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Windows computer');
    expect(deviceKindOf('Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)')).toBe('Chromebook');
    expect(deviceKindOf('Mozilla/5.0 (X11; Linux x86_64)')).toBe('computer');
  });

  it('says it with an article', () => {
    expect(withArticle('iPhone')).toBe('an iPhone');
    expect(withArticle('Android phone')).toBe('an Android phone');
    expect(withArticle('Mac')).toBe('a Mac');
  });

  it('accepts only known kinds from a file', () => {
    expect(isDeviceKind('iPad')).toBe(true);
    expect(isDeviceKind('Ane’s iPad')).toBe(false);
    expect(isDeviceKind(3)).toBe(false);
  });

  it('puts the device, the day and the time in the file name, so that two backups of a day differ (R22)', () => {
    const at = new Date(2026, 11, 7, 10);
    expect(backupFileName('iPhone', at)).toBe('HiLight words, iPhone, 7 Dec 2026, 10.00.json');
    expect(backupFileName('Mac', new Date(2026, 11, 9, 20, 15))).toBe('HiLight words, Mac, 9 Dec 2026, 20.15.json');
  });
});
